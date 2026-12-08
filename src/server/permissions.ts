// Permission rules. These replace the Postgres row-level security and SECURITY DEFINER
// helpers from the Lovable version. Every server function that reads or writes member
// data must check access here first; hiding a button in the UI is never enough.
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import type { DB, Tx } from "./db";
import { chapterLeaders, chapterMemberships, userRoles, type AppRole } from "./db/schema";

type Q = DB | Tx;

export class AccessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccessError";
  }
}

export async function hasRole(db: Q, uid: string, role: AppRole): Promise<boolean> {
  const rows = await db
    .select({ id: userRoles.id })
    .from(userRoles)
    .where(and(eq(userRoles.user_id, uid), eq(userRoles.role, role)))
    .limit(1);
  return rows.length > 0;
}

export const isAdmin = (db: Q, uid: string) => hasRole(db, uid, "epn_admin");

export async function isApprovedMember(db: Q, uid: string): Promise<boolean> {
  const rows = await db
    .select({ id: userRoles.id })
    .from(userRoles)
    .where(and(eq(userRoles.user_id, uid), inArray(userRoles.role, ["member", "chapter_leader", "epn_admin"])))
    .limit(1);
  return rows.length > 0;
}

export async function isChapterMember(db: Q, uid: string, chapterId: string): Promise<boolean> {
  const rows = await db
    .select({ id: chapterMemberships.id })
    .from(chapterMemberships)
    .where(
      and(
        eq(chapterMemberships.user_id, uid),
        eq(chapterMemberships.chapter_id, chapterId),
        eq(chapterMemberships.status, "active"),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Admins lead every chapter. */
export async function isChapterLeader(db: Q, uid: string, chapterId: string): Promise<boolean> {
  if (await isAdmin(db, uid)) return true;
  const rows = await db
    .select({ id: chapterLeaders.id })
    .from(chapterLeaders)
    .where(and(eq(chapterLeaders.user_id, uid), eq(chapterLeaders.chapter_id, chapterId)))
    .limit(1);
  return rows.length > 0;
}

export async function canAccessChapter(db: Q, uid: string, chapterId: string): Promise<boolean> {
  return (await isChapterMember(db, uid, chapterId)) || (await isChapterLeader(db, uid, chapterId));
}

/** Chapters this person leads. Admins get null, meaning "all chapters". */
export async function ledChapterIds(db: Q, uid: string): Promise<string[] | null> {
  if (await isAdmin(db, uid)) return null;
  const rows = await db
    .select({ chapterId: chapterLeaders.chapter_id })
    .from(chapterLeaders)
    .where(eq(chapterLeaders.user_id, uid));
  return rows.map((r) => r.chapterId);
}

/** True if the leader runs a chapter the member belongs to (any non-ended membership). */
export async function leadsMember(db: Q, leader: string, member: string): Promise<boolean> {
  if (await isAdmin(db, leader)) return true;
  const rows = await db
    .select({ id: chapterLeaders.id })
    .from(chapterLeaders)
    .innerJoin(chapterMemberships, eq(chapterMemberships.chapter_id, chapterLeaders.chapter_id))
    .where(
      and(
        eq(chapterLeaders.user_id, leader),
        eq(chapterMemberships.user_id, member),
        ne(chapterMemberships.status, "ended"),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function isAnyLeader(db: Q, uid: string): Promise<boolean> {
  const rows = await db
    .select({ id: chapterLeaders.id })
    .from(chapterLeaders)
    .where(eq(chapterLeaders.user_id, uid))
    .limit(1);
  return rows.length > 0;
}

export async function assertAdmin(db: Q, uid: string) {
  if (!(await isAdmin(db, uid))) throw new AccessError("EPN Administrator access required");
}

/** A null chapter means a network-wide action, which only admins may take. */
export async function assertChapterManager(db: Q, uid: string, chapterId: string | null) {
  if (chapterId === null) return assertAdmin(db, uid);
  if (!(await isChapterLeader(db, uid, chapterId))) throw new AccessError("You do not manage this chapter");
}

export async function assertLeaderOrAdmin(db: Q, uid: string) {
  if ((await isAdmin(db, uid)) || (await isAnyLeader(db, uid))) return;
  throw new AccessError("Chapter Leader or EPN Administrator access required");
}

export async function countAdmins(db: Q): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(userRoles)
    .where(eq(userRoles.role, "epn_admin"));
  return Number(row?.n ?? 0);
}
