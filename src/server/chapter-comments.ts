// Comments on each chapter's page.
//   Read and add: any approved member, on every chapter.
//   Edit: only your own comments, and only in your own chapter.
//   Delete: your own comments in your own chapter; leaders and admins can also remove
//   anyone's comment in a chapter they manage.
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { DB } from "./db";
import { auditLog, chapterComments, chapterMemberships, chapters, profiles } from "./db/schema";
import {
  canAccessChapter,
  isAdmin,
  isAnyLeader,
  isApprovedMember,
  isChapterLeader,
} from "./permissions";

export class CommentError extends Error {}
const fail = (message: string): never => {
  throw new CommentError(message);
};

export const MAX_COMMENT = 2000;
export const PAGE_SIZE = 50;

async function assertReader(db: DB, uid: string) {
  if (!(await isApprovedMember(db, uid))) fail("Chapter comments are for approved members.");
}

/** Chapters they are an active member of, longest-held first. Administrators can have several. */
async function activeChapterIds(db: DB, uid: string): Promise<string[]> {
  const rows = await db
    .select({ id: chapterMemberships.chapter_id })
    .from(chapterMemberships)
    .where(and(eq(chapterMemberships.user_id, uid), eq(chapterMemberships.status, "active")))
    .orderBy(asc(chapterMemberships.started_at), asc(chapterMemberships.id));
  return rows.map((r) => r.id);
}

/** Paused members can read but not comment. Leaders and admins may not hold a seat themselves. */
async function canComment(db: DB, uid: string): Promise<boolean> {
  return (
    (await activeChapterIds(db, uid)).length > 0 || (await isAdmin(db, uid)) || (await isAnyLeader(db, uid))
  );
}

const cleanBody = (value: string) => {
  const body = value.trim();
  if (!body) fail("Write a comment first.");
  if (body.length > MAX_COMMENT) fail(`Please keep your comment under ${MAX_COMMENT} characters.`);
  return body;
};

export async function getChapterComments(
  db: DB,
  uid: string,
  data: { chapterId?: string | undefined; limit?: number | undefined },
) {
  await assertReader(db, uid);
  const homeIds = await activeChapterIds(db, uid);
  const list = await db
    .select({ id: chapters.id, name: chapters.name, timezone: chapters.timezone })
    .from(chapters)
    .orderBy(asc(chapters.name));
  // A missing or unknown chapter falls back to the member's own, then the first one.
  const chapter =
    list.find((c) => c.id === data.chapterId) ?? list.find((c) => c.id === homeIds[0]) ?? list[0] ?? null;
  if (!chapter)
    return {
      chapters: list,
      homeChapterIds: homeIds,
      chapter,
      isOwn: false,
      canComment: false,
      comments: [],
      hasMore: false,
    };

  const own = await canAccessChapter(db, uid, chapter.id);
  const manages = await isChapterLeader(db, uid, chapter.id);
  const limit = data.limit ?? PAGE_SIZE;
  const rows = await db
    .select({
      id: chapterComments.id,
      author_id: chapterComments.author_id,
      body: chapterComments.body,
      edited_at: chapterComments.edited_at,
      created_at: chapterComments.created_at,
      author_name: profiles.full_name,
    })
    .from(chapterComments)
    .leftJoin(profiles, eq(profiles.id, chapterComments.author_id))
    .where(eq(chapterComments.chapter_id, chapter.id))
    .orderBy(desc(chapterComments.created_at), desc(chapterComments.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);

  const authorIds = [...new Set(page.map((r) => r.author_id))];
  const homes = authorIds.length
    ? await db
        .select({
          user_id: chapterMemberships.user_id,
          chapter_id: chapterMemberships.chapter_id,
          name: chapters.name,
        })
        .from(chapterMemberships)
        .innerJoin(chapters, eq(chapters.id, chapterMemberships.chapter_id))
        .where(
          and(
            inArray(chapterMemberships.user_id, authorIds),
            eq(chapterMemberships.status, "active"),
          ),
        )
    : [];

  return {
    chapters: list,
    homeChapterIds: homeIds,
    chapter,
    isOwn: own,
    canComment: await canComment(db, uid),
    comments: page.map(({ author_id, author_name, ...c }) => {
      const mine = author_id === uid;
      const theirs = homes.filter((h) => h.user_id === author_id);
      const visiting = theirs.length > 0 && !theirs.some((h) => h.chapter_id === chapter.id);
      return {
        ...c,
        author_name: author_name || "Member",
        // Named only when the author belongs to a different chapter.
        visiting_from: visiting ? theirs[0]!.name : null,
        mine,
        can_edit: mine && own,
        can_delete: (mine && own) || manages,
      };
    }),
    hasMore: rows.length > limit,
  };
}

export async function addChapterComment(
  db: DB,
  uid: string,
  data: { chapterId: string; body: string },
) {
  await assertReader(db, uid);
  if (!(await canComment(db, uid))) fail("You need an active chapter membership to comment.");
  const body = cleanBody(data.body);
  const [chapter] = await db
    .select({ id: chapters.id })
    .from(chapters)
    .where(eq(chapters.id, data.chapterId));
  if (!chapter) fail("Chapter not found.");
  const id = crypto.randomUUID();
  await db.insert(chapterComments).values({ id, chapter_id: data.chapterId, author_id: uid, body });
  return id;
}

async function findComment(db: DB, id: string) {
  const [comment] = await db.select().from(chapterComments).where(eq(chapterComments.id, id));
  if (!comment) fail("That comment is no longer there.");
  return comment!;
}

export async function editChapterComment(db: DB, uid: string, data: { id: string; body: string }) {
  await assertReader(db, uid);
  const comment = await findComment(db, data.id);
  if (comment.author_id !== uid) fail("You can only edit your own comments.");
  if (!(await canAccessChapter(db, uid, comment.chapter_id)))
    fail("You can only edit comments in your own chapter.");
  await db
    .update(chapterComments)
    .set({ body: cleanBody(data.body), edited_at: new Date() })
    .where(eq(chapterComments.id, comment.id));
}

export async function deleteChapterComment(db: DB, uid: string, data: { id: string }) {
  await assertReader(db, uid);
  const comment = await findComment(db, data.id);
  const manages = await isChapterLeader(db, uid, comment.chapter_id);
  if (!manages) {
    if (comment.author_id !== uid) fail("You can only delete your own comments.");
    if (!(await canAccessChapter(db, uid, comment.chapter_id)))
      fail("You can only delete comments in your own chapter.");
  }
  await db.transaction(async (tx) => {
    await tx.delete(chapterComments).where(eq(chapterComments.id, comment.id));
    if (comment.author_id !== uid) {
      await tx.insert(auditLog).values({
        actor_id: uid,
        action: "chapter_comment_removed",
        target_type: "chapter_comment",
        target_id: comment.id,
        details: { chapter_id: comment.chapter_id, author_id: comment.author_id },
      });
    }
  });
}
