// On the Roles page: shows the chapters an administrator belongs to, and lets administrators
// (themselves included) join more chapters, move between them, or leave one.
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { rpc } from "@/lib/actions.functions";
import type { ChapterOpenSeat, ChapterRosterMember } from "@/lib/data.functions";
import type { Chapter } from "@/lib/admin";
import { ADMIN_SEAT, ADMIN_SEAT_LABEL } from "@/lib/member-industries";
import { selectClass, StatusBadge } from "@/components/epn/Admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AdminChapter({
  userId,
  name,
  chapters,
  memberships,
  openSeats,
  onChanged,
}: {
  userId: string;
  name: string;
  chapters: Chapter[];
  /** Every chapter they are in now. Administrators can be in several. */
  memberships: ChapterRosterMember[];
  openSeats: ChapterOpenSeat[];
  onChanged: () => Promise<void>;
}) {
  const [panel, setPanel] = useState<{ kind: "add" | "move" | "remove"; id?: string } | null>(null);
  const [chapterId, setChapterId] = useState("");
  // The Admin seat never runs out, so it is the default for administrators.
  const [industryId, setIndustryId] = useState<string>(ADMIN_SEAT);
  const [busy, setBusy] = useState(false);

  const nameOf = (id: string | undefined) =>
    chapters.find((chapter) => chapter.id === id)?.name ?? "Unknown chapter";
  const choices = chapters.filter(
    (chapter) => !memberships.some((item) => item.chapter_id === chapter.id),
  );
  const seats = openSeats.filter((seat) => seat.chapter_id === chapterId);
  // The membership being moved or removed; undefined while adding a chapter.
  const membership = memberships.find((item) => item.membership_id === panel?.id);
  const isOpen = (kind: "add" | "move" | "remove", id?: string) =>
    panel?.kind === kind && panel.id === id;

  function toggle(kind: "add" | "move" | "remove", id?: string) {
    setPanel(isOpen(kind, id) ? null : { kind, ...(id ? { id } : {}) });
    setChapterId("");
    setIndustryId(ADMIN_SEAT);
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
    await finish(error, `${name} is now a member of ${nameOf(chapterId)}.`);
  }

  async function switchToAdminSeat(item: ChapterRosterMember) {
    setBusy(true);
    const { error } = await rpc("admin_change_member_industry", {
      _membership: item.membership_id,
      _industry: ADMIN_SEAT,
    });
    await finish(
      error,
      `${name} now uses the Admin seat in ${nameOf(item.chapter_id)}. ${item.industry_name} is open again.`,
    );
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
    await finish(
      error,
      `${name} is no longer in ${nameOf(membership.chapter_id)}. They are still an administrator.`,
    );
  }

  return (
    <div className="border-t border-border pt-3 text-sm">
      <div className="space-y-3">
        {memberships.length === 0 && (
          <p>
            <span className="text-muted-foreground">Chapter:</span> Not a chapter member
          </p>
        )}
        {memberships.map((item) => (
          <div
            key={item.membership_id}
            className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <p>
              <span className="text-muted-foreground">Chapter:</span> {nameOf(item.chapter_id)}
              {item.industry_name && (
                <span className="text-muted-foreground"> · {item.industry_name}</span>
              )}
              {item.status !== "active" && (
                <span className="ml-2">
                  <StatusBadge value={item.status} />
                </span>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              {item.industry_name && !item.admin_seat && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void switchToAdminSeat(item)}
                >
                  Use Admin seat
                </Button>
              )}
              {choices.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggle("move", item.membership_id)}
                  aria-expanded={isOpen("move", item.membership_id)}
                >
                  {isOpen("move", item.membership_id) ? "Cancel" : "Move chapter"}
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => toggle("remove", item.membership_id)}
                aria-expanded={isOpen("remove", item.membership_id)}
              >
                {isOpen("remove", item.membership_id) ? "Cancel" : "Remove from chapter"}
              </Button>
            </div>
          </div>
        ))}
        {choices.length > 0 && (
          <Button
            size="sm"
            variant={isOpen("add") ? "outline" : "default"}
            onClick={() => toggle("add")}
            aria-expanded={isOpen("add")}
          >
            {isOpen("add")
              ? "Cancel"
              : memberships.length
                ? "Add another chapter"
                : "Assign to a chapter"}
          </Button>
        )}
      </div>

      {(panel?.kind === "add" || (panel?.kind === "move" && membership)) && (
        <form onSubmit={assign} className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`admin-chapter-${userId}`}>Chapter</Label>
            <select
              id={`admin-chapter-${userId}`}
              className={selectClass}
              value={chapterId}
              onChange={(event) => {
                setChapterId(event.target.value);
                setIndustryId(ADMIN_SEAT);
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
              disabled={!chapterId}
              required
            >
              <option value={ADMIN_SEAT}>{ADMIN_SEAT_LABEL}</option>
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
                ? `This gives up their seat in ${nameOf(membership.chapter_id)}. To keep it, use Add another chapter instead.`
                : "The Admin seat can be used by any number of administrators, in any number of chapters, and leaves every industry seat open for members."}
            </p>
            <Button type="submit" disabled={busy || !chapterId || !industryId}>
              {busy ? "Saving" : membership ? "Move to this chapter" : "Assign to this chapter"}
            </Button>
          </div>
        </form>
      )}

      {panel?.kind === "remove" && membership && (
        <form onSubmit={remove} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-2">
            <Label htmlFor={`admin-reason-${userId}`}>
              Reason for leaving {nameOf(membership.chapter_id)} (kept in the records).
              Administrator rights stay in place.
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
