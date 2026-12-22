// Server functions for chapter comments. The rules are enforced in src/server/chapter-comments.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/middleware";

async function friendly<T>(fn: () => Promise<T>): Promise<T> {
  const { CommentError } = await import("@/server/chapter-comments");
  try {
    return await fn();
  } catch (err) {
    if (err instanceof CommentError) throw new Error(err.message);
    throw err;
  }
}

export interface ChapterComment {
  id: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  author_name: string;
  visiting_from: string | null;
  mine: boolean;
  can_edit: boolean;
  can_delete: boolean;
}
export interface ChapterCommentsPage {
  chapters: { id: string; name: string; timezone: string }[];
  homeChapterId: string | null;
  chapter: { id: string; name: string; timezone: string } | null;
  /** The viewer belongs to or leads this chapter, so they can edit and delete their comments here. */
  isOwn: boolean;
  canComment: boolean;
  comments: ChapterComment[];
  hasMore: boolean;
}

const body = z.string().max(5000);

export const getChapterComments = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .inputValidator(
    z.object({
      chapterId: z.string().uuid().optional(),
      limit: z.number().int().min(1).max(1000).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { getChapterComments: load } = await import("@/server/chapter-comments");
    const { toWire } = await import("@/server/wire");
    return toWire(
      await friendly(() => load(context.db, context.user.id, data)),
    ) as unknown as ChapterCommentsPage;
  });

export const addChapterComment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(z.object({ chapterId: z.string().uuid(), body }))
  .handler(async ({ data, context }) => {
    const { addChapterComment: add } = await import("@/server/chapter-comments");
    return { id: await friendly(() => add(context.db, context.user.id, data)) };
  });

export const editChapterComment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(z.object({ id: z.string().uuid(), body }))
  .handler(async ({ data, context }) => {
    const { editChapterComment: edit } = await import("@/server/chapter-comments");
    await friendly(() => edit(context.db, context.user.id, data));
    return { ok: true };
  });

export const deleteChapterComment = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { deleteChapterComment: remove } = await import("@/server/chapter-comments");
    await friendly(() => remove(context.db, context.user.id, data));
    return { ok: true };
  });
