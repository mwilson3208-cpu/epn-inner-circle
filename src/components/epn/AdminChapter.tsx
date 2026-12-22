// On the Roles page: shows which chapter an administrator belongs to, and lets administrators
// (themselves included) join a chapter, move to another one, or leave it.
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { rpc } from "@/lib/actions.functions";
import type { ChapterOpenSeat, ChapterRosterMember } from "@/lib/data.functions";
import type { Chapter } from "@/lib/admin";
import { selectClass, StatusBadge } from "@/components/epn/Admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AdminChapter({
  userId,
  name,
  chapters,
  membership,
  openSeats,
  onChanged,
}: {
  userId: string;
  name: string;
  chapters: Chapter[];
  /** Their current membership, if they are in a chapter. */
  membership: ChapterRosterMember | undefined;
  openSeats: ChapterOpenSeat[];
  onChanged: () => Promise<void>;
}) {
  const [panel, setPanel] = useState<"assign" | "remove" | null>(null);
  const [chapterId, setChapterId] = useState("");
  const [industryId, setIndustryId] = useState("");
  const [busy, setBusy] = useState(false);

  const current = chapters.find((chapter) => chapter.id === membership?.chapter_id);
  const choices = chapters.filter((chapter) => chapter.id !== membership?.chapter_id);
  const seats = openSeats.filter((seat) => seat.chapter_id === chapterId);

  function open(next: "assign" | "remove") {
    setPanel(panel === next ? null : next);
    setChapterId("");
    setIndustryId("");
  }

  async function finish(error: { message: string } | null, message: string) {
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(message);
    setPanel(null);
    await onChanged();
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chapterId || !industryId) return;
    setBusy(true);
    const { error } = membership
      ? await rpc("admin_move_member", {
          _membership: membership.membership_id,
          _to_chapter: chapterId,
          _to_industry: industryId,
        })
      : await rpc("admin_assign_open_member", {
          _user: userId,
          _chapter: chapterId,
          _industry: industryId,
        });
    const chapterName = chapters.find((chapter) => chapter.id === chapterId)?.name;
    await finish(error, `${name} is now a member of ${chapterName}.`);
  }

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    if (!reason || !membership) return;
    setBusy(true);
    const { error } = await rpc("admin_remove_member", {
      _membership: membership.membership_id,
      _reason: reason,
    });
    await finish(error, `${name} is no longer in a chapter. They are still an administrator.`);
  }

  return (
    <div className="border-t border-border pt-3 text-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="text-muted-foreground">Chapter:</span>{" "}
          {membership ? (current?.name ?? "Unknown chapter") : "Not a chapter member"}
          {membership?.industry_name && (
            <span className="text-muted-foreground"> · {membership.industry_name}</span>
          )}
          {membership && membership.status !== "active" && (
            <span className="ml-2">
              <StatusBadge value={membership.status} />
            </span>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {(!membership || choices.length > 0) && (
            <Button
              size="sm"
              variant={membership ? "outline" : "default"}
              onClick={() => open("assign")}
              aria-expanded={panel === "assign"}
            >
              {panel === "assign" ? "Cancel" : membership ? "Move chapter" : "Assign to a chapter"}
            </Button>
          )}
          {membership && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => open("remove")}
              aria-expanded={panel === "remove"}
            >
              {panel === "remove" ? "Cancel" : "Remove from chapter"}
            </Button>
          )}
        </div>
      </div>

      {panel === "assign" && (
        <form onSubmit={assign} className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`admin-chapter-${userId}`}>Chapter</Label>
            <select
              id={`admin-chapter-${userId}`}
              className={selectClass}
              value={chapterId}
              onChange={(event) => {
                setChapterId(event.target.value);
                setIndustryId("");
              }}
              required
            >
              <option value="">Choose a chapter</option>
              {choices.map((chapter) => (
                <option key={chapter.id} value={chapter.id}>
                  {chapter.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`admin-seat-${userId}`}>Industry seat</Label>
            <select
              id={`admin-seat-${userId}`}
              className={selectClass}
              value={industryId}
              onChange={(event) => setIndustryId(event.target.value)}
              disabled={!chapterId || seats.length === 0}
              required
            >
              <option value="">
                {!chapterId
                  ? "Choose a chapter first"
                  : seats.length === 0
                    ? "No open seats"
                    : "Choose an open seat"}
              </option>
              {seats.map((seat) => (
                <option key={seat.industry_id} value={seat.industry_id}>
                  {seat.industry_name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-3 md:col-span-2">
            <p className="text-xs text-muted-foreground">
              {membership
                ? `This gives up their seat in ${current?.name ?? "their current chapter"}. A person can belong to one chapter at a time.`
                : "They take this industry seat like any other member. A person can belong to one chapter at a time."}
            </p>
            <Button type="submit" disabled={busy || !chapterId || !industryId}>
              {busy ? "Saving" : membership ? "Move to this chapter" : "Assign to this chapter"}
            </Button>
          </div>
        </form>
      )}

      {panel === "remove" && (
        <form onSubmit={remove} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-2">
            <Label htmlFor={`admin-reason-${userId}`}>
              Reason (kept in the records). Administrator rights stay in place.
            </Label>
            <Input id={`admin-reason-${userId}`} name="reason" required />
          </div>
          <Button type="submit" variant="outline" disabled={busy}>
            Confirm remove
          </Button>
        </form>
      )}
    </div>
  );
}
