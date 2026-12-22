// The "Chapter Members" box on each chapter card: the roster, an Add member form, and Remove.
import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { rpc } from "@/lib/actions.functions";
import { createMemberAccount } from "@/lib/admin.functions";
import type { ChapterOpenSeat, ChapterRosterMember } from "@/lib/data.functions";
import type { Chapter, Profile } from "@/lib/admin";
import { ADMIN_SEAT, ADMIN_SEAT_LABEL } from "@/lib/member-industries";
import { selectClass, StatusBadge } from "@/components/epn/Admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Mode = "existing" | "new";

export function ChapterMembers({
  chapter,
  members,
  chapters,
  allMembers,
  openSeats,
  profiles,
  seatHolders,
  adminIds,
  myId,
  isAdmin,
  onChanged,
}: {
  chapter: Chapter;
  members: ChapterRosterMember[];
  chapters: Chapter[];
  /** Members of every chapter this person manages, to spot people who are in another one. */
  allMembers: ChapterRosterMember[];
  openSeats: ChapterOpenSeat[];
  profiles: Profile[];
  seatHolders: string[];
  /** Administrators, who may belong to several chapters. Empty unless the viewer is one. */
  adminIds: string[];
  myId: string | undefined;
  isAdmin: boolean;
  onChanged: () => Promise<void>;
}) {
  const [adding, setAdding] = useState(false);
  const [mode, setMode] = useState<Mode>("existing");
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // People who can be added from existing accounts: not already in this chapter, and in no other
  // chapter unless they are an administrator. Leaders cannot add themselves.
  const candidates = profiles.filter(
    (p) =>
      (isAdmin || p.id !== myId) &&
      !members.some((m) => m.user_id === p.id) &&
      (adminIds.includes(p.id) || (!allMembers.some((m) => m.user_id === p.id) && !seatHolders.includes(p.id))),
  );
  // Administrators can also pick a regular member seated in another chapter; that moves them here.
  const movable = isAdmin
    ? profiles.flatMap((p) => {
        const m = allMembers.find((row) => row.user_id === p.id && row.chapter_id !== chapter.id);
        return m && seatHolders.includes(p.id) && !adminIds.includes(p.id) ? [{ profile: p, membership: m }] : [];
      })
    : [];
  const noOne = candidates.length + movable.length === 0;
  const [pickedId, setPickedId] = useState("");
  const pickedAdmin = adminIds.includes(pickedId);
  const moving = movable.find((item) => item.profile.id === pickedId);
  const chapterName = (id: string) => chapters.find((c) => c.id === id)?.name ?? "another chapter";
  const personLabel = (p: Profile) =>
    `${p.full_name || p.email}${p.full_name && p.email ? ` (${p.email})` : ""}${p.id === myId ? " (you)" : ""}`;
  const noSeats = openSeats.length === 0;

  async function addExisting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const user = String(form.get("user") ?? "");
    const industry = String(form.get("industry") ?? "");
    if (!user || !industry) return;
    setBusy(true);
    const { error } = moving
      ? await rpc("admin_move_member", { _membership: moving.membership.membership_id, _to_chapter: chapter.id, _to_industry: industry })
      : await rpc("admin_assign_open_member", { _user: user, _chapter: chapter.id, _industry: industry });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(moving ? `Moved to ${chapter.name}.` : `Added to ${chapter.name}.`);
    setPickedId("");
    setAdding(false);
    await onChanged();
  }

  async function addNew(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const result = await createMemberAccount({
        data: {
          fullName: String(form.get("full_name") ?? ""),
          email: String(form.get("email") ?? ""),
          chapterId: chapter.id,
          industryId: String(form.get("industry") ?? ""),
        },
      });
      toast.success(
        result.existing
          ? `Added to ${chapter.name} using their existing account.`
          : result.emailSent
          ? `Added to ${chapter.name}. We emailed them a link to set their password.`
          : `Added to ${chapter.name}. No email was sent; they can use "Forgot your password?" to sign in.`,
      );
      setAdding(false);
      await onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add this member.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(event: FormEvent<HTMLFormElement>, membershipId: string) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    if (!reason) return;
    setBusy(true);
    const { error } = await rpc("admin_remove_member", { _membership: membershipId, _reason: reason });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Member removed. Any industry seat they held is open again.");
    setRemovingId(null);
    await onChanged();
  }

  // Administrators can take the Admin seat, which never runs out, so it is their default.
  const seatSelect = (id: string, forAdmin = false) => (
    <div className="space-y-2">
      <Label htmlFor={id}>Industry seat</Label>
      <select key={String(forAdmin)} id={id} name="industry" className={selectClass} defaultValue={forAdmin ? ADMIN_SEAT : ""} required disabled={noSeats && !forAdmin}>
        {forAdmin && <option value={ADMIN_SEAT}>{ADMIN_SEAT_LABEL}</option>}
        <option value="">{noSeats ? "No open seats" : "Choose an open seat"}</option>
        {openSeats.map((seat) => (
          <option key={seat.industry_id} value={seat.industry_id}>
            {seat.industry_name}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="mt-5 rounded-lg border border-border p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold">
          Chapter Members <span className="font-normal text-muted-foreground">({members.length})</span>
        </p>
        <Button size="sm" variant={adding ? "outline" : "default"} onClick={() => setAdding(!adding)} aria-expanded={adding}>
          {adding ? <X aria-hidden /> : <Plus aria-hidden />}
          {adding ? "Close" : "Add member"}
        </Button>
      </div>

      {adding && (
        <div className="mt-4 rounded-lg border border-primary/40 p-4">
          <div className="mb-4 flex gap-2" role="tablist">
            <Button size="sm" type="button" variant={mode === "existing" ? "default" : "outline"} onClick={() => setMode("existing")}>
              Someone with an account
            </Button>
            <Button size="sm" type="button" variant={mode === "new" ? "default" : "outline"} onClick={() => setMode("new")}>
              Someone new
            </Button>
          </div>
          {noSeats && !(mode === "existing" && pickedAdmin) && (
            <p className="mb-3 text-sm text-muted-foreground">
              This chapter has no open industry seats. Open or add seats on the <Link to="/admin/seats" className="text-primary underline">Seats</Link> page first.
            </p>
          )}
          {mode === "existing" ? (
            <form onSubmit={addExisting} className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`add-user-${chapter.id}`}>Person</Label>
                <select id={`add-user-${chapter.id}`} name="user" className={selectClass} value={pickedId} onChange={(event) => setPickedId(event.target.value)} required>
                  <option value="">{!noOne ? "Choose a person" : "No one available to add"}</option>
                  {candidates.map((p) => (
                    <option key={p.id} value={p.id}>
                      {personLabel(p)}
                    </option>
                  ))}
                  {movable.length > 0 && (
                    <optgroup label="In another chapter (will move)">
                      {movable.map(({ profile, membership }) => (
                        <option key={profile.id} value={profile.id}>
                          {personLabel(profile)} · {chapterName(membership.chapter_id)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {moving && (
                  <p className="text-xs text-muted-foreground">
                    This moves them out of {chapterName(moving.membership.chapter_id)}, which frees their seat there and ends any Chapter Leader role they hold there. A person can belong to one chapter at a time.
                  </p>
                )}
                {noOne && (
                  <p className="text-xs text-muted-foreground">Everyone with an account already has a seat. Use "Someone new" to add a new person.</p>
                )}
              </div>
              {seatSelect(`add-seat-${chapter.id}`, pickedAdmin)}
              <div className="md:col-span-2">
                <Button type="submit" disabled={busy || (noSeats && !pickedAdmin) || noOne}>
                  {busy ? "Saving" : moving ? `Move to ${chapter.name}` : `Add to ${chapter.name}`}
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={addNew} className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`new-name-${chapter.id}`}>Full name</Label>
                <Input id={`new-name-${chapter.id}`} name="full_name" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`new-email-${chapter.id}`}>Email</Label>
                <Input id={`new-email-${chapter.id}`} name="email" type="email" required />
              </div>
              {seatSelect(`new-seat-${chapter.id}`)}
              <p className="self-end text-xs text-muted-foreground">
                Creates their account and emails them a link to set a password.
              </p>
              <div className="md:col-span-2">
                <Button type="submit" disabled={busy || noSeats}>
                  {busy ? "Adding" : `Create account and add to ${chapter.name}`}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {members.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No members yet. Use Add member to add the first one.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {members.map((m) => (
            <li key={m.membership_id} className="py-2 text-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  {m.full_name || m.email || "Member"}
                  {m.industry_name && <span className="text-muted-foreground"> · {m.industry_name}</span>}
                  {m.status !== "active" && <span className="ml-2"><StatusBadge value={m.status} /></span>}
                </span>
                {(isAdmin || m.user_id !== myId) && (
                  <Button size="sm" variant="outline" onClick={() => setRemovingId(removingId === m.membership_id ? null : m.membership_id)}>
                    {removingId === m.membership_id ? "Cancel" : "Remove"}
                  </Button>
                )}
              </div>
              {removingId === m.membership_id && (
                <form onSubmit={(event) => remove(event, m.membership_id)} className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-1">
                    <Label htmlFor={`reason-${m.membership_id}`}>Reason for removing (kept in the records)</Label>
                    <Input id={`reason-${m.membership_id}`} name="reason" required />
                  </div>
                  <Button type="submit" variant="outline" disabled={busy}>
                    Confirm remove
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
