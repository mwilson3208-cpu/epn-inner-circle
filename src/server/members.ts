// Adding members by hand or from a CSV import, checking import emails, and deleting former members.
import { eq, inArray, sql } from "drizzle-orm";
import type { DB } from "./db";
import { chapterMemberships, passwordResets, profiles, users } from "./db/schema";
import { createAccount, isValidEmail, normalizeEmail } from "./accounts";
import { adminAddProxyMember, adminAssignOpenMember, resolveMemberIndustry, normalizeName } from "./actions";
import { isAdmin, isChapterLeader, ledChapterIds } from "./permissions";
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
  const userId = await db.transaction(async (tx) => {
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
      return id;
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
    return id;
  });

  // Invite the member to choose a password. Valid for 7 days.
  let emailSent = false;
  if (mailConfigured()) {
    const token = newToken();
    await db.insert(passwordResets).values({ id: hashToken(token), user_id: userId, expires_at: new Date(Date.now() + 7 * 86400_000) });
    try {
      await sendMail(
        email,
        "Welcome to the EPN Inner Circle",
        `Hi ${fullName},\n\nYou have been added to the EPN Inner Circle. Use this link to choose your password and sign in. It works for 7 days.\n\n${appUrl(`/reset-password?token=${encodeURIComponent(token)}`)}\n\nAfter it expires, use "Forgot your password?" on the sign-in page.\n\nEPN Inner Circle`,
      );
      emailSent = true;
    } catch (err) {
      console.error("[mail] welcome email failed", err);
    }
  }
  return { userId, emailSent };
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
