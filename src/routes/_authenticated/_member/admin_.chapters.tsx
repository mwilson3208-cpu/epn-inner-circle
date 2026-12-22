import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { rpc } from "@/lib/actions.functions";
import { getChapterLeaders, getChapterMembershipSummary } from "@/lib/data.functions";
import { ChapterMembers } from "@/components/epn/ChapterMembers";
import { isLeaderOrAdmin, meQuery } from "@/lib/session";
import { adminChaptersQuery, adminProfilesQuery, chapterRostersQuery, formatLabel, formatMoney, throwIfError, type Chapter } from "@/lib/admin";
import { safeTimeZone, TIME_ZONE_OPTIONS } from "@/lib/timezones";
import { AdminError, AdminLoading, AdminScreen, selectClass, StatusBadge } from "@/components/epn/Admin";
import { Card, EmptyState } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const leadersQuery = queryOptions({
  queryKey: ["admin", "chapter-leaders"],
  queryFn: () => getChapterLeaders(),
});

const chapterMembershipsQuery = queryOptions({
  queryKey: ["admin", "chapter-membership-options"],
  queryFn: () => getChapterMembershipSummary(),
});

export const Route = createFileRoute("/_authenticated/_member/admin_/chapters")({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (!me || !isLeaderOrAdmin(me.roles)) throw new Error("Chapter Leader or EPN Administrator access required.");
  },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(adminChaptersQuery), context.queryClient.ensureQueryData(adminProfilesQuery), context.queryClient.ensureQueryData(leadersQuery), context.queryClient.ensureQueryData(chapterMembershipsQuery), context.queryClient.ensureQueryData(chapterRostersQuery)]); },
  pendingComponent: AdminLoading, errorComponent: AdminError,
  head: () => ({ meta: [
    { title: "Chapters | EPN Admin" }, { name: "description", content: "Create and edit chapters, pricing, meeting details, capacity, and Chapter Leaders." },
    { property: "og:title", content: "Chapters | EPN Admin" }, { property: "og:description", content: "Create and edit chapters, pricing, meeting details, capacity, and Chapter Leaders." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ChaptersAdmin,
});

function ChaptersAdmin() {
  const qc = useQueryClient();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: chapters } = useSuspenseQuery(adminChaptersQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const { data: leaders } = useSuspenseQuery(leadersQuery);
  const { data: memberships } = useSuspenseQuery(chapterMembershipsQuery);
  const { data: rosters } = useSuspenseQuery(chapterRostersQuery);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const isAdmin = me?.roles.includes("epn_admin") ?? false;

  async function saveChapter(event: FormEvent<HTMLFormElement>, chapter: Chapter | null) {
    event.preventDefault();
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const priceValue = String(form.get("price") ?? "");
    const price = (priceValue === "" ? null : Math.round(Number(priceValue) * 100)) as number;
    const { error } = await rpc("save_chapter", {
      _id: (chapter?.id ?? null) as string,
      _name: String(form.get("name") ?? ""), _area: String(form.get("area") ?? ""),
      _status: String(form.get("status") ?? "forming") as Chapter["status"],
      _schedule: String(form.get("schedule") ?? ""), _location: String(form.get("location") ?? ""),
      _timezone: String(form.get("timezone") ?? "America/Chicago"), _capacity: Number(form.get("capacity")),
      _price_cents: price, _billing_period: String(form.get("billing_period") ?? "monthly"),
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setEditingId(null);
    toast.success(chapter ? "Chapter updated." : "Chapter created with its private chapter space and industry seats.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function setLeader(event: FormEvent<HTMLFormElement>, chapterId: string, assign: boolean, userId?: string) {
    event.preventDefault();
    const user = userId ?? String(new FormData(event.currentTarget).get("user") ?? "");
    if (!user) return;
    setBusy(true);
    const { error } = await rpc("admin_set_role", { _user: user, _role: "chapter_leader", _assign: assign, _chapter: chapterId });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(assign ? "Chapter Leader assigned." : "Chapter Leader removed.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  return (
    <AdminScreen title="Chapters" description="Manage each chapter's members, meeting details, capacity, membership price, and leaders. Prices are for records only; billing stays in QuickBooks.">
      {isAdmin && <details className="rounded-xl border border-primary bg-card p-5"><summary className="tap cursor-pointer font-display font-semibold text-primary">Create a chapter</summary><ChapterForm chapter={null} busy={busy} onSave={saveChapter} /></details>}
      {chapters.length === 0 ? <EmptyState message="No chapters yet" hint={isAdmin ? "Create the first chapter above. Its private chapter space and seat map are created automatically." : "An EPN Administrator must assign you to a chapter."} /> : (
        <div className="space-y-5">{chapters.map((chapter) => {
          const chapterLeaders = leaders.filter((leader) => leader.chapter_id === chapter.id);
          const isEditing = editingId === chapter.id;
          return <Card key={chapter.id} title={chapter.name} action={<div className="flex shrink-0 items-center gap-2"><Button size="sm" variant="outline" onClick={() => setEditingId(isEditing ? null : chapter.id)} aria-expanded={isEditing}>{isEditing ? <X aria-hidden /> : <Pencil aria-hidden />}{isEditing ? "Close" : "Edit"}</Button><StatusBadge value={chapter.status} /></div>}>
            <div className="grid gap-3 text-sm md:grid-cols-3"><p><span className="text-muted-foreground">Area:</span> {chapter.area_served || "Not set"}</p><p><span className="text-muted-foreground">Capacity:</span> {chapter.seat_capacity}</p><p><span className="text-muted-foreground">Price:</span> {formatMoney(chapter.membership_price_cents)} / {chapter.billing_period ?? "period not set"}</p></div>
            {isEditing && <div className="mt-5 rounded-lg border border-border p-4"><ChapterForm chapter={chapter} busy={busy} onSave={saveChapter} /></div>}
            <ChapterMembers
              chapter={chapter}
              members={rosters.members.filter((m) => m.chapter_id === chapter.id)}
              chapters={chapters}
              allMembers={rosters.members}
              openSeats={rosters.openSeats.filter((seat) => seat.chapter_id === chapter.id)}
              profiles={profiles}
              seatHolders={rosters.seatHolders}
              adminIds={rosters.adminIds}
              myId={me?.userId}
              isAdmin={isAdmin}
              onChanged={async () => { await Promise.all([qc.invalidateQueries({ queryKey: ["admin"] }), qc.invalidateQueries({ queryKey: ["me"] })]); }}
            />
            <div className="mt-5 rounded-lg border border-border p-4"><p className="font-semibold">Chapter Leaders</p>{chapterLeaders.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No leaders assigned.{isAdmin ? " Assign one below." : ""}</p> : <ul className="mt-3 space-y-2">{chapterLeaders.map((leader) => <li key={leader.id} className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between"><span>{profiles.find((profile) => profile.id === leader.user_id)?.full_name ?? "Member"}</span>{isAdmin && <form onSubmit={(event) => setLeader(event, chapter.id, false, leader.user_id)}><Button type="submit" size="sm" variant="outline" disabled={busy}>Remove leader</Button></form>}</li>)}</ul>}{isAdmin && <form onSubmit={(event) => setLeader(event, chapter.id, true)} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"><div className="flex-1 space-y-2"><Label htmlFor={`leader-${chapter.id}`}>Assign a leader</Label><select id={`leader-${chapter.id}`} name="user" className={selectClass} required><option value="">Choose a member</option>{profiles.filter((profile) => !chapterLeaders.some((leader) => leader.user_id === profile.id) && memberships.some((membership) => membership.user_id === profile.id && membership.chapter_id === chapter.id && membership.status === "active")).map((profile) => <option key={profile.id} value={profile.id}>{profile.full_name || profile.email}</option>)}</select></div><Button type="submit" variant="outline" disabled={busy}>Assign leader</Button></form>}</div>
          </Card>;
        })}</div>
      )}
    </AdminScreen>
  );
}

function ChapterForm({ chapter, busy, onSave }: { chapter: Chapter | null; busy: boolean; onSave: (event: FormEvent<HTMLFormElement>, chapter: Chapter | null) => void }) {
  const savedZone = safeTimeZone(chapter?.timezone);
  // Keep a valid time zone that was saved earlier but is not in the list.
  const zones = TIME_ZONE_OPTIONS.some((zone) => zone.value === savedZone) ? TIME_ZONE_OPTIONS : [...TIME_ZONE_OPTIONS, { value: savedZone, label: savedZone }];
  return <form onSubmit={(event) => onSave(event, chapter)} className="mt-5 grid gap-4 md:grid-cols-2">
    <div className="space-y-2"><Label htmlFor={`${chapter?.id ?? "new"}-name`}>Chapter name</Label><Input id={`${chapter?.id ?? "new"}-name`} name="name" defaultValue={chapter?.name} required /></div>
    <div className="space-y-2"><Label htmlFor={`${chapter?.id ?? "new"}-area`}>Area served</Label><Input id={`${chapter?.id ?? "new"}-area`} name="area" defaultValue={chapter?.area_served ?? ""} /></div>
    <div className="space-y-2"><Label htmlFor={`${chapter?.id ?? "new"}-status`}>Status</Label><select id={`${chapter?.id ?? "new"}-status`} name="status" className={selectClass} defaultValue={chapter?.status ?? "forming"}>{["forming", "open", "full", "paused"].map((status) => <option key={status} value={status}>{formatLabel(status)}</option>)}</select></div>
    <div className="space-y-2"><Label htmlFor={`${chapter?.id ?? "new"}-schedule`}>Meeting schedule</Label><Input id={`${chapter?.id ?? "new"}-schedule`} name="schedule" defaultValue={chapter?.meeting_schedule ?? ""} placeholder="Second and fourth Wednesday, 7:30 AM" /></div>
    <div className="space-y-2 md:col-span-2"><Label htmlFor={`${chapter?.id ?? "new"}-location`}>Default meeting location</Label><Input id={`${chapter?.id ?? "new"}-location`} name="location" defaultValue={chapter?.default_location ?? ""} /></div>
    <div className="space-y-2"><Label htmlFor={`${chapter?.id ?? "new"}-timezone`}>Time zone</Label><select id={`${chapter?.id ?? "new"}-timezone`} name="timezone" className={selectClass} defaultValue={savedZone} required>{zones.map((zone) => <option key={zone.value} value={zone.value}>{zone.label}</option>)}</select></div>
    <div className="space-y-2"><Label htmlFor={`${chapter?.id ?? "new"}-capacity`}>Seat capacity</Label><Input id={`${chapter?.id ?? "new"}-capacity`} name="capacity" type="number" min="1" defaultValue={chapter?.seat_capacity ?? 30} required /></div>
    <div className="space-y-2"><Label htmlFor={`${chapter?.id ?? "new"}-price`}>Membership price (USD)</Label><Input id={`${chapter?.id ?? "new"}-price`} name="price" type="number" min="0" step="0.01" defaultValue={chapter?.membership_price_cents == null ? "" : (chapter.membership_price_cents / 100).toFixed(2)} /></div>
    <div className="space-y-2"><Label htmlFor={`${chapter?.id ?? "new"}-billing`}>Billing period</Label><select id={`${chapter?.id ?? "new"}-billing`} name="billing_period" className={selectClass} defaultValue={chapter?.billing_period ?? "monthly"}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="annual">Annual</option></select></div>
    <div className="md:col-span-2"><Button type="submit" disabled={busy}>{busy ? "Saving" : chapter ? "Save chapter" : "Create chapter"}</Button></div>
  </form>;
}
