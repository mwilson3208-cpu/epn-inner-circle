// Adding members by hand or from a CSV import, checking import emails, and deleting former members.
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import type { DB, Tx } from "./db";
import { auditLog, chapterMemberships, chapters, passwordResets, profiles, userRoles, users } from "./db/schema";
import { createAccount, findUserByEmail, isValidEmail, normalizeEmail } from "./accounts";
import { adminAddProxyMember, adminAssignOpenMember, resolveMemberIndustry, normalizeName } from "./actions";
import { isAdmin, isChapterLeader, ledChapterIds } from "./permissions";
import { ADMIN_SEAT } from "@/lib/member-industries";
import { hashToken, newToken } from "./auth/tokens";
import { appUrl, mailConfigured, sendMail } from "./mail";

export interface AddMemberInput {
  email: string;
  fullName: string;
  chapterId: string;
  industryId: string;
  newIndustryName?: string | undefined;
  businessName?: string | undefined;
  phone?: string | undefined;
  /** When set, the new person is a proxy for this member and takes no industry seat. */
  proxyFor?: string | undefined;
}

/**
 * The existing account for this email, if it can be added to a chapter. People already in a chapter
 * are refused with where they are, so the administrator knows to move them instead. Administrators
 * can be in several chapters, so they are only refused for a chapter they are already in.
 */
async function existingAccountToAdd(tx: Tx, email: string, chapterId: string): Promise<string | null> {
  const account = await findUserByEmail(tx, email);
  if (!account) return null;
  const accountIsAdmin = await isAdmin(tx, account.id);
  const [current] = await tx
    .select({ chapter: chapters.name })
    .from(chapterMemberships)
    .innerJoin(chapters, eq(chapters.id, chapterMemberships.chapter_id))
    .where(
      and(
        eq(chapterMemberships.user_id, account.id),
        ne(chapterMemberships.status, "ended"),
        accountIsAdmin ? eq(chapterMemberships.chapter_id, chapterId) : undefined,
      ),
    )
    .limit(1);
  if (current) {
    const already = `${account.full_name || email} is already a member of ${current.chapter}.`;
    if (accountIsAdmin) throw new Error(already);
    throw new Error(
      `${already} A person can belong to one chapter at a time. To change it, use Move member on their card.`,
    );
  }
  return account.id;
}

export async function createMemberAccountCore(db: DB, uid: string, data: AddMemberInput) {
  const email = normalizeEmail(data.email);
  const fullName = data.fullName.trim();
  const newIndustryName = data.newIndustryName === undefined ? null : normalizeName(data.newIndustryName);
  const proxyFor = data.proxyFor || null;
  if (proxyFor && !isValidEmail(email)) throw new Error("Enter a full name, valid email, chapter, and the member this proxy stands in for.");
  if (!proxyFor && (!isValidEmail(email) || !fullName || !data.chapterId || (!data.industryId && newIndustryName === null))) {
    throw new Error("Enter a full name, valid email, chapter, and industry seat.");
  }
  if (!fullName || !data.chapterId) throw new Error("Enter a full name, valid email, and chapter.");
  if (newIndustryName === "") throw new Error("New industry name is required.");
  const admin = await isAdmin(db, uid);
  if (newIndustryName !== null && !admin) throw new Error("EPN Administrator access required to add an industry.");
  if (!admin && !(await isChapterLeader(db, uid, data.chapterId))) throw new Error("You do not manage this chapter.");

  // One transaction: if any step fails, no account, industry, or seat change is kept.
  const { userId, existing } = await db.transaction(async (tx) => {
    // Someone who already has an account (an administrator adding themselves, for example) is added
    // with that account. Leaders still get "already exists", so they cannot probe the directory.
    const existingId = admin ? await existingAccountToAdd(tx, email, data.chapterId) : null;
    if (existingId) {
      if (proxyFor) {
        await adminAddProxyMember(tx, uid, { _user: existingId, _chapter: data.chapterId, _proxy_for: proxyFor });
      } else {
        const industry =
          data.industryId === ADMIN_SEAT
            ? ADMIN_SEAT
            : await resolveMemberIndustry(tx, uid, { _chapter: data.chapterId, _industry: data.industryId || null, _name: newIndustryName });
        await adminAssignOpenMember(tx, uid, { _user: existingId, _chapter: data.chapterId, _industry: industry });
      }
      return { userId: existingId, existing: true };
    }
    if (!proxyFor && data.industryId === ADMIN_SEAT) {
      throw new Error("Only administrators can use the Admin seat. Add them as an administrator on the Roles page first, or choose an industry seat.");
    }
    if (proxyFor) {
      const id = await createAccount(tx, { email, fullName, password: null, mustResetPassword: true });
      if (data.businessName !== undefined || data.phone !== undefined) {
        await tx
          .update(profiles)
          .set({
            ...(data.businessName !== undefined ? { business_name: data.businessName.trim() } : {}),
            ...(data.phone !== undefined ? { phone: data.phone.trim() } : {}),
          })
          .where(eq(profiles.id, id));
      }
      await adminAddProxyMember(tx, uid, { _user: id, _chapter: data.chapterId, _proxy_for: proxyFor });
      return { userId: id, existing: false };
    }
    const industryId = await resolveMemberIndustry(tx, uid, {
      _chapter: data.chapterId,
      _industry: data.industryId || null,
      _name: newIndustryName,
    });
    const id = await createAccount(tx, { email, fullName, password: null, mustResetPassword: true });
    if (data.businessName !== undefined || data.phone !== undefined) {
      await tx
        .update(profiles)
        .set({
          ...(data.businessName !== undefined ? { business_name: data.businessName.trim() } : {}),
          ...(data.phone !== undefined ? { phone: data.phone.trim() } : {}),
        })
        .where(eq(profiles.id, id));
    }
    await adminAssignOpenMember(tx, uid, { _user: id, _chapter: data.chapterId, _industry: industryId });
    return { userId: id, existing: false };
  });
  if (existing) return { userId, emailSent: false, existing };

  const emailSent = await sendWelcomeEmail(db, userId, email, fullName, "You have been added to the EPN Inner Circle.");
  return { userId, emailSent, existing };
}

/** Email a 7-day link to choose a password. Returns whether the email was sent. */
async function sendWelcomeEmail(db: DB, userId: string, email: string, fullName: string, intro: string) {
  if (!mailConfigured()) return false;
  const token = newToken();
  await db.insert(passwordResets).values({ id: hashToken(token), user_id: userId, expires_at: new Date(Date.now() + 7 * 86400_000) });
  try {
    await sendMail(
      email,
      "Welcome to the EPN Inner Circle",
      `Hi ${fullName},\n\n${intro} Use this link to choose your password and sign in. It works for 7 days.\n\n${appUrl(`/reset-password?token=${encodeURIComponent(token)}`)}\n\nAfter it expires, use "Forgot your password?" on the sign-in page.\n\nEPN Inner Circle`,
    );
    return true;
  } catch (err) {
    console.error("[mail] welcome email failed", err);
    return false;
  }
}

/** Make someone an EPN Administrator by name and email, creating their account if needed. */
export async function inviteAdminCore(db: DB, uid: string, data: { fullName: string; email: string }) {
  const email = normalizeEmail(data.email);
  const fullName = data.fullName.trim();
  if (!isValidEmail(email) || !fullName) throw new Error("Enter a full name and a valid email.");
  if (!(await isAdmin(db, uid))) throw new Error("EPN Administrator access required.");
  const result = await db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: users.id }).from(users).where(eq(sql`lower(${users.email})`, email));
    const id = existing?.id ?? (await createAccount(tx, { email, fullName, password: null, mustResetPassword: true }));
    await tx.insert(userRoles).ignore().values({ user_id: id, role: "epn_admin" });
    await tx.delete(userRoles).where(and(eq(userRoles.user_id, id), eq(userRoles.role, "applicant")));
    await tx.insert(auditLog).values({ actor_id: uid, action: "role_assigned", target_type: "user", target_id: id, details: { role: "epn_admin", invited: !existing } });
    return { id, created: !existing };
  });
  const emailSent = result.created ? await sendWelcomeEmail(db, result.id, email, fullName, "You have been made an administrator of the EPN Inner Circle.") : false;
  return { created: result.created, emailSent };
}

/** Which of these emails already have accounts. Leaders only learn about people they can already see. */
export async function checkImportEmailsCore(db: DB, uid: string, data: { emails: string[]; chapterIds: string[] }) {
  const admin = await isAdmin(db, uid);
  if (!admin) {
    for (const chapter of new Set(data.chapterIds)) {
      if (!(await isChapterLeader(db, uid, chapter))) throw new Error("You do not manage this chapter.");
    }
  }
  const requested = [...new Set(data.emails.map((e) => normalizeEmail(e)).filter(Boolean))];
  if (!requested.length) return [];
  if (admin) {
    const rows = await db.select({ email: users.email }).from(users).where(inArray(sql`lower(${users.email})`, requested));
    return rows.map((r) => r.email.toLowerCase());
  }
  const led = (await ledChapterIds(db, uid)) ?? [];
  if (!led.length) return [];
  const memberIds = (
    await db.select({ user_id: chapterMemberships.user_id }).from(chapterMemberships).where(inArray(chapterMemberships.chapter_id, led))
  ).map((r) => r.user_id);
  const visible = [uid, ...memberIds];
  const rows = await db
    .select({ email: profiles.email })
    .from(profiles)
    .where(inArray(profiles.id, visible));
  return rows.map((r) => r.email?.toLowerCase()).filter((e): e is string => !!e && requested.includes(e));
}
