// Sign up, sign in, sign out and password reset. Runs on the server; the browser calls these
// like normal functions.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { withUser, requireUser } from "@/lib/middleware";

const GENERIC_SIGNIN_ERROR = "That email and password do not match.";

export const getSessionUser = createServerFn({ method: "GET" })
  .middleware([withUser])
  .handler(async ({ context }) => context.user);

export const signUp = createServerFn({ method: "POST" })
  .middleware([withUser])
  .inputValidator(z.object({ email: z.string(), password: z.string(), fullName: z.string() }))
  .handler(async ({ data, context }) => {
    const { createAccount, isValidEmail, normalizeEmail, DuplicateEmailError } = await import("@/server/accounts");
    const { passwordProblem } = await import("@/server/auth/password");
    const { startSession } = await import("@/server/auth/session");
    const { tooManyAttempts, recordAttempt } = await import("@/server/auth/rate-limit");
    const { getRequestIP } = await import("@tanstack/react-start/server");
    const { db } = context;
    const email = normalizeEmail(data.email);
    const fullName = data.fullName.trim();
    if (!fullName) throw new Error("Enter your full name.");
    if (!isValidEmail(email)) throw new Error("Enter a valid email address.");
    const problem = passwordProblem(data.password);
    if (problem) throw new Error(problem);
    const ip = getRequestIP({ xForwardedFor: true }) ?? "unknown";
    if (await tooManyAttempts(db, "sign_up", ip, 10, 60)) throw new Error("Too many new accounts from here. Try again later.");
    await recordAttempt(db, "sign_up", ip);
    let userId: string;
    try {
      userId = await db.transaction((tx) => createAccount(tx, { email, fullName, password: data.password }));
    } catch (err) {
      if (err instanceof DuplicateEmailError) throw new Error("An account with that email already exists. Sign in or reset your password.");
      throw err;
    }
    await startSession(db, userId);
    return { ok: true };
  });

export const signIn = createServerFn({ method: "POST" })
  .middleware([withUser])
  .inputValidator(z.object({ email: z.string(), password: z.string() }))
  .handler(async ({ data, context }) => {
    const { findUserByEmail, normalizeEmail } = await import("@/server/accounts");
    const { verifyPassword } = await import("@/server/auth/password");
    const { startSession } = await import("@/server/auth/session");
    const { tooManyAttempts, recordAttempt, clearAttempts } = await import("@/server/auth/rate-limit");
    const { db } = context;
    const email = normalizeEmail(data.email);
    if (await tooManyAttempts(db, "sign_in", email, 8, 15)) {
      throw new Error("Too many attempts. Wait 15 minutes or reset your password.");
    }
    const user = await findUserByEmail(db, email);
    const ok = user ? await verifyPassword(data.password, user.password_hash) : false;
    if (!user || !ok) {
      await recordAttempt(db, "sign_in", email);
      if (user?.must_reset_password) {
        throw new Error("Your account is ready. Use \"Forgot your password?\" to choose your password.");
      }
      throw new Error(GENERIC_SIGNIN_ERROR);
    }
    await clearAttempts(db, "sign_in", email);
    await startSession(db, user.id);
    return { ok: true };
  });

export const signOut = createServerFn({ method: "POST" })
  .middleware([withUser])
  .handler(async ({ context }) => {
    const { endSession } = await import("@/server/auth/session");
    await endSession(context.db);
    return { ok: true };
  });

export const requestPasswordReset = createServerFn({ method: "POST" })
  .middleware([withUser])
  .inputValidator(z.object({ email: z.string() }))
  .handler(async ({ data, context }) => {
    const { findUserByEmail, normalizeEmail } = await import("@/server/accounts");
    const { newToken, hashToken } = await import("@/server/auth/tokens");
    const { tooManyAttempts, recordAttempt } = await import("@/server/auth/rate-limit");
    const { sendMail, appUrl } = await import("@/server/mail");
    const { passwordResets } = await import("@/server/db/schema");
    const { db } = context;
    const email = normalizeEmail(data.email);
    // Same answer whether or not the account exists, so emails cannot be probed.
    const { log, maskEmail } = await import("@/server/log");
    if (await tooManyAttempts(db, "reset", email, 5, 60)) {
      log("WARN", `[reset] too many requests for ${maskEmail(email)}; no email sent`);
      return { ok: true };
    }
    await recordAttempt(db, "reset", email);
    const user = await findUserByEmail(db, email);
    if (!user) {
      log("INFO", `[reset] no account for ${maskEmail(email)}; no email sent`);
      return { ok: true };
    }
    const token = newToken();
    await db.insert(passwordResets).values({
      id: hashToken(token),
      user_id: user.id,
      expires_at: new Date(Date.now() + 60 * 60_000),
    });
    const link = appUrl(`/reset-password?token=${encodeURIComponent(token)}`);
    await sendMail(
      user.email,
      "Reset your EPN Inner Circle password",
      `Hi ${user.full_name || "there"},\n\nUse this link to choose a new password. It works for one hour.\n\n${link}\n\nIf you did not ask for this, you can ignore this email.\n\nEPN Inner Circle`,
    );
    return { ok: true };
  });

export const resetPassword = createServerFn({ method: "POST" })
  .middleware([withUser])
  .inputValidator(z.object({ token: z.string().min(10), password: z.string() }))
  .handler(async ({ data, context }) => {
    const { and, eq, gt, isNull } = await import("drizzle-orm");
    const { hashToken } = await import("@/server/auth/tokens");
    const { hashPassword, passwordProblem } = await import("@/server/auth/password");
    const { startSession, endAllSessions } = await import("@/server/auth/session");
    const { passwordResets, users } = await import("@/server/db/schema");
    const { db } = context;
    const problem = passwordProblem(data.password);
    if (problem) throw new Error(problem);
    const id = hashToken(data.token);
    const [reset] = await db
      .select()
      .from(passwordResets)
      .where(and(eq(passwordResets.id, id), isNull(passwordResets.used_at), gt(passwordResets.expires_at, new Date())));
    if (!reset) throw new Error("This reset link has expired or was already used. Ask for a new one.");
    const passwordHash = await hashPassword(data.password);
    await db.transaction(async (tx) => {
      await tx.update(passwordResets).set({ used_at: new Date() }).where(eq(passwordResets.id, id));
      await tx.update(users).set({ password_hash: passwordHash, must_reset_password: false }).where(eq(users.id, reset.user_id));
    });
    await endAllSessions(db, reset.user_id);
    await startSession(db, reset.user_id);
    return { ok: true };
  });

export const changePassword = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(z.object({ currentPassword: z.string(), newPassword: z.string() }))
  .handler(async ({ data, context }) => {
    const { eq } = await import("drizzle-orm");
    const { hashPassword, passwordProblem, verifyPassword } = await import("@/server/auth/password");
    const { startSession, endAllSessions } = await import("@/server/auth/session");
    const { users } = await import("@/server/db/schema");
    const { db, user } = context;
    const problem = passwordProblem(data.newPassword);
    if (problem) throw new Error(problem);
    const [u] = await db.select().from(users).where(eq(users.id, user.id));
    if (!u || !(await verifyPassword(data.currentPassword, u.password_hash))) throw new Error("Your current password is not right.");
    await db.update(users).set({ password_hash: await hashPassword(data.newPassword) }).where(eq(users.id, user.id));
    await endAllSessions(db, user.id);
    await startSession(db, user.id);
    return { ok: true };
  });
