// Creating accounts. Mirrors the original "new user" database trigger: every account gets a
// profile; the founding admin email gets administrator access; everyone else starts as an applicant.
import { eq, sql } from "drizzle-orm";
import type { DB, Tx } from "./db";
import { profiles, userRoles, users } from "./db/schema";
import { hashPassword, unusablePasswordHash } from "./auth/password";

const DEFAULT_ADMIN_EMAIL = "success@entrepreneurpowernetwork.com";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 255;
}

/** Accounts named in ADMIN_EMAILS are permanent administrators: their admin role cannot be removed. */
export function isPermanentAdminEmail(email: string | null | undefined): boolean {
  return !!email && founderEmails().includes(normalizeEmail(email));
}

function founderEmails(): string[] {
  return (process.env["ADMIN_EMAILS"] ?? DEFAULT_ADMIN_EMAIL)
    .split(",")
    .map((e) => normalizeEmail(e))
    .filter(Boolean);
}

export async function findUserByEmail(db: DB | Tx, email: string) {
  const [u] = await db.select().from(users).where(eq(sql`lower(${users.email})`, normalizeEmail(email)));
  return u ?? null;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("An account with that email already exists.");
  }
}

export async function createAccount(
  tx: DB | Tx,
  input: { email: string; fullName: string; password: string | null; mustResetPassword?: boolean },
): Promise<string> {
  const email = normalizeEmail(input.email);
  if (await findUserByEmail(tx, email)) throw new DuplicateEmailError();
  const id = crypto.randomUUID();
  const passwordHash = input.password ? await hashPassword(input.password) : unusablePasswordHash();
  const isDemo = email.endsWith("@demo.epn.local");
  await tx.insert(users).values({
    id,
    email,
    password_hash: passwordHash,
    full_name: input.fullName.trim(),
    must_reset_password: input.mustResetPassword ?? false,
  });
  await tx.insert(profiles).values({ id, email, full_name: input.fullName.trim(), is_demo: isDemo });
  if (founderEmails().includes(email)) {
    await tx.insert(userRoles).values([
      { user_id: id, role: "epn_admin" },
      { user_id: id, role: "member" },
    ]);
  } else if (!isDemo) {
    await tx.insert(userRoles).values({ user_id: id, role: "applicant" });
  }
  return id;
}
