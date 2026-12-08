import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isLeaderOrAdmin, meQuery } from "@/lib/session";
import { adminChaptersQuery, adminProfilesQuery, formatDate, formatLabel, isoDate, profileName, throwIfError } from "@/lib/admin";
import { validateAdminSearch } from "@/lib/admin-search";
import { AdminChapterFilter, AdminError, AdminLoading, AdminScreen, selectClass, StatusBadge } from "@/components/epn/Admin";
import { Card, EmptyState } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const engagementQuery = (chapter?: string) => queryOptions({
  queryKey: ["admin", "engagement", chapter ?? ""],
  queryFn: async () => {
    let chapterQuery = supabase.from("chapters").select("id");
    if (chapter) chapterQuery = chapterQuery.eq("id", chapter);
    const { data: chapterRows, error: chapterError } = await chapterQuery;
    throwIfError(chapterError);
    const chapterIds = (chapterRows ?? []).map((item) => item.id);
    const engagementResults = await Promise.all(chapterIds.map((id) => supabase.rpc("admin_engagement", { _chapter: id })));
    engagementResults.forEach((result) => throwIfError(result.error));
    let eventQuery = supabase.from("events").select("*").order("starts_at", { ascending: false });
    if (chapter) eventQuery = eventQuery.eq("chapter_id", chapter); else eventQuery = eventQuery.in("chapter_id", chapterIds.length ? chapterIds : ["00000000-0000-0000-0000-000000000000"]);
    let membershipQuery = supabase.from("chapter_memberships").select("*").eq("status", "active");
    if (chapter) membershipQuery = membershipQuery.eq("chapter_id", chapter);
    let followupQuery = supabase.from("follow_up_notes").select("*").order("note_date", { ascending: false });
    if (chapter) followupQuery = followupQuery.eq("chapter_id", chapter);
    const [events, memberships, settings, followups] = await Promise.all([eventQuery, membershipQuery, supabase.from("app_settings").select("value").eq("key", "follow_up_thresholds").maybeSingle(), followupQuery]);
    throwIfError(events.error); throwIfError(memberships.error); throwIfError(settings.error); throwIfError(followups.error);
    const eventIds = (events.data ?? []).map((event) => event.id);
    const [rsvps, attendance] = await Promise.all([
      eventIds.length ? supabase.from("event_rsvps").select("*").in("event_id", eventIds) : Promise.resolve({ data: [], error: null }),
      eventIds.length ? supabase.from("event_attendance").select("*").in("event_id", eventIds) : Promise.resolve({ data: [], error: null }),
    ]);
    throwIfError(rsvps.error); throwIfError(attendance.error);
    return { engagement: engagementResults.flatMap((result) => result.data ?? []), events: events.data ?? [], memberships: memberships.data ?? [], settings: settings.data, followups: followups.data ?? [], rsvps: rsvps.data ?? [], attendance: attendance.data ?? [] };
  },
});

export const Route = createFileRoute("/_authenticated/_member/admin_/engagement")({
  validateSearch: validateAdminSearch,
  loaderDeps: ({ search }) => ({ chapter: search.chapter }),
  beforeLoad: async ({ context }) => { const me = await context.queryClient.ensureQueryData(meQuery); if (!me || !isLeaderOrAdmin(me.roles)) throw new Error("Chapter Leader or EPN Administrator access required."); },
  loader: async ({ context, deps }) => { await Promise.all([context.queryClient.ensureQueryData(adminChaptersQuery), context.queryClient.ensureQueryData(adminProfilesQuery), context.queryClient.ensureQueryData(engagementQuery(deps.chapter))]); },
  pendingComponent: AdminLoading, errorComponent: AdminError,
  head: () => ({ meta: [
    { title: "Attendance and engagement | EPN Admin" }, { name: "description", content: "Mark event attendance and review aggregate member engagement and personal follow-ups." },
    { property: "og:title", content: "Attendance and engagement | EPN Admin" }, { property: "og:description", content: "Mark event attendance and review aggregate member engagement and personal follow-ups." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: EngagementAdmin,
});

function EngagementAdmin() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const qc = useQueryClient();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: chapters } = useSuspenseQuery(adminChaptersQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const { data } = useSuspenseQuery(engagementQuery(search.chapter));
  const [busy, setBusy] = useState(false);
  const isAdmin = me?.roles.includes("epn_admin") ?? false;
  const thresholds = (data.settings?.value ?? { days_without_signin: 14, missed_checkins: 2, missed_meetings: 2 }) as { days_without_signin: number; missed_checkins: number; missed_meetings: number };
  const selectedEvent = data.events.find((event) => event.id === search.event) ?? data.events[0];
  const eventMembers = data.memberships.filter((membership) => membership.chapter_id === selectedEvent?.chapter_id);

  async function markAttendance(userId: string, status: string) {
    if (!selectedEvent || !status) return;
    setBusy(true);
    const { error } = await supabase.rpc("mark_event_attendance", { _event: selectedEvent.id, _user: userId, _status: status as "present" | "absent" | "excused" });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Attendance saved.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function saveThresholds(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const { error } = await supabase.rpc("save_follow_up_settings", { _days_without_signin: Number(form.get("days")), _missed_checkins: Number(form.get("checkins")), _missed_meetings: Number(form.get("meetings")) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Follow-up thresholds saved.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function addFollowup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    const { error } = await supabase.rpc("add_follow_up_note", { _chapter: String(form.get("chapter")), _member: String(form.get("member")), _date: String(form.get("date")), _outcome: String(form.get("outcome") ?? ""), _note: String(form.get("note") ?? "") });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    formElement.reset();
    toast.success("Follow-up note saved for leaders and administrators only.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  const engagementRows = data.engagement.map((row) => {
    const reasons: string[] = [];
    if (row.missed_checkins_streak >= thresholds.missed_checkins) reasons.push(`${row.missed_checkins_streak} missed check-ins`);
    if (row.missed_meetings_streak >= thresholds.missed_meetings) reasons.push(`${row.missed_meetings_streak} missed meetings`);
    const days = row.last_sign_in_at ? Math.floor((Date.now() - new Date(row.last_sign_in_at).getTime()) / 86_400_000) : Number.POSITIVE_INFINITY;
    if (days >= thresholds.days_without_signin) reasons.push(row.last_sign_in_at ? `${days} days without sign-in` : "No sign-in recorded");
    return { ...row, reasons };
  });

  return (
    <AdminScreen title="Attendance and engagement" description="Mark attendance, review completion counts, and log personal follow-ups. Private check-in answers, partner content, and messages are never shown.">
      <AdminChapterFilter chapters={chapters} value={search.chapter} onChange={(chapter) => void navigate({ replace: true, search: (previous) => ({ ...previous, chapter: chapter || undefined, event: undefined }) })} />
      <Card title="Event attendance">
        {!selectedEvent ? <EmptyState message="No events in this scope" hint="Choose another chapter. Event creation remains part of the calendar milestone." /> : <>
          <div className="max-w-xl space-y-2"><Label htmlFor="event-filter">Event</Label><select id="event-filter" className={selectClass} value={selectedEvent?.id ?? ""} onChange={(event) => void navigate({ replace: true, search: (previous) => ({ ...previous, event: event.target.value }) })}>{data.events.map((event) => <option key={event.id} value={event.id}>{event.title} · {formatDate(event.starts_at, true)}</option>)}</select></div>
          {eventMembers.length === 0 ? <EmptyState message="No active members for this event" hint="Add members to the event's chapter first." /> : <div className="mt-5 space-y-3">{eventMembers.map((membership) => {
            const existing = data.attendance.find((item) => item.event_id === selectedEvent.id && item.user_id === membership.user_id);
            const rsvp = data.rsvps.find((item) => item.event_id === selectedEvent.id && item.user_id === membership.user_id);
            const prefill = existing?.status ?? (rsvp?.status === "going" ? "present" : rsvp?.status === "not_going" ? "absent" : "");
            return <div key={membership.id} className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-[1fr_180px] sm:items-center"><div><p className="font-semibold">{profileName(profiles, membership.user_id)}</p><p className="text-sm text-muted-foreground">RSVP: {formatLabel(rsvp?.status ?? "no_response")}</p></div><div><Label htmlFor={`attendance-${membership.id}`} className="sr-only">Attendance for {profileName(profiles, membership.user_id)}</Label><select id={`attendance-${membership.id}`} className={selectClass} value={prefill} disabled={busy} onChange={(event) => markAttendance(membership.user_id, event.target.value)}><option value="" disabled>Choose attendance</option><option value="present">Present</option><option value="absent">Absent</option><option value="excused">Excused</option></select></div></div>;
          })}</div>}
        </>}
      </Card>

      <Card title="Needs a personal follow-up"><p className="mb-4 text-sm text-muted-foreground">Thresholds: {thresholds.missed_checkins} check-ins, {thresholds.missed_meetings} meetings, or {thresholds.days_without_signin} days without sign-in.</p>{engagementRows.filter((row) => row.reasons.length > 0).length === 0 ? <EmptyState message="No members currently cross the thresholds" hint="Review engagement below or adjust the thresholds if you are an administrator." /> : <div className="space-y-3">{engagementRows.filter((row) => row.reasons.length > 0).map((row) => <div key={row.user_id} className="rounded-lg border border-attention p-4"><p className="font-semibold">{profileName(profiles, row.user_id)}</p><p className="mt-1 text-sm text-attention">{row.reasons.join(" · ")}</p></div>)}</div>}</Card>

      {isAdmin && <Card title="Follow-up thresholds"><form onSubmit={saveThresholds} className="grid gap-4 sm:grid-cols-3 sm:items-end"><div className="space-y-2"><Label htmlFor="threshold-days">Days without sign-in</Label><Input id="threshold-days" name="days" type="number" min="1" defaultValue={thresholds.days_without_signin} /></div><div className="space-y-2"><Label htmlFor="threshold-checkins">Missed check-ins</Label><Input id="threshold-checkins" name="checkins" type="number" min="1" defaultValue={thresholds.missed_checkins} /></div><div className="space-y-2"><Label htmlFor="threshold-meetings">Missed meetings</Label><Input id="threshold-meetings" name="meetings" type="number" min="1" defaultValue={thresholds.missed_meetings} /></div><div className="sm:col-span-3"><Button type="submit" variant="outline" disabled={busy}>Save thresholds</Button></div></form></Card>}

      <Card title="Per-member engagement"><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{engagementRows.length === 0 ? <EmptyState message="No active members in this scope" hint="Choose another chapter or add a member." /> : engagementRows.map((row) => <article key={row.user_id} className="rounded-lg border border-border p-4"><h3 className="text-lg">{profileName(profiles, row.user_id)}</h3><dl className="mt-3 space-y-2 text-sm"><div className="flex justify-between"><dt className="text-muted-foreground">Meetings attended</dt><dd className="font-semibold text-primary">{row.meetings_attended}</dd></div><div className="flex justify-between"><dt className="text-muted-foreground">Check-ins, last 8 weeks</dt><dd className="font-semibold text-primary">{row.checkins_completed}</dd></div><div className="flex justify-between"><dt className="text-muted-foreground">Open action steps</dt><dd className="font-semibold text-primary">{row.open_action_steps}</dd></div><div className="flex justify-between"><dt className="text-muted-foreground">Hot seats taken</dt><dd className="font-semibold text-primary">{row.hot_seats_taken}</dd></div></dl><p className="mt-3 text-sm text-muted-foreground">Last sign-in: {formatDate(row.last_sign_in_at, true)}</p></article>)}</div></Card>

      <Card title="Follow-up notes"><p className="mb-4 text-sm text-muted-foreground">Visible only to Chapter Leaders and EPN Administrators.</p><form onSubmit={addFollowup} className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label htmlFor="followup-chapter">Chapter</Label><select id="followup-chapter" name="chapter" className={selectClass} defaultValue={search.chapter ?? ""} required><option value="" disabled>Choose chapter</option>{chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}</select></div><div className="space-y-2"><Label htmlFor="followup-member">Member</Label><select id="followup-member" name="member" className={selectClass} required><option value="" disabled>Choose member</option>{data.memberships.map((membership) => <option key={membership.id} value={membership.user_id}>{profileName(profiles, membership.user_id)}</option>)}</select></div><div className="space-y-2"><Label htmlFor="followup-date">Date</Label><Input id="followup-date" name="date" type="date" defaultValue={isoDate(new Date())} required /></div><div className="space-y-2"><Label htmlFor="followup-outcome">Outcome</Label><Input id="followup-outcome" name="outcome" placeholder="Reached member, left a message, resolved" /></div><div className="space-y-2 md:col-span-2"><Label htmlFor="followup-note">Note</Label><Textarea id="followup-note" name="note" required /></div><div className="md:col-span-2"><Button type="submit" disabled={busy}>Save follow-up note</Button></div></form><div className="mt-5 space-y-3">{data.followups.map((note) => <div key={note.id} className="rounded-lg border border-border p-4 text-sm"><p className="font-semibold">{profileName(profiles, note.member_id)} · {formatDate(note.note_date)}</p>{note.outcome && <p className="mt-1 text-primary">{note.outcome}</p>}<p className="mt-2 whitespace-pre-wrap text-muted-foreground">{note.note}</p></div>)}</div></Card>
    </AdminScreen>
  );
}
