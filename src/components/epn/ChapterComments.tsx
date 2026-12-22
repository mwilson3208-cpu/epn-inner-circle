import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  addChapterComment,
  deleteChapterComment,
  editChapterComment,
  getChapterComments,
  type ChapterComment,
} from "@/lib/chapter-comments.functions";
import { safeTimeZone } from "@/lib/timezones";
import { Card, EmptyState } from "./Section";
import { selectClass } from "./Admin";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const PAGE = 50;
const MAX = 2000;

const errorText = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong. Try again.";

export function ChapterComments() {
  const qc = useQueryClient();
  const [chapterId, setChapterId] = useState<string>();
  const [limit, setLimit] = useState(PAGE);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const { data, error, isPlaceholderData, refetch } = useQuery({
    queryKey: ["chapter-comments", chapterId ?? "home", limit],
    queryFn: () => getChapterComments({ data: { ...(chapterId ? { chapterId } : {}), limit } }),
    placeholderData: keepPreviousData,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["chapter-comments"] });

  if (error) {
    return (
      <Card title="Chapter comments">
        <EmptyState
          message="We could not load the comments."
          hint={errorText(error)}
          action={
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          }
        />
      </Card>
    );
  }
  if (!data) return <Skeleton className="h-64 w-full rounded-xl" />;
  if (!data.chapter)
    return (
      <Card title="Chapter comments">
        <EmptyState message="No chapters yet." />
      </Card>
    );

  const { chapter } = data;

  async function add(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      await addChapterComment({ data: { chapterId: chapter.id, body: draft } });
      setDraft("");
      toast.success("Comment added.");
      await refresh();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card title="Chapter comments">
      <div className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="comment-chapter">Chapter</Label>
          <select
            id="comment-chapter"
            className={selectClass}
            value={chapterId ?? chapter.id}
            onChange={(e) => {
              setChapterId(e.target.value);
              setLimit(PAGE);
            }}
          >
            {data.chapters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {data.homeChapterIds.includes(c.id) ? " (your chapter)" : ""}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">
            Members of every chapter can read these comments.
          </p>
        </div>

        {data.canComment && (
          <form onSubmit={add} className="space-y-2">
            <Label htmlFor="new-comment">Comment on {chapter.name}</Label>
            <Textarea
              id="new-comment"
              rows={3}
              maxLength={MAX}
              required
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            {!data.isOwn && (
              <p className="text-xs text-muted-foreground">
                You are visiting this chapter. Comments you add here can't be edited or deleted
                afterward, so check yours before you post.
              </p>
            )}
            <Button type="submit" disabled={saving || isPlaceholderData || !draft.trim()}>
              {saving ? "Posting" : "Post comment"}
            </Button>
          </form>
        )}

        <div aria-busy={isPlaceholderData} className={isPlaceholderData ? "opacity-60" : ""}>
          {data.comments.length === 0 ? (
            <EmptyState
              message="No comments yet."
              {...(data.canComment ? { hint: "Be the first to say something." } : {})}
            />
          ) : (
            <ul className="space-y-3">
              {data.comments.map((c) => (
                <CommentItem
                  key={c.id}
                  comment={c}
                  timezone={chapter.timezone}
                  onChanged={refresh}
                />
              ))}
            </ul>
          )}
          {data.hasMore && limit < 1000 && (
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              disabled={isPlaceholderData}
              onClick={() => setLimit(limit + PAGE)}
            >
              Show older comments
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

function CommentItem({
  comment,
  timezone,
  onChanged,
}: {
  comment: ChapterComment;
  timezone: string;
  onChanged: () => Promise<unknown>;
}) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [body, setBody] = useState(comment.body);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      setMode("view");
      await onChanged();
    } catch (err) {
      toast.error(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const when = new Date(comment.created_at).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: safeTimeZone(timezone),
  });

  return (
    <li className="rounded-lg border border-border p-4">
      <p className="text-sm">
        <span className="font-semibold">{comment.author_name}</span>
        {comment.mine && <span className="text-muted-foreground"> (you)</span>}
        {comment.visiting_from && (
          <span className="ml-2 inline-flex rounded-full border border-primary px-2 py-0.5 text-xs text-primary">
            {comment.visiting_from}
          </span>
        )}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        {when}
        {comment.edited_at ? " · Edited" : ""}
      </p>

      {mode === "edit" ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              () => editChapterComment({ data: { id: comment.id, body } }),
              "Comment updated.",
            );
          }}
        >
          <Label htmlFor={`comment-${comment.id}`} className="sr-only">
            Edit comment
          </Label>
          <Textarea
            id={`comment-${comment.id}`}
            rows={3}
            maxLength={MAX}
            required
            autoFocus
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy || !body.trim()}>
              Save changes
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setMode("view")}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-3 whitespace-pre-wrap break-words text-sm">{comment.body}</p>
      )}

      {mode === "view" && (comment.can_edit || comment.can_delete) && (
        <div className="mt-3 flex gap-2">
          {comment.can_edit && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setBody(comment.body);
                setMode("edit");
              }}
            >
              <Pencil aria-hidden />
              Edit
            </Button>
          )}
          {comment.can_delete && (
            <Button variant="ghost" size="sm" onClick={() => setMode("delete")}>
              <Trash2 aria-hidden />
              Delete
            </Button>
          )}
        </div>
      )}
      {mode === "delete" && (
        <div
          className="mt-3 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Confirm delete"
        >
          <span className="text-sm">Delete this comment for good?</span>
          <Button
            variant="destructive"
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(() => deleteChapterComment({ data: { id: comment.id } }), "Comment deleted.")
            }
          >
            Delete
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setMode("view")}>
            Cancel
          </Button>
        </div>
      )}
    </li>
  );
}
