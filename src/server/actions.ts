// Admin and chapter-leader actions. Each one ports a database function from the Lovable
// version (same name, same rules, same audit entries) and runs inside a transaction, with
// row locks where the original used SELECT ... FOR UPDATE.
import { and, asc, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { DB, Tx } from "./db";
import {
  actionSteps,
  announcements,
  appSettings,
  applicationDecisions,
  applicationNotes,
  applications,
  auditLog,
  chapterComments,
  chapterLeaders,
  chapterMemberships,
  chapters,
  checkins,
  conversationParticipants,
  conversations,
  emailTemplates,
  eventAttendance,
  eventRsvps,
  events,
  followUpNotes,
  goalUpdates,
  goals,
  helpCredits,
  helpRequests,
  helpResponses,
  hotSeatFiles,
  hotSeatRequests,
  industries,
  industrySeats,
  messageAttachments,
  messageMentions,
  messageReactions,
  messages,
  notificationPreferences,
  notifications,
  partnerPairingMembers,
  partnerPairings,
  partnerPeriods,
  paymentRecords,
  polls,
  profiles,
  referralNotes,
  referrals,
  reports,
  seatWaitlist,
  standardsAcceptances,
  standardsDocuments,
  userRoles,
  users,
  type AppRole,
} from "./db/schema";
import { assertAdmin, assertChapterManager, countAdmins, isAdmin } from "./permissions";
import { isPermanentAdminEmail } from "./accounts";
import { ADMIN_SEAT } from "@/lib/member-industries";
import { DEFAULT_TIME_ZONE, isValidTimeZone } from "@/lib/timezones";

type Q = DB | Tx;

export class ActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ActionError";
  }
}

const fail = (message: string): never => {
  throw new ActionError(message);
};
const blank = (v: string | null | undefined) => !v || v.trim() === "";
const now = () => new Date();

export async function audit(
  db: Q,
  actorId: string | null,
  action: string,
  targetType: string | null,
  targetId: string | null,
  details: Record<string, unknown> = {},
) {
  await db.insert(auditLog).values({ actor_id: actorId, action, target_type: targetType, target_id: targetId, details });
}

async function notifyAdmins(db: Q, title: string, body: string, link: string) {
  const admins = await db.select({ user_id: userRoles.user_id }).from(userRoles).where(eq(userRoles.role, "epn_admin"));
  if (admins.length) {
    await db.insert(notifications).values(admins.map((a) => ({ user_id: a.user_id, category: "admin", title, body, link })));
  }
}

/** Seat updates go through here so the seat rules from the old database trigger always hold. */
async function updateSeat(
  db: Q,
  seatId: string,
  patch: {
    status: "open" | "reserved" | "occupied";
    member_id?: string | null;
    occupied_since?: Date | null;
    reserved_for_application?: string | null;
    reserved_until?: Date | null;
  },
) {
  const next = { ...patch };
  if (next.status === "occupied" && !next.member_id) fail("An occupied seat needs a member");
  if (
    next.status === "reserved" &&
    (!next.reserved_for_application || !next.reserved_until || next.reserved_until <= now())
  ) {
    fail("A reserved seat needs an applicant and a future hold date");
  }
  if (next.status !== "occupied") {
    next.member_id = null;
    next.occupied_since = null;
  }
  if (next.status !== "reserved") {
    next.reserved_for_application = null;
    next.reserved_until = null;
  }
  if (next.status === "occupied" && !next.occupied_since) next.occupied_since = now();
  await db.update(industrySeats).set(next).where(eq(industrySeats.id, seatId));
}

async function openSeatsForMember(db: Q, memberId: string, chapterId: string) {
  const seats = await db
    .select()
    .from(industrySeats)
    .where(and(eq(industrySeats.member_id, memberId), eq(industrySeats.chapter_id, chapterId)));
  if (seats.length) {
    await db
      .update(seatWaitlist)
      .set({ flagged: true })
      .where(and(eq(seatWaitlist.chapter_id, chapterId), inArray(seatWaitlist.industry_id, seats.map((s) => s.industry_id))));
    for (const s of seats) await updateSeat(db, s.id, { status: "open" });
  }
  return seats.length > 0;
}

async function endPairingsFor(db: Q, memberId: string, chapterId: string) {
  const mine = await db
    .select({ pairing_id: partnerPairingMembers.pairing_id })
    .from(partnerPairingMembers)
    .where(eq(partnerPairingMembers.user_id, memberId));
  if (mine.length) {
    await db
      .update(partnerPairings)
      .set({ is_active: false, ended_at: now() })
      .where(
        and(
          eq(partnerPairings.chapter_id, chapterId),
          eq(partnerPairings.is_active, true),
          inArray(partnerPairings.id, mine.map((m) => m.pairing_id)),
        ),
      );
  }
}

async function dropLeaderRoleIfNoChapters(db: Q, userId: string) {
  const still = await db.select({ id: chapterLeaders.id }).from(chapterLeaders).where(eq(chapterLeaders.user_id, userId)).limit(1);
  if (!still.length) {
    await db.delete(userRoles).where(and(eq(userRoles.user_id, userId), eq(userRoles.role, "chapter_leader")));
  }
}

async function addRole(db: Q, userId: string, role: AppRole) {
  await db.insert(userRoles).ignore().values({ user_id: userId, role });
}

/** Their profile shows the industry of the seat they have held longest, or none without a seat. */
async function syncProfileIndustry(db: Q, userId: string) {
  const [seat] = await db
    .select({ industry_id: industrySeats.industry_id })
    .from(industrySeats)
    .where(and(eq(industrySeats.member_id, userId), eq(industrySeats.status, "occupied")))
    .orderBy(asc(industrySeats.occupied_since), asc(industrySeats.id))
    .limit(1);
  await db.update(profiles).set({ industry_id: seat?.industry_id ?? null }).where(eq(profiles.id, userId));
}

/** Members belong to one chapter at a time. Administrators may belong to several. */
async function assertMayJoin(tx: Tx, user: string, chapter: string) {
  // Lock the account so two assignments at once cannot both pass this check.
  await tx.select({ id: users.id }).from(users).where(eq(users.id, user)).for("update");
  if (await isAdmin(tx, user)) return;
  const [other] = await tx
    .select({ name: chapters.name })
    .from(chapterMemberships)
    .innerJoin(chapters, eq(chapters.id, chapterMemberships.chapter_id))
    .where(and(eq(chapterMemberships.user_id, user), ne(chapterMemberships.chapter_id, chapter), ne(chapterMemberships.status, "ended")))
    .limit(1);
  if (other) fail(`This person already belongs to ${other.name}. Only administrators can be in more than one chapter.`);
}

async function lockMembership(db: Tx, id: string, notEnded: boolean) {
  const [m] = await db
    .select()
    .from(chapterMemberships)
    .where(notEnded ? and(eq(chapterMemberships.id, id), ne(chapterMemberships.status, "ended")) : eq(chapterMemberships.id, id))
    .for("update");
  return m;
}

// ---------------------------------------------------------------- seats & members

/** Administrators may seat themselves in a chapter. Chapter Leaders may not. */
async function assertMayAssignSelf(db: Q, uid: string, user: string) {
  if (user === uid && !(await isAdmin(db, uid))) {
    fail("You cannot assign a seat to yourself. Another leader or an EPN Administrator must do this.");
  }
}

/** The Admin seat is only for administrators, and only administrators hand it out. */
async function assertMayUseAdminSeat(db: Q, uid: string, user: string) {
  await assertAdmin(db, uid);
  if (!(await isAdmin(db, user))) fail("Only administrators can use the Admin seat. Choose an industry seat.");
}

export async function assignMemberToSeat(
  tx: Tx,
  uid: string,
  user: string,
  chapter: string,
  industry: string,
  application: string | null = null,
): Promise<string> {
  await assertChapterManager(tx, uid, chapter);
  await assertMayAssignSelf(tx, uid, user);
  const [s] = await tx
    .select()
    .from(industrySeats)
    .where(and(eq(industrySeats.chapter_id, chapter), eq(industrySeats.industry_id, industry)))
    .for("update");
  if (!s) fail("That industry seat does not exist in this chapter");
  const seat = s!;
  if (seat.status === "occupied" && seat.member_id !== user) fail("That industry seat is occupied");
  if (
    seat.status === "reserved" &&
    seat.reserved_until &&
    seat.reserved_until > now() &&
    seat.reserved_for_application !== application
  ) {
    fail(`That industry seat is reserved until ${seat.reserved_until.toISOString().slice(0, 10)}`);
  }
  const other = await tx
    .select({ id: industrySeats.id })
    .from(industrySeats)
    .where(
      and(
        eq(industrySeats.member_id, user),
        eq(industrySeats.status, "occupied"),
        ne(industrySeats.id, seat.id),
        // Administrators may hold one seat in each chapter they belong to.
        (await isAdmin(tx, user)) ? eq(industrySeats.chapter_id, chapter) : undefined,
      ),
    )
    .limit(1);
  if (other.length) fail("This member already holds an industry seat");

  await updateSeat(tx, seat.id, { status: "occupied", member_id: user, occupied_since: seat.occupied_since ?? now() });
  return activateMembership(tx, user, chapter, null);
}

/** Create or reactivate a user's chapter membership, as a seated member or as a proxy. */
async function activateMembership(tx: Tx, user: string, chapter: string, proxyFor: string | null): Promise<string> {
  await assertMayJoin(tx, user, chapter);
  const [existing] = await tx
    .select({ id: chapterMemberships.id })
    .from(chapterMemberships)
    .where(
      and(eq(chapterMemberships.user_id, user), eq(chapterMemberships.chapter_id, chapter), ne(chapterMemberships.status, "ended")),
    )
    .orderBy(desc(chapterMemberships.started_at))
    .limit(1)
    .for("update");
  let membershipId: string;
  if (!existing) {
    const [p] = await tx.select({ is_demo: profiles.is_demo }).from(profiles).where(eq(profiles.id, user));
    membershipId = crypto.randomUUID();
    await tx.insert(chapterMemberships).values({
      id: membershipId,
      user_id: user,
      chapter_id: chapter,
      status: "active",
      payment_status: "active",
      started_at: now(),
      proxy_for: proxyFor,
      is_demo: p?.is_demo ?? false,
    });
  } else {
    membershipId = existing.id;
    await tx
      .update(chapterMemberships)
      .set({ status: "active", ended_at: null, end_reason: null, proxy_for: proxyFor })
      .where(eq(chapterMemberships.id, membershipId));
  }
  await addRole(tx, user, "member");
  await tx.delete(userRoles).where(and(eq(userRoles.user_id, user), eq(userRoles.role, "applicant")));
  await tx.update(profiles).set({ is_former_member: false }).where(eq(profiles.id, user));
  await syncProfileIndustry(tx, user);
  const chats = await tx
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.chapter_id, chapter), eq(conversations.kind, "chapter")));
  for (const c of chats) {
    await tx.insert(conversationParticipants).ignore().values({ conversation_id: c.id, user_id: user });
    await tx
      .update(conversationParticipants)
      .set({ left_at: null })
      .where(and(eq(conversationParticipants.conversation_id, c.id), eq(conversationParticipants.user_id, user)));
  }
  return membershipId;
}

export async function adminAssignMember(tx: Tx, uid: string, a: { _user: string; _chapter: string; _industry: string }) {
  const m = await assignMemberToSeat(tx, uid, a._user, a._chapter, a._industry, null);
  await audit(tx, uid, "member_added", "membership", m, { chapter_id: a._chapter, member_id: a._user });
  return m;
}

export async function adminAssignOpenMember(tx: Tx, uid: string, a: { _user: string; _chapter: string; _industry: string }) {
  await assertChapterManager(tx, uid, a._chapter);
  await assertMayAssignSelf(tx, uid, a._user);
  if (a._industry === ADMIN_SEAT) {
    await assertMayUseAdminSeat(tx, uid, a._user);
    const [there] = await tx
      .select({ id: chapterMemberships.id })
      .from(chapterMemberships)
      .where(and(eq(chapterMemberships.user_id, a._user), eq(chapterMemberships.chapter_id, a._chapter), ne(chapterMemberships.status, "ended")))
      .limit(1);
    if (there) fail("They already belong to that chapter");
    const m = await activateMembership(tx, a._user, a._chapter, null);
    await audit(tx, uid, "member_added", "membership", m, { chapter_id: a._chapter, member_id: a._user, admin_seat: true });
    return m;
  }
  const [seat] = await tx
    .select()
    .from(industrySeats)
    .where(and(eq(industrySeats.chapter_id, a._chapter), eq(industrySeats.industry_id, a._industry)))
    .for("update");
  if (!seat || seat.status !== "open") fail("That industry seat is no longer open in the chosen chapter. No member was added.");
  return adminAssignMember(tx, uid, a);
}

export function normalizeName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

export async function resolveMemberIndustry(
  tx: Tx,
  uid: string,
  a: { _chapter: string; _industry?: string | null; _name?: string | null },
): Promise<string> {
  await assertChapterManager(tx, uid, a._chapter);
  let result: string;
  if (a._name != null) {
    await assertAdmin(tx, uid);
    const normalized = normalizeName(a._name);
    if (!normalized) fail("New industry name is required");
    const [lock] = (await tx.execute(sql`SELECT GET_LOCK(${`epn_industry_${normalized.toLowerCase()}`.slice(0, 60)}, 10) AS got`)) as unknown as [
      Array<{ got: number }>,
    ];
    void lock;
    const [match] = await tx
      .select()
      .from(industries)
      .where(sql`lower(regexp_replace(trim(${industries.name}), '\\s+', ' ')) = ${normalized.toLowerCase()}`)
      .orderBy(desc(industries.is_active), asc(industries.created_at), asc(industries.id))
      .limit(1);
    if (!match) {
      result = await saveIndustry(tx, uid, { _id: null, _name: normalized, _merged_into: null });
    } else {
      result = match.id;
      // Merged names reuse the current master industry rather than creating duplicates.
      for (let i = 0; i < 20; i += 1) {
        const [row] = await tx.select({ merged_into: industries.merged_into }).from(industries).where(eq(industries.id, result));
        if (!row?.merged_into) break;
        result = row.merged_into;
      }
    }
    await tx.execute(sql`SELECT RELEASE_LOCK(${`epn_industry_${normalized.toLowerCase()}`.slice(0, 60)})`);
  } else {
    if (!a._industry) fail("Choose an open industry seat.");
    result = a._industry!;
  }
  const [seat] = await tx
    .select()
    .from(industrySeats)
    .where(and(eq(industrySeats.chapter_id, a._chapter), eq(industrySeats.industry_id, result)))
    .for("update");
  if (!seat) fail("That industry has no open seat in the chosen chapter");
  if (seat!.status !== "open") fail(`That industry seat is ${seat!.status} in the chosen chapter. Choose an open seat; no member was created.`);
  return result;
}

export async function adminMoveMember(tx: Tx, uid: string, a: { _membership: string; _to_chapter: string; _to_industry: string }) {
  const m = await lockMembership(tx, a._membership, true);
  if (!m) fail("Active membership not found");
  const mem = m!;
  await assertChapterManager(tx, uid, mem.chapter_id);
  await assertChapterManager(tx, uid, a._to_chapter);
  if (mem.chapter_id === a._to_chapter) fail("Choose a different chapter");
  const [there] = await tx
    .select({ id: chapterMemberships.id })
    .from(chapterMemberships)
    .where(
      and(eq(chapterMemberships.user_id, mem.user_id), eq(chapterMemberships.chapter_id, a._to_chapter), ne(chapterMemberships.status, "ended")),
    )
    .limit(1);
  if (there) fail("They already belong to that chapter");
  if (mem.proxy_for) fail("A proxy stays in the chapter of the member they stand in for");
  const leads = await tx
    .select({ id: chapterLeaders.id })
    .from(chapterLeaders)
    .where(and(eq(chapterLeaders.user_id, mem.user_id), eq(chapterLeaders.chapter_id, mem.chapter_id)))
    .limit(1);
  if (a._to_industry === ADMIN_SEAT) await assertMayUseAdminSeat(tx, uid, mem.user_id);
  if (leads.length && !(await isAdmin(tx, uid))) fail("An EPN Administrator must move a Chapter Leader");
  await openSeatsForMember(tx, mem.user_id, mem.chapter_id);
  await endPairingsFor(tx, mem.user_id, mem.chapter_id);
  const oldChats = await tx.select({ id: conversations.id }).from(conversations).where(eq(conversations.chapter_id, mem.chapter_id));
  if (oldChats.length) {
    await tx
      .update(conversationParticipants)
      .set({ left_at: now() })
      .where(
        and(
          eq(conversationParticipants.user_id, mem.user_id),
          sql`${conversationParticipants.left_at} is null`,
          inArray(conversationParticipants.conversation_id, oldChats.map((c) => c.id)),
        ),
      );
  }
  await tx
    .update(chapterMemberships)
    .set({ status: "ended", ended_at: now(), end_reason: "Moved to another chapter", payment_status: "canceled" })
    .where(eq(chapterMemberships.id, mem.id));
  await tx.delete(chapterLeaders).where(and(eq(chapterLeaders.user_id, mem.user_id), eq(chapterLeaders.chapter_id, mem.chapter_id)));
  await dropLeaderRoleIfNoChapters(tx, mem.user_id);
  const newId =
    a._to_industry === ADMIN_SEAT
      ? await activateMembership(tx, mem.user_id, a._to_chapter, null)
      : await assignMemberToSeat(tx, uid, mem.user_id, a._to_chapter, a._to_industry, null);
  await audit(tx, uid, "member_moved", "membership", newId, {
    chapter_id: a._to_chapter,
    from_chapter_id: mem.chapter_id,
    member_id: mem.user_id,
  });
  return newId;
}

/** Swap a member to a different open industry seat in the same chapter. */
/** The member a proxy stands in for: an active seated member of the same chapter. */
async function assertProxyTarget(tx: Tx, chapter: string, proxyFor: string, user: string | null) {
  if (user && proxyFor === user) fail("A person cannot be a proxy for themselves");
  const [target] = await tx
    .select({ id: chapterMemberships.id, proxy_for: chapterMemberships.proxy_for })
    .from(chapterMemberships)
    .where(and(eq(chapterMemberships.user_id, proxyFor), eq(chapterMemberships.chapter_id, chapter), ne(chapterMemberships.status, "ended")))
    .limit(1);
  if (!target) fail("Choose a current member of this chapter for the proxy to stand in for");
  if (target!.proxy_for) fail("That person is a proxy too. Choose the actual member.");
}

/** Add a new account to a chapter as a proxy for a member. Proxies take no industry seat. */
export async function adminAddProxyMember(tx: Tx, uid: string, a: { _user: string; _chapter: string; _proxy_for: string }) {
  await assertChapterManager(tx, uid, a._chapter);
  if (a._user === uid) fail("You cannot add yourself. No member was added.");
  await assertProxyTarget(tx, a._chapter, a._proxy_for, a._user);
  const m = await activateMembership(tx, a._user, a._chapter, a._proxy_for);
  await audit(tx, uid, "proxy_added", "membership", m, { chapter_id: a._chapter, member_id: a._user, proxy_for: a._proxy_for });
  return m;
}

/** Make a member a proxy (releasing their seat), change who they stand in for, or make a proxy a seated member. */
export async function adminSetMemberProxy(tx: Tx, uid: string, a: { _membership: string; _proxy_for: string | null; _industry: string | null }) {
  const m = await lockMembership(tx, a._membership, true);
  if (!m) fail("Active membership not found");
  const mem = m!;
  await assertChapterManager(tx, uid, mem.chapter_id);
  if (a._proxy_for) {
    await assertProxyTarget(tx, mem.chapter_id, a._proxy_for, mem.user_id);
    const proxies = await tx
      .select({ id: chapterMemberships.id })
      .from(chapterMemberships)
      .where(
        and(
          eq(chapterMemberships.proxy_for, mem.user_id),
          eq(chapterMemberships.chapter_id, mem.chapter_id),
          ne(chapterMemberships.status, "ended"),
        ),
      )
      .limit(1);
    if (proxies.length) fail("Other people are proxies for this member. Change them first.");
    await openSeatsForMember(tx, mem.user_id, mem.chapter_id);
    await tx.update(chapterMemberships).set({ proxy_for: a._proxy_for }).where(eq(chapterMemberships.id, mem.id));
    await syncProfileIndustry(tx, mem.user_id);
    await audit(tx, uid, "member_proxy_set", "membership", mem.id, { member_id: mem.user_id, proxy_for: a._proxy_for });
    return mem.id;
  }
  if (!a._industry) fail("Choose an open industry seat to make this person a full member");
  if (a._industry === ADMIN_SEAT) {
    await assertMayUseAdminSeat(tx, uid, mem.user_id);
    await tx.update(chapterMemberships).set({ proxy_for: null }).where(eq(chapterMemberships.id, mem.id));
    await audit(tx, uid, "member_proxy_cleared", "membership", mem.id, { member_id: mem.user_id, admin_seat: true });
    return mem.id;
  }
  const [seat] = await tx
    .select()
    .from(industrySeats)
    .where(and(eq(industrySeats.chapter_id, mem.chapter_id), eq(industrySeats.industry_id, a._industry!)))
    .for("update");
  if (!seat || seat.status !== "open") fail("That industry seat is not open. Choose an open seat.");
  await updateSeat(tx, seat!.id, { status: "occupied", member_id: mem.user_id, occupied_since: now() });
  await tx.update(chapterMemberships).set({ proxy_for: null }).where(eq(chapterMemberships.id, mem.id));
  await syncProfileIndustry(tx, mem.user_id);
  await audit(tx, uid, "member_proxy_cleared", "membership", mem.id, { member_id: mem.user_id, industry_id: a._industry });
  return mem.id;
}

export async function adminChangeMemberIndustry(tx: Tx, uid: string, a: { _membership: string; _industry: string }) {
  const m = await lockMembership(tx, a._membership, true);
  if (!m) fail("Active membership not found");
  const mem = m!;
  await assertChapterManager(tx, uid, mem.chapter_id);
  if (mem.proxy_for) fail("This person is a proxy and holds no industry seat");
  if (a._industry === ADMIN_SEAT) {
    await assertMayUseAdminSeat(tx, uid, mem.user_id);
    if (!(await openSeatsForMember(tx, mem.user_id, mem.chapter_id))) return mem.id;
    await syncProfileIndustry(tx, mem.user_id);
    await notifyAdmins(tx, "An industry seat opened", "An administrator switched to the Admin seat. Review the waiting list.", "/admin/seats");
    await audit(tx, uid, "member_industry_changed", "membership", mem.id, { chapter_id: mem.chapter_id, member_id: mem.user_id, admin_seat: true });
    return mem.id;
  }
  const [seat] = await tx
    .select()
    .from(industrySeats)
    .where(and(eq(industrySeats.chapter_id, mem.chapter_id), eq(industrySeats.industry_id, a._industry)))
    .for("update");
  if (!seat) fail("That industry has no seat in this chapter");
  if (seat!.member_id === mem.user_id && seat!.status === "occupied") return mem.id;
  if (seat!.status !== "open") fail(`That industry seat is ${seat!.status}. Choose an open seat.`);
  await openSeatsForMember(tx, mem.user_id, mem.chapter_id);
  await updateSeat(tx, seat!.id, { status: "occupied", member_id: mem.user_id, occupied_since: now() });
  await syncProfileIndustry(tx, mem.user_id);
  await audit(tx, uid, "member_industry_changed", "membership", mem.id, {
    chapter_id: mem.chapter_id,
    member_id: mem.user_id,
    industry_id: a._industry,
  });
  return mem.id;
}

export async function adminSetMembership(tx: Tx, uid: string, a: { _membership: string; _status: "active" | "paused" | "ended" }) {
  const m = await lockMembership(tx, a._membership, false);
  if (!m) fail("Membership not found");
  await assertChapterManager(tx, uid, m!.chapter_id);
  if (m!.user_id === uid) fail("You cannot change your own membership");
  if (a._status !== "active" && a._status !== "paused") fail("Use Remove member to end a membership");
  await tx.update(chapterMemberships).set({ status: a._status }).where(eq(chapterMemberships.id, m!.id));
  await audit(tx, uid, `membership_${a._status}`, "membership", m!.id, { chapter_id: m!.chapter_id, member_id: m!.user_id });
}

export async function adminRemoveMember(tx: Tx, uid: string, a: { _membership: string; _reason: string }) {
  if (blank(a._reason)) fail("A removal reason is required");
  const m = await lockMembership(tx, a._membership, true);
  if (!m) fail("Active membership not found");
  const mem = m!;
  await assertChapterManager(tx, uid, mem.chapter_id);
  // Taking an administrator out of a chapter ends only the membership; they keep their admin rights.
  const targetIsAdmin = await isAdmin(tx, mem.user_id);
  if (targetIsAdmin && !(await isAdmin(tx, uid))) fail("Only an EPN Administrator can remove an administrator from a chapter");
  const reason = a._reason.trim();
  await tx
    .update(chapterMemberships)
    .set({ status: "ended", ended_at: now(), end_reason: reason, payment_status: "canceled" })
    .where(eq(chapterMemberships.id, mem.id));
  const seatOpened = await openSeatsForMember(tx, mem.user_id, mem.chapter_id);
  await endPairingsFor(tx, mem.user_id, mem.chapter_id);
  // Someone still in another chapter only leaves this chapter's conversations.
  const [elsewhere] = await tx
    .select({ id: chapterMemberships.id })
    .from(chapterMemberships)
    .where(and(eq(chapterMemberships.user_id, mem.user_id), ne(chapterMemberships.status, "ended")))
    .limit(1);
  await tx
    .update(conversationParticipants)
    .set({ left_at: now() })
    .where(
      and(
        eq(conversationParticipants.user_id, mem.user_id),
        sql`${conversationParticipants.left_at} is null`,
        elsewhere
          ? inArray(
              conversationParticipants.conversation_id,
              tx.select({ id: conversations.id }).from(conversations).where(eq(conversations.chapter_id, mem.chapter_id)),
            )
          : undefined,
      ),
    );
  await tx.delete(chapterLeaders).where(and(eq(chapterLeaders.user_id, mem.user_id), eq(chapterLeaders.chapter_id, mem.chapter_id)));
  if (!elsewhere) await tx.delete(userRoles).where(and(eq(userRoles.user_id, mem.user_id), eq(userRoles.role, "member")));
  await dropLeaderRoleIfNoChapters(tx, mem.user_id);
  if (targetIsAdmin) await syncProfileIndustry(tx, mem.user_id);
  else await tx.update(profiles).set({ is_former_member: true }).where(eq(profiles.id, mem.user_id));
  if (seatOpened) await notifyAdmins(tx, "An industry seat opened", "A member removal released a seat. Review the waiting list.", "/admin/seats");
  await audit(tx, uid, "member_removed", "membership", mem.id, {
    chapter_id: mem.chapter_id,
    member_id: mem.user_id,
    reason,
    removed_at: now().toISOString(),
  });
}

// ---------------------------------------------------------------- applications

export async function reviewApplication(
  tx: Tx,
  uid: string,
  a: { _application: string; _decision: "approved" | "waitlisted" | "declined" | "more_info" | "under_review"; _note?: string | null },
) {
  const [row] = await tx.select().from(applications).where(eq(applications.id, a._application)).for("update");
  if (!row) fail("Application not found");
  const app = row!;
  await assertChapterManager(tx, uid, app.chapter_id);
  if (app.user_id === uid) fail("You cannot review your own application");
  if (app.status === "approved" || app.status === "declined") fail("This application already has a final decision");
  if (!["approved", "waitlisted", "declined", "more_info"].includes(a._decision)) fail("Unsupported decision");
  const note = a._note ?? null;
  if (a._decision === "more_info" && blank(note)) fail("Explain what information is needed");
  let industryId = app.industry_id;
  if (a._decision === "approved") {
    if (!industryId) {
      if (!(await isAdmin(tx, uid)) || blank(app.industry_other)) fail("An EPN Administrator must add this industry before approval");
      industryId = crypto.randomUUID();
      await tx.insert(industries).values({ id: industryId, name: app.industry_other!.trim() });
      const allChapters = await tx.select({ id: chapters.id }).from(chapters);
      if (allChapters.length) {
        await tx.insert(industrySeats).values(allChapters.map((c) => ({ chapter_id: c.id, industry_id: industryId! })));
      }
      await tx.update(applications).set({ industry_id: industryId }).where(eq(applications.id, app.id));
    }
    if (!app.chapter_id) fail("This application has no chapter");
    await assignMemberToSeat(tx, uid, app.user_id, app.chapter_id!, industryId!, app.id);
  } else if (a._decision === "waitlisted") {
    if (!industryId) fail("An EPN Administrator must add this industry before waitlisting");
    const [max] = await tx
      .select({ p: sql<number>`coalesce(max(${seatWaitlist.position}), 0)` })
      .from(seatWaitlist)
      .where(and(eq(seatWaitlist.chapter_id, app.chapter_id!), eq(seatWaitlist.industry_id, industryId!)));
    await tx
      .insert(seatWaitlist)
      .ignore()
      .values({ chapter_id: app.chapter_id!, industry_id: industryId!, application_id: app.id, position: Number(max?.p ?? 0) + 1 });
  } else if (a._decision === "declined") {
    const held = await tx.select({ id: industrySeats.id }).from(industrySeats).where(eq(industrySeats.reserved_for_application, app.id));
    for (const s of held) await updateSeat(tx, s.id, { status: "open" });
  }
  await tx
    .update(applications)
    .set({ status: a._decision, info_request: a._decision === "more_info" ? note : null })
    .where(eq(applications.id, app.id));
  await tx.insert(applicationDecisions).values({ application_id: app.id, decided_by: uid, decision: a._decision, note });
  await audit(tx, uid, `application_${a._decision}`, "application", app.id, {
    chapter_id: app.chapter_id,
    applicant_id: app.user_id,
    note,
  });
}

export async function addApplicationNote(tx: Tx, uid: string, a: { _application: string; _body: string }) {
  if (blank(a._body)) fail("Note cannot be empty");
  const [app] = await tx.select().from(applications).where(eq(applications.id, a._application));
  if (!app) fail("Application not found");
  await assertChapterManager(tx, uid, app!.chapter_id);
  await tx.insert(applicationNotes).values({ application_id: app!.id, author_id: uid, body: a._body.trim() });
  await audit(tx, uid, "application_note_added", "application", app!.id, { chapter_id: app!.chapter_id });
}

export async function applicationChapterOptions(db: Q, uid: string) {
  const applicant = await db
    .select({ id: userRoles.id })
    .from(userRoles)
    .where(and(eq(userRoles.user_id, uid), eq(userRoles.role, "applicant")))
    .limit(1);
  if (!applicant.length) return [];
  return db
    .select({ id: chapters.id, name: chapters.name, area_served: chapters.area_served, status: chapters.status })
    .from(chapters)
    .where(ne(chapters.status, "paused"))
    .orderBy(asc(chapters.name));
}

export interface ApplicationInput {
  full_name: string;
  email: string;
  phone: string | null;
  business_name: string;
  website: string | null;
  industry_id: string | null;
  industry_other: string | null;
  city: string | null;
  years_in_business: number | null;
  owns_business: boolean;
  chapter_id: string | null;
  wants: string | null;
  contributes: string | null;
  referred_by: string | null;
  confirm_active_owner: boolean;
  confirm_not_mlm: boolean;
  confirm_confidential: boolean;
  confirm_standards: boolean;
}

export async function submitApplication(tx: Tx, uid: string, a: ApplicationInput) {
  if (!a.owns_business || !a.confirm_active_owner || !a.confirm_not_mlm || !a.confirm_confidential || !a.confirm_standards) {
    fail("All application confirmations are required");
  }
  if (!a.chapter_id || (!a.industry_id && blank(a.industry_other))) fail("Choose a chapter and industry");
  if (blank(a.full_name) || blank(a.email) || blank(a.business_name)) fail("Enter your name, email, and business name");
  const options = await applicationChapterOptions(tx, uid);
  if (!options.some((c) => c.id === a.chapter_id)) fail("Choose an open chapter");
  if (a.industry_id) {
    const [ind] = await tx.select().from(industries).where(and(eq(industries.id, a.industry_id), eq(industries.is_active, true)));
    if (!ind) fail("Choose an industry from the list");
  }
  const id = crypto.randomUUID();
  await tx.insert(applications).values({ ...a, id, user_id: uid, status: "under_review" });
  return id;
}

// ---------------------------------------------------------------- industries, seats, chapters

export async function saveIndustry(tx: Tx, uid: string, a: { _id: string | null; _name: string; _merged_into: string | null }) {
  await assertAdmin(tx, uid);
  if (blank(a._name)) fail("Industry name is required");
  const name = a._name.trim();
  let result: string;
  if (a._merged_into) {
    if (!a._id || a._id === a._merged_into) fail("Choose a different destination industry");
    const sources = await tx.select().from(industrySeats).where(eq(industrySeats.industry_id, a._id!)).for("update");
    for (const s of sources) {
      const [t] = await tx
        .select()
        .from(industrySeats)
        .where(and(eq(industrySeats.chapter_id, s.chapter_id), eq(industrySeats.industry_id, a._merged_into)))
        .for("update");
      if (!t) fail("Destination seat is missing in a chapter");
      if (s.status === "occupied" && t!.status === "occupied" && s.member_id !== t!.member_id) {
        fail("Both industries are occupied in a chapter; move one member before merging");
      }
      if (s.status === "occupied" && t!.status !== "occupied") {
        await updateSeat(tx, s.id, { status: "open" });
        await updateSeat(tx, t!.id, { status: "occupied", member_id: s.member_id, occupied_since: s.occupied_since });
      } else if (s.status === "reserved" && s.reserved_until && s.reserved_until > now() && t!.status === "open") {
        await updateSeat(tx, t!.id, {
          status: "reserved",
          reserved_for_application: s.reserved_for_application,
          reserved_until: s.reserved_until,
        });
      }
    }
    await tx.update(profiles).set({ industry_id: a._merged_into }).where(eq(profiles.industry_id, a._id!));
    await tx.update(applications).set({ industry_id: a._merged_into }).where(eq(applications.industry_id, a._id!));
    await tx.update(seatWaitlist).set({ industry_id: a._merged_into }).where(eq(seatWaitlist.industry_id, a._id!));
    await tx.delete(industrySeats).where(eq(industrySeats.industry_id, a._id!));
    await tx.update(industries).set({ is_active: false, merged_into: a._merged_into, name }).where(eq(industries.id, a._id!));
    result = a._id!;
  } else if (!a._id) {
    const existing = await tx.select({ id: industries.id }).from(industries).where(eq(industries.name, name)).limit(1);
    if (existing.length) fail("An industry with that name already exists");
    result = crypto.randomUUID();
    await tx.insert(industries).values({ id: result, name });
    const allChapters = await tx.select({ id: chapters.id }).from(chapters);
    if (allChapters.length) await tx.insert(industrySeats).values(allChapters.map((c) => ({ chapter_id: c.id, industry_id: result })));
  } else {
    await tx.update(industries).set({ name }).where(eq(industries.id, a._id));
    result = a._id;
  }
  await audit(
    tx,
    uid,
    a._merged_into ? "industry_merged" : a._id ? "industry_renamed" : "industry_added",
    "industry",
    result,
    { merged_into: a._merged_into },
  );
  return result;
}

export async function setIndustrySeat(
  tx: Tx,
  uid: string,
  a: { _seat: string; _status: "open" | "reserved" | "occupied"; _application?: string | null; _until?: string | null },
) {
  const [s] = await tx.select().from(industrySeats).where(eq(industrySeats.id, a._seat)).for("update");
  if (!s) fail("Seat not found");
  const seat = s!;
  await assertChapterManager(tx, uid, seat.chapter_id);
  if (a._status !== "open" && a._status !== "reserved") fail("Use approval or member assignment to occupy a seat");
  const until = a._until ? new Date(a._until) : null;
  if (a._status === "reserved") {
    const [app] = a._application ? await tx.select().from(applications).where(eq(applications.id, a._application)) : [];
    if (!app || app.chapter_id !== seat.chapter_id || app.industry_id !== seat.industry_id) {
      fail("Choose an application for this chapter and industry");
    }
    if (!until || Number.isNaN(until.getTime()) || until <= now()) fail("Choose a future hold date");
    if (seat.status === "occupied") fail("Release the occupied seat before reserving it");
    await updateSeat(tx, seat.id, { status: "reserved", reserved_for_application: a._application!, reserved_until: until });
  } else {
    await updateSeat(tx, seat.id, { status: "open" });
    await tx
      .update(seatWaitlist)
      .set({ flagged: true })
      .where(and(eq(seatWaitlist.chapter_id, seat.chapter_id), eq(seatWaitlist.industry_id, seat.industry_id)));
    await notifyAdmins(tx, "An industry seat opened", "The next waiting applicant is ready for review.", "/admin/seats");
  }
  await audit(tx, uid, a._status === "open" ? "seat_released" : "seat_reserved", "industry_seat", seat.id, {
    chapter_id: seat.chapter_id,
    application_id: a._application ?? null,
    until: a._until ?? null,
  });
}

export async function saveChapter(
  tx: Tx,
  uid: string,
  a: {
    _id: string | null;
    _name: string;
    _area: string | null;
    _status: "forming" | "open" | "full" | "paused";
    _schedule: string | null;
    _location: string | null;
    _timezone: string;
    _capacity: number;
    _price_cents: number | null;
    _billing_period: string | null;
  },
) {
  if (blank(a._name) || !(a._capacity >= 1) || (a._price_cents != null && a._price_cents < 0)) {
    fail("Enter a name, a positive capacity, and a valid price");
  }
  const timezone = a._timezone.trim() || DEFAULT_TIME_ZONE;
  if (!isValidTimeZone(timezone)) fail("Choose a time zone from the list");
  const values = {
    name: a._name.trim(),
    area_served: a._area,
    status: a._status,
    meeting_schedule: a._schedule,
    default_location: a._location,
    timezone,
    seat_capacity: a._capacity,
    membership_price_cents: a._price_cents,
    billing_period: a._billing_period,
  };
  let result: string;
  if (!a._id) {
    await assertAdmin(tx, uid);
    result = crypto.randomUUID();
    await tx.insert(chapters).values({ id: result, ...values });
    // Side effects of the old "chapter created" trigger: a chapter chat and a full seat map.
    await tx.insert(conversations).values({ kind: "chapter", chapter_id: result, name: `${values.name} Chapter Chat` });
    const active = await tx.select({ id: industries.id }).from(industries).where(eq(industries.is_active, true));
    if (active.length) await tx.insert(industrySeats).values(active.map((i) => ({ chapter_id: result, industry_id: i.id })));
  } else {
    await assertChapterManager(tx, uid, a._id);
    await tx.update(chapters).set(values).where(eq(chapters.id, a._id));
    result = a._id;
  }
  await audit(tx, uid, a._id ? "chapter_updated" : "chapter_created", "chapter", result, { chapter_id: result });
  return result;
}

// ---------------------------------------------------------------- roles

export async function adminSetRole(
  tx: Tx,
  uid: string,
  a: { _user: string; _role: AppRole; _assign: boolean; _chapter?: string | null },
) {
  await assertAdmin(tx, uid);
  if (a._role !== "chapter_leader" && a._role !== "epn_admin") fail("Only leader and administrator roles are managed here");
  const chapter = a._chapter ?? null;
  if (a._role === "chapter_leader" && !chapter) fail("Choose a chapter for the Chapter Leader role");
  if (a._assign) {
    if (a._role === "chapter_leader") {
      const active = await tx
        .select({ id: chapterMemberships.id })
        .from(chapterMemberships)
        .where(
          and(eq(chapterMemberships.user_id, a._user), eq(chapterMemberships.chapter_id, chapter!), eq(chapterMemberships.status, "active")),
        )
        .limit(1);
      if (!active.length) fail("A Chapter Leader must be an active member of this chapter");
    }
    await addRole(tx, a._user, a._role);
    if (a._role === "chapter_leader") {
      await addRole(tx, a._user, "member");
      await tx.insert(chapterLeaders).ignore().values({ user_id: a._user, chapter_id: chapter! });
    }
  } else {
    // Lock the admin rows so two removals at once cannot remove the last administrator.
    await tx.select({ id: userRoles.id }).from(userRoles).where(eq(userRoles.role, "epn_admin")).for("update");
    if (a._role === "epn_admin" && (await countAdmins(tx)) <= 1) fail("The last EPN Administrator cannot be removed");
    if (a._role === "epn_admin") {
      if (a._user === uid) fail("You cannot remove your own administrator rights. Ask another administrator.");
      const [target] = await tx.select({ email: users.email }).from(users).where(eq(users.id, a._user));
      if (isPermanentAdminEmail(target?.email)) fail("This is the main EPN account. Its administrator rights are permanent.");
      // Same lock as assertMayJoin, so they cannot join a chapter as an administrator meanwhile.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, a._user)).for("update");
      const joined = await tx
        .select({ chapter_id: chapterMemberships.chapter_id, proxy_for: chapterMemberships.proxy_for })
        .from(chapterMemberships)
        .where(and(eq(chapterMemberships.user_id, a._user), ne(chapterMemberships.status, "ended")));
      if (joined.length > 1) fail("They belong to several chapters, which only administrators can. Remove them from all but one chapter first.");
      if (joined[0] && !joined[0].proxy_for) {
        const [seat] = await tx
          .select({ id: industrySeats.id })
          .from(industrySeats)
          .where(and(eq(industrySeats.member_id, a._user), eq(industrySeats.chapter_id, joined[0].chapter_id)))
          .limit(1);
        if (!seat) fail("They use the Admin seat, which only administrators can. Give them an industry seat or remove them from their chapter first.");
      }
    }
    if (a._role === "chapter_leader") {
      await tx.delete(chapterLeaders).where(and(eq(chapterLeaders.user_id, a._user), eq(chapterLeaders.chapter_id, chapter!)));
    }
    if (a._role === "epn_admin") {
      await tx.delete(userRoles).where(and(eq(userRoles.user_id, a._user), eq(userRoles.role, a._role)));
    } else {
      await dropLeaderRoleIfNoChapters(tx, a._user);
    }
  }
  await audit(tx, uid, a._assign ? "role_assigned" : "role_removed", "user", a._user, { role: a._role, chapter_id: chapter });
}

// ---------------------------------------------------------------- payments

export async function adminSetPayment(
  tx: Tx,
  uid: string,
  a: { _membership: string; _status: "active" | "past_due" | "canceled" | "paused" | "complimentary"; _renewal: string | null },
) {
  await assertAdmin(tx, uid);
  const m = await lockMembership(tx, a._membership, false);
  if (!m) fail("Membership not found");
  if (m!.user_id === uid) fail("You cannot change your own payment status");
  await tx
    .update(chapterMemberships)
    .set({ payment_status: a._status, renewal_date: a._renewal || null })
    .where(eq(chapterMemberships.id, m!.id));
  await audit(tx, uid, "payment_status_updated", "membership", m!.id, {
    chapter_id: m!.chapter_id,
    status: a._status,
    renewal_date: a._renewal,
  });
}

export async function adminRecordPayment(
  tx: Tx,
  uid: string,
  a: { _membership: string; _amount_cents: number; _paid_on: string; _method: string | null; _note: string | null },
) {
  await assertAdmin(tx, uid);
  if (!(a._amount_cents > 0) || !a._paid_on) fail("Enter a positive amount and payment date");
  const [m] = await tx.select().from(chapterMemberships).where(eq(chapterMemberships.id, a._membership));
  if (!m) fail("Membership not found");
  if (m!.user_id === uid) fail("You cannot record a payment for yourself");
  await tx.insert(paymentRecords).values({
    membership_id: m!.id,
    user_id: m!.user_id,
    amount_cents: Math.round(a._amount_cents),
    paid_on: a._paid_on,
    method: a._method,
    note: a._note,
    recorded_by: uid,
  });
  await audit(tx, uid, "offline_payment_recorded", "membership", m!.id, {
    chapter_id: m!.chapter_id,
    amount_cents: a._amount_cents,
    paid_on: a._paid_on,
  });
}

// ---------------------------------------------------------------- partners

export async function createPartnerPeriod(
  tx: Tx,
  uid: string,
  a: { _chapter: string; _starts: string; _ends: string; _groups: string[][] },
) {
  await assertChapterManager(tx, uid, a._chapter);
  if (!a._starts || !a._ends || a._ends <= a._starts || !a._groups.length) fail("Choose a valid rotation and at least one pairing");
  const all = a._groups.flat();
  if (new Set(all).size !== all.length) fail("A member can appear only once in a rotation");
  const active = await tx
    .select({ user_id: chapterMemberships.user_id })
    .from(chapterMemberships)
    .where(and(eq(chapterMemberships.chapter_id, a._chapter), eq(chapterMemberships.status, "active"), inArray(chapterMemberships.user_id, all)));
  if (new Set(active.map((r) => r.user_id)).size !== all.length) fail("Every partner must be an active member of this chapter");
  if (a._groups.some((g) => g.length < 2 || g.length > 3)) fail("Each pairing must contain two or three members");
  const periodId = crypto.randomUUID();
  await tx.insert(partnerPeriods).values({ id: periodId, chapter_id: a._chapter, starts_on: a._starts, ends_on: a._ends, confirmed: false });
  const endsPlusOne = new Date(`${a._ends}T00:00:00Z`);
  endsPlusOne.setUTCDate(endsPlusOne.getUTCDate() + 1);
  for (const group of a._groups) {
    const pairingId = crypto.randomUUID();
    await tx.insert(partnerPairings).values({
      id: pairingId,
      chapter_id: a._chapter,
      period_id: periodId,
      is_active: false,
      started_at: new Date(`${a._starts}T00:00:00Z`),
      ended_at: endsPlusOne,
    });
    await tx.insert(partnerPairingMembers).values(group.map((u) => ({ pairing_id: pairingId, user_id: u })));
  }
  await audit(tx, uid, "partner_period_drafted", "partner_period", periodId, {
    chapter_id: a._chapter,
    starts_on: a._starts,
    ends_on: a._ends,
  });
  return periodId;
}

export async function confirmPartnerPeriod(tx: Tx, uid: string, a: { _period: string }) {
  const [p] = await tx.select().from(partnerPeriods).where(eq(partnerPeriods.id, a._period)).for("update");
  if (!p) fail("Rotation not found");
  await assertChapterManager(tx, uid, p!.chapter_id);
  if (p!.confirmed) fail("This rotation is already confirmed");
  await tx
    .update(partnerPairings)
    .set({ is_active: false, ended_at: sql`least(coalesce(${partnerPairings.ended_at}, CURRENT_TIMESTAMP(3)), CURRENT_TIMESTAMP(3))` })
    .where(and(eq(partnerPairings.chapter_id, p!.chapter_id), eq(partnerPairings.is_active, true)));
  await tx.update(partnerPeriods).set({ confirmed: true }).where(eq(partnerPeriods.id, p!.id));
  await tx.update(partnerPairings).set({ is_active: true }).where(eq(partnerPairings.period_id, p!.id));
  const members = await tx
    .select({ user_id: partnerPairingMembers.user_id })
    .from(partnerPairingMembers)
    .innerJoin(partnerPairings, eq(partnerPairings.id, partnerPairingMembers.pairing_id))
    .where(eq(partnerPairings.period_id, p!.id));
  if (members.length) {
    await tx.insert(notifications).values(
      members.map((m) => ({
        user_id: m.user_id,
        category: "partner",
        title: "New accountability partner",
        body: "Your chapter leader confirmed a new partner rotation.",
        link: "/accountability",
      })),
    );
  }
  await audit(tx, uid, "partner_period_confirmed", "partner_period", p!.id, { chapter_id: p!.chapter_id });
}

// ---------------------------------------------------------------- engagement

export async function markEventAttendance(
  tx: Tx,
  uid: string,
  a: { _event: string; _user: string; _status: "present" | "absent" | "excused" },
) {
  const [e] = await tx.select().from(events).where(eq(events.id, a._event));
  if (!e) fail("Event not found");
  await assertChapterManager(tx, uid, e!.chapter_id);
  const member = await tx
    .select({ id: chapterMemberships.id })
    .from(chapterMemberships)
    .where(
      and(
        eq(chapterMemberships.user_id, a._user),
        ne(chapterMemberships.status, "ended"),
        e!.chapter_id ? eq(chapterMemberships.chapter_id, e!.chapter_id) : sql`true`,
      ),
    )
    .limit(1);
  if (!member.length) fail("That person is not a member of this event's chapter");
  await tx
    .insert(eventAttendance)
    .values({ event_id: a._event, user_id: a._user, status: a._status, marked_by: uid })
    .onDuplicateKeyUpdate({ set: { status: a._status, marked_by: uid } });
  await audit(tx, uid, "attendance_marked", "event", e!.id, { chapter_id: e!.chapter_id, member_id: a._user, status: a._status });
}

export async function saveFollowUpSettings(
  tx: Tx,
  uid: string,
  a: { _days_without_signin: number; _missed_checkins: number; _missed_meetings: number },
) {
  await assertAdmin(tx, uid);
  if (Math.min(a._days_without_signin, a._missed_checkins, a._missed_meetings) < 1) fail("Thresholds must be at least one");
  const value = {
    days_without_signin: a._days_without_signin,
    missed_checkins: a._missed_checkins,
    missed_meetings: a._missed_meetings,
  };
  await tx.insert(appSettings).values({ key: "follow_up_thresholds", value }).onDuplicateKeyUpdate({ set: { value } });
  await audit(tx, uid, "follow_up_thresholds_updated", "setting", null, value);
}

export async function addFollowUpNote(
  tx: Tx,
  uid: string,
  a: { _chapter: string; _member: string; _date: string; _outcome: string | null; _note: string },
) {
  await assertChapterManager(tx, uid, a._chapter);
  const member = await tx
    .select({ id: chapterMemberships.id })
    .from(chapterMemberships)
    .where(
      and(eq(chapterMemberships.user_id, a._member), eq(chapterMemberships.chapter_id, a._chapter), ne(chapterMemberships.status, "ended")),
    )
    .limit(1);
  if (!member.length) fail("That person is not a member of this chapter");
  if (blank(a._note)) fail("Follow-up note is required");
  await tx.insert(followUpNotes).values({
    chapter_id: a._chapter,
    member_id: a._member,
    author_id: uid,
    note_date: a._date || new Date().toISOString().slice(0, 10),
    outcome: a._outcome,
    note: a._note.trim(),
  });
  await audit(tx, uid, "follow_up_note_added", "user", a._member, { chapter_id: a._chapter, note_date: a._date, outcome: a._outcome });
}

export interface EngagementRow {
  user_id: string;
  meetings_attended: number;
  checkins_completed: number;
  missed_checkins_streak: number;
  missed_meetings_streak: number;
  open_action_steps: number;
  hot_seats_taken: number;
  last_sign_in_at: string | null;
}

function weekStartUTC(d: Date): Date {
  // ISO week (Monday start), matching Postgres date_trunc('week', ...)
  const day = (d.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
}

export async function adminEngagement(db: Q, uid: string, a: { _chapter: string }): Promise<EngagementRow[]> {
  await assertChapterManager(db, uid, a._chapter);
  const members = await db
    .select({ user_id: chapterMemberships.user_id })
    .from(chapterMemberships)
    .where(and(eq(chapterMemberships.chapter_id, a._chapter), eq(chapterMemberships.status, "active")))
    .orderBy(asc(chapterMemberships.user_id));
  if (!members.length) return [];
  const ids = members.map((m) => m.user_id);
  const today = new Date();
  const thisWeek = weekStartUTC(today);
  const since56 = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 56)).toISOString().slice(0, 10);

  const attendance = await db
    .select({ user_id: eventAttendance.user_id, status: eventAttendance.status, starts_at: events.starts_at })
    .from(eventAttendance)
    .innerJoin(events, eq(events.id, eventAttendance.event_id))
    .where(and(eq(events.chapter_id, a._chapter), inArray(eventAttendance.user_id, ids)))
    .orderBy(desc(events.starts_at));
  const userCheckins = await db
    .select({ user_id: checkins.user_id, week_start: checkins.week_start })
    .from(checkins)
    .where(and(eq(checkins.chapter_id, a._chapter), inArray(checkins.user_id, ids)));
  const steps = await db
    .select({ user_id: actionSteps.user_id, n: sql<number>`count(*)` })
    .from(actionSteps)
    .where(and(inArray(actionSteps.user_id, ids), eq(actionSteps.status, "open")))
    .groupBy(actionSteps.user_id);
  const seatsTaken = await db
    .select({ user_id: hotSeatRequests.user_id, n: sql<number>`count(*)` })
    .from(hotSeatRequests)
    .where(and(eq(hotSeatRequests.chapter_id, a._chapter), inArray(hotSeatRequests.user_id, ids), eq(hotSeatRequests.status, "completed")))
    .groupBy(hotSeatRequests.user_id);
  const signIns = await db.select({ id: users.id, last: users.last_sign_in_at }).from(users).where(inArray(users.id, ids));

  return ids.map((id) => {
    const att = attendance.filter((r) => r.user_id === id);
    const past = att.filter((r) => r.starts_at < today);
    const firstPresent = past.findIndex((r) => r.status === "present");
    const weeks = new Set(userCheckins.filter((c) => c.user_id === id).map((c) => String(c.week_start).slice(0, 10)));
    let missed = 8;
    for (let n = 0; n <= 7; n += 1) {
      const w = new Date(thisWeek);
      w.setUTCDate(w.getUTCDate() - n * 7);
      if (weeks.has(w.toISOString().slice(0, 10))) {
        missed = n;
        break;
      }
    }
    const last = signIns.find((s) => s.id === id)?.last ?? null;
    return {
      user_id: id,
      meetings_attended: att.filter((r) => r.status === "present").length,
      checkins_completed: [...weeks].filter((w) => w >= since56).length,
      missed_checkins_streak: missed,
      missed_meetings_streak: firstPresent === -1 ? past.length : firstPresent,
      open_action_steps: Number(steps.find((s) => s.user_id === id)?.n ?? 0),
      hot_seats_taken: Number(seatsTaken.find((s) => s.user_id === id)?.n ?? 0),
      last_sign_in_at: last ? last.toISOString() : null,
    };
  });
}

// ---------------------------------------------------------------- standards, templates, reports

export async function publishStandard(tx: Tx, uid: string, a: { _kind: "confidentiality" | "community"; _body: string }) {
  await assertAdmin(tx, uid);
  if (blank(a._body)) fail("Document text is required");
  const [max] = await tx
    .select({ v: sql<number>`coalesce(max(${standardsDocuments.version}), 0)` })
    .from(standardsDocuments)
    .where(eq(standardsDocuments.kind, a._kind))
    .for("update");
  const version = Number(max?.v ?? 0) + 1;
  const id = crypto.randomUUID();
  await tx.insert(standardsDocuments).values({ id, kind: a._kind, version, body: a._body.trim() });
  await audit(tx, uid, "standard_published", "standards_document", id, { kind: a._kind, version });
  return id;
}

export async function saveEmailTemplate(tx: Tx, uid: string, a: { _key: string; _subject: string; _body: string }) {
  await assertAdmin(tx, uid);
  if (blank(a._subject) || blank(a._body)) fail("Subject and body are required");
  await tx
    .update(emailTemplates)
    .set({ subject: a._subject.trim(), body: a._body.trim(), updated_at: now() })
    .where(eq(emailTemplates.key, a._key));
  await audit(tx, uid, "email_template_updated", "email_template", null, { key: a._key });
}

export async function adminUpdateReport(
  tx: Tx,
  uid: string,
  a: { _report: string; _status: "new" | "reviewing" | "resolved"; _action: string; _member?: string | null },
) {
  await assertAdmin(tx, uid);
  const [r] = await tx.select().from(reports).where(eq(reports.id, a._report)).for("update");
  if (!r) fail("Report not found");
  const report = r!;
  if (!["none", "warn", "remove_content", "suspend", "remove"].includes(a._action)) fail("Unsupported report action");
  const member = a._member ?? null;
  if (a._action === "remove_content") {
    if (report.target_type !== "message" || !report.target_id) fail("Only message content can be removed from this queue");
    await tx.update(messages).set({ deleted_at: now(), removed_by: uid }).where(eq(messages.id, report.target_id!));
  } else if (["warn", "suspend", "remove"].includes(a._action)) {
    if (!member) fail("Choose the member for this action");
    if (a._action === "warn") {
      await tx.insert(notifications).values({
        user_id: member!,
        category: "standards",
        title: "A warning from EPN Administrators",
        body: "A report about community standards was reviewed. Contact an administrator if you need clarification.",
        link: "/standards",
      });
    } else {
      const [m] = await tx
        .select({ id: chapterMemberships.id })
        .from(chapterMemberships)
        .where(and(eq(chapterMemberships.user_id, member!), ne(chapterMemberships.status, "ended")))
        .orderBy(desc(chapterMemberships.started_at))
        .limit(1);
      if (!m) fail("The selected member has no active membership");
      if (a._action === "suspend") {
        await tx.update(chapterMemberships).set({ status: "paused" }).where(and(eq(chapterMemberships.user_id, member!), ne(chapterMemberships.status, "ended")));
      } else {
        if (await isAdmin(tx, member!)) fail("Remove the EPN Administrator role before removing this member");
        await adminRemoveMember(tx, uid, { _membership: m!.id, _reason: `Removed after report ${report.id}` });
      }
    }
  }
  await tx
    .update(reports)
    .set({ status: a._status, action_taken: a._action, resolved_by: a._status === "resolved" ? uid : null })
    .where(eq(reports.id, report.id));
  await audit(tx, uid, `report_${a._action}`, "report", report.id, {
    status: a._status,
    member_id: member,
    target_type: report.target_type,
    target_id: report.target_id,
  });
}

// ---------------------------------------------------------------- former member data

async function assertNotActive(db: Q, user: string, message: string) {
  const active = await db
    .select({ id: chapterMemberships.id })
    .from(chapterMemberships)
    .where(and(eq(chapterMemberships.user_id, user), eq(chapterMemberships.status, "active")))
    .limit(1);
  if (active.length) fail(message);
}

export async function exportFormerMemberData(db: Q, uid: string, a: { _user: string }) {
  await assertAdmin(db, uid);
  await assertNotActive(db, a._user, "Personal data export is available after membership ends");
  const u = a._user;
  const [profile] = await db.select().from(profiles).where(eq(profiles.id, u));
  return {
    profile: profile ?? null,
    applications: await db.select().from(applications).where(eq(applications.user_id, u)),
    memberships: await db.select().from(chapterMemberships).where(eq(chapterMemberships.user_id, u)),
    payments: await db.select().from(paymentRecords).where(eq(paymentRecords.user_id, u)),
    standards_acceptances: await db.select().from(standardsAcceptances).where(eq(standardsAcceptances.user_id, u)),
    goals: await db.select().from(goals).where(eq(goals.user_id, u)),
    action_steps: await db.select().from(actionSteps).where(eq(actionSteps.user_id, u)),
    checkins: await db.select().from(checkins).where(eq(checkins.user_id, u)),
    event_rsvps: await db.select().from(eventRsvps).where(eq(eventRsvps.user_id, u)),
    attendance: await db.select().from(eventAttendance).where(eq(eventAttendance.user_id, u)),
    hot_seats: await db.select().from(hotSeatRequests).where(eq(hotSeatRequests.user_id, u)),
    help_requests: await db.select().from(helpRequests).where(eq(helpRequests.user_id, u)),
    messages: await db.select().from(messages).where(eq(messages.author_id, u)),
    chapter_comments: await db.select().from(chapterComments).where(eq(chapterComments.author_id, u)),
    referrals: await db.select().from(referrals).where(or(eq(referrals.giver_id, u), eq(referrals.receiver_id, u))),
  };
}

/** Deletes a former member's personal data and their sign-in account. */
export async function deleteFormerMember(tx: Tx, uid: string, a: { _user: string }) {
  await assertAdmin(tx, uid);
  const u = a._user;
  if (u === uid) fail("You cannot delete your own account here");
  await assertNotActive(tx, u, "End the membership before deleting personal data");
  const adminRole = await tx
    .select({ id: userRoles.id })
    .from(userRoles)
    .where(and(eq(userRoles.user_id, u), eq(userRoles.role, "epn_admin")))
    .limit(1);
  if (adminRole.length) fail("Remove the administrator role before deleting personal data");
  await audit(tx, uid, "personal_data_deleted", "user", u, {});

  const appIds = (await tx.select({ id: applications.id }).from(applications).where(eq(applications.user_id, u))).map((r) => r.id);
  if (appIds.length) {
    await tx.delete(seatWaitlist).where(inArray(seatWaitlist.application_id, appIds));
    const held = await tx.select({ id: industrySeats.id }).from(industrySeats).where(inArray(industrySeats.reserved_for_application, appIds));
    for (const s of held) await updateSeat(tx, s.id, { status: "open" });
    await tx.delete(applications).where(eq(applications.user_id, u));
  }
  await tx.delete(paymentRecords).where(eq(paymentRecords.user_id, u));
  await tx.delete(standardsAcceptances).where(eq(standardsAcceptances.user_id, u));
  await tx.delete(notificationPreferences).where(eq(notificationPreferences.user_id, u));
  await tx.delete(notifications).where(eq(notifications.user_id, u));
  await tx.delete(followUpNotes).where(eq(followUpNotes.member_id, u));
  await tx.delete(eventAttendance).where(eq(eventAttendance.user_id, u));
  await tx.delete(eventRsvps).where(eq(eventRsvps.user_id, u));
  await tx.delete(goalUpdates).where(eq(goalUpdates.user_id, u));
  await tx.delete(goals).where(eq(goals.user_id, u));
  await tx.delete(actionSteps).where(eq(actionSteps.user_id, u));
  await tx.delete(checkins).where(eq(checkins.user_id, u));
  await tx.delete(helpCredits).where(eq(helpCredits.user_id, u));
  await tx.delete(helpResponses).where(eq(helpResponses.user_id, u));
  await tx.delete(helpRequests).where(eq(helpRequests.user_id, u));
  const seatsReq = (await tx.select({ id: hotSeatRequests.id }).from(hotSeatRequests).where(eq(hotSeatRequests.user_id, u))).map((r) => r.id);
  if (seatsReq.length) await tx.delete(hotSeatFiles).where(inArray(hotSeatFiles.hot_seat_id, seatsReq));
  await tx.delete(hotSeatRequests).where(eq(hotSeatRequests.user_id, u));
  const refIds = (
    await tx.select({ id: referrals.id }).from(referrals).where(or(eq(referrals.giver_id, u), eq(referrals.receiver_id, u)))
  ).map((r) => r.id);
  await tx.delete(referralNotes).where(refIds.length ? or(eq(referralNotes.author_id, u), inArray(referralNotes.referral_id, refIds)) : eq(referralNotes.author_id, u));
  if (refIds.length) await tx.delete(referrals).where(inArray(referrals.id, refIds));
  const msgIds = (await tx.select({ id: messages.id }).from(messages).where(eq(messages.author_id, u))).map((r) => r.id);
  await tx.delete(messageMentions).where(msgIds.length ? or(eq(messageMentions.user_id, u), inArray(messageMentions.message_id, msgIds)) : eq(messageMentions.user_id, u));
  await tx.delete(messageReactions).where(msgIds.length ? or(eq(messageReactions.user_id, u), inArray(messageReactions.message_id, msgIds)) : eq(messageReactions.user_id, u));
  if (msgIds.length) {
    await tx.delete(messageAttachments).where(inArray(messageAttachments.message_id, msgIds));
    await tx
      .update(messages)
      .set({ body: "Content removed during a personal data deletion request", deleted_at: now(), removed_by: uid })
      .where(eq(messages.author_id, u));
  }
  await tx.delete(conversationParticipants).where(eq(conversationParticipants.user_id, u));
  await tx.update(conversations).set({ created_by: null }).where(eq(conversations.created_by, u));
  await tx.delete(partnerPairingMembers).where(eq(partnerPairingMembers.user_id, u));
  await tx.delete(chapterLeaders).where(eq(chapterLeaders.user_id, u));
  // Free any seat still pointing at this person before their memberships go.
  const seatsHeld = await tx.select({ id: industrySeats.id }).from(industrySeats).where(eq(industrySeats.member_id, u));
  for (const s of seatsHeld) await updateSeat(tx, s.id, { status: "open" });
  await tx.delete(chapterMemberships).where(eq(chapterMemberships.user_id, u));
  await tx.delete(reports).where(eq(reports.reporter_id, u));
  await tx.update(auditLog).set({ actor_id: null }).where(eq(auditLog.actor_id, u));
  // Deleting the account removes the profile, roles, sessions and chapter comments with it.
  await tx.delete(users).where(eq(users.id, u));
}

export async function removeDemoData(tx: Tx, uid: string) {
  await assertAdmin(tx, uid);
  await tx.delete(messages).where(eq(messages.is_demo, true));
  await tx.delete(helpRequests).where(eq(helpRequests.is_demo, true));
  await tx.delete(hotSeatRequests).where(eq(hotSeatRequests.is_demo, true));
  await tx.delete(polls).where(eq(polls.is_demo, true));
  await tx.delete(announcements).where(eq(announcements.is_demo, true));
  await tx.delete(events).where(eq(events.is_demo, true));
  await tx.delete(checkins).where(eq(checkins.is_demo, true));
  await tx.delete(actionSteps).where(eq(actionSteps.is_demo, true));
  await tx.delete(goals).where(eq(goals.is_demo, true));
  await tx.delete(partnerPairings).where(eq(partnerPairings.is_demo, true));
  await tx.delete(applications).where(eq(applications.is_demo, true));
  await tx.delete(chapterLeaders).where(eq(chapterLeaders.is_demo, true));
  await tx.delete(chapterMemberships).where(eq(chapterMemberships.is_demo, true));
  await tx.delete(conversations).where(and(eq(conversations.is_demo, true), ne(conversations.kind, "chapter")));
  const demoUsers = await tx.select({ id: profiles.id }).from(profiles).where(eq(profiles.is_demo, true));
  if (demoUsers.length) {
    const seats = await tx.select({ id: industrySeats.id }).from(industrySeats).where(inArray(industrySeats.member_id, demoUsers.map((d) => d.id)));
    for (const s of seats) await updateSeat(tx, s.id, { status: "open" });
  }
  await tx.delete(users).where(sql`${users.email} like '%@demo.epn.local'`);
  await audit(tx, uid, "remove_demo_data", "system", null);
}

