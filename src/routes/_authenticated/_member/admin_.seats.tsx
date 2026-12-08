import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isLeaderOrAdmin, meQuery } from "@/lib/session";
import { adminChaptersQuery, adminIndustriesQuery, adminProfilesQuery, formatDate, NO_EMAIL_MESSAGE, profileName, throwIfError } from "@/lib/admin";
import { validateAdminSearch } from "@/lib/admin-search";
import { AdminChapterFilter, AdminError, AdminLoading, AdminScreen, selectClass, StatusBadge } from "@/components/epn/Admin";
import { Card, EmptyState } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const seatsQuery = (chapter?: string) => queryOptions({
  queryKey: ["admin", "seats", chapter ?? ""],
  queryFn: async () => {
    let query = supabase.from("industry_seats").select("*").order("chapter_id");
    if (chapter) query = query.eq("chapter_id", chapter);
    const [seats, applications, waitlist] = await Promise.all([
      query,
      supabase.from("applications").select("id,full_name,chapter_id,industry_id,status").order("created_at", { ascending: false }),
      supabase.from("seat_waitlist").select("*, applications(full_name,email)").order("position"),
    ]);
    throwIfError(seats.error); throwIfError(applications.error); throwIfError(waitlist.error);
    return { seats: seats.data ?? [], applications: applications.data ?? [], waitlist: waitlist.data ?? [] };
  },
});

export const Route = createFileRoute("/_authenticated/_member/admin_/seats")({
  validateSearch: validateAdminSearch,
  loaderDeps: ({ search }) => ({ chapter: search.chapter }),
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (!me || !isLeaderOrAdmin(me.roles)) throw new Error("Chapter Leader or EPN Administrator access required.");
  },
  loader: async ({ context, deps }) => {
    await Promise.all([context.queryClient.ensureQueryData(adminChaptersQuery), context.queryClient.ensureQueryData(adminIndustriesQuery), context.queryClient.ensureQueryData(adminProfilesQuery), context.queryClient.ensureQueryData(seatsQuery(deps.chapter))]);
  },
  pendingComponent: AdminLoading, errorComponent: AdminError,
  head: () => ({ meta: [
    { title: "Industry seats | EPN Admin" }, { name: "description", content: "Manage industries, chapter seat holds, waiting lists, and seat occupancy." },
    { property: "og:title", content: "Industry seats | EPN Admin" }, { property: "og:description", content: "Manage industries, chapter seat holds, waiting lists, and seat occupancy." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: SeatsAdmin,
});

function SeatsAdmin() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const qc = useQueryClient();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: chapters } = useSuspenseQuery(adminChaptersQuery);
  const { data: industries } = useSuspenseQuery(adminIndustriesQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const { data } = useSuspenseQuery(seatsQuery(search.chapter));
  const [busy, setBusy] = useState(false);
  const isAdmin = me?.roles.includes("epn_admin") ?? false;

  async function refresh(message: string) {
    toast.success(message);
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function saveIndustry(event: FormEvent<HTMLFormElement>, id: string | null) {
    event.preventDefault();
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const merged = String(form.get("merged_into") ?? "");
    const { error } = await supabase.rpc("save_industry", { _id: id as string, _name: String(form.get("name") ?? ""), ...(merged ? { _merged_into: merged } : {}) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await refresh(merged ? "Industries merged." : id ? "Industry renamed." : "Industry added to every chapter.");
  }

  async function release(seatId: string) {
    setBusy(true);
    const { error } = await supabase.rpc("set_industry_seat", { _seat: seatId, _status: "open" });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await refresh(`Seat released and waiting list flagged. ${NO_EMAIL_MESSAGE}`);
  }

  async function reserve(event: FormEvent<HTMLFormElement>, seatId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const until = String(form.get("until") ?? "");
    setBusy(true);
    if (!until) { toast.error("Choose a future hold date."); return; }
    const { error } = await supabase.rpc("set_industry_seat", { _seat: seatId, _status: "reserved", _application: String(form.get("application") ?? ""), _until: new Date(until).toISOString() });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await refresh(`Seat reserved. ${NO_EMAIL_MESSAGE}`);
  }

  const activeIndustries = industries.filter((industry) => industry.is_active);
  const seats = data.seats.filter((seat) => activeIndustries.some((industry) => industry.id === seat.industry_id));

  return (
    <AdminScreen title="Industry seats" description="One occupied seat per industry per chapter. Holds block other approvals until they are released or expire.">
      {isAdmin && <Card title="Industry list"><form onSubmit={(event) => saveIndustry(event, null)} className="flex flex-col gap-3 sm:flex-row sm:items-end"><div className="flex-1 space-y-2"><Label htmlFor="new-industry">Add an industry</Label><Input id="new-industry" name="name" required /></div><Button type="submit" disabled={busy}>Add industry</Button></form><div className="mt-5 space-y-2">{activeIndustries.map((industry) => <details key={industry.id} className="rounded-lg border border-border px-4 py-2"><summary className="tap cursor-pointer">{industry.name}</summary><form onSubmit={(event) => saveIndustry(event, industry.id)} className="grid gap-3 py-3 md:grid-cols-[1fr_1fr_auto] md:items-end"><div className="space-y-2"><Label htmlFor={`industry-name-${industry.id}`}>Name</Label><Input id={`industry-name-${industry.id}`} name="name" defaultValue={industry.name} required /></div><div className="space-y-2"><Label htmlFor={`industry-merge-${industry.id}`}>Merge into</Label><select id={`industry-merge-${industry.id}`} name="merged_into" className={selectClass}><option value="">Do not merge</option>{activeIndustries.filter((item) => item.id !== industry.id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><Button type="submit" variant="outline" disabled={busy}>Save industry</Button></form></details>)}</div></Card>}

      <AdminChapterFilter chapters={chapters} value={search.chapter} onChange={(chapter) => void navigate({ replace: true, search: (previous) => ({ ...previous, chapter: chapter || undefined, event: undefined }) })} />
      {seats.length === 0 ? <EmptyState message="No industry seats found" hint={isAdmin ? "Add an industry above to create its seat in every chapter." : "Choose a chapter you manage."} /> : (
        <div className="space-y-4">
          {seats.map((seat) => {
            const industry = industries.find((item) => item.id === seat.industry_id);
            const chapter = chapters.find((item) => item.id === seat.chapter_id);
            const reservedApplication = data.applications.find((item) => item.id === seat.reserved_for_application);
            const waiting = data.waitlist.filter((item) => item.chapter_id === seat.chapter_id && item.industry_id === seat.industry_id).sort((a, b) => a.position - b.position);
            const eligibleApplications = data.applications.filter((item) => item.chapter_id === seat.chapter_id && item.industry_id === seat.industry_id && ["under_review", "more_info", "waitlisted"].includes(item.status));
            return (
              <Card key={seat.id} title={industry?.name ?? "Unknown industry"} action={<StatusBadge value={seat.status} />}>
                <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-start">
                  <div className="text-sm">
                    <p className="text-muted-foreground">{chapter?.name}</p>
                    {seat.status === "occupied" && <p className="mt-2">Occupied by <span className="font-semibold">{profileName(profiles, seat.member_id)}</span> since {formatDate(seat.occupied_since)}</p>}
                    {seat.status === "reserved" && <p className="mt-2">Reserved for <span className="font-semibold">{reservedApplication?.full_name ?? "Applicant"}</span> until {formatDate(seat.reserved_until, true)}</p>}
                    {seat.status === "open" && <p className="mt-2 text-muted-foreground">Ready for an approval or a temporary hold.</p>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {seat.status !== "open" && <Button variant="outline" size="sm" disabled={busy} onClick={() => release(seat.id)}>Release seat</Button>}
                    {seat.status === "open" && <details className="w-full rounded-lg border border-border p-3 md:w-auto"><summary className="tap cursor-pointer text-primary">Reserve seat</summary><form onSubmit={(event) => reserve(event, seat.id)} className="mt-3 min-w-0 space-y-3 md:w-80"><div className="space-y-2"><Label htmlFor={`reserve-application-${seat.id}`}>Applicant</Label><select id={`reserve-application-${seat.id}`} name="application" className={selectClass} required><option value="">Choose applicant</option>{eligibleApplications.map((application) => <option key={application.id} value={application.id}>{application.full_name}</option>)}</select></div><div className="space-y-2"><Label htmlFor={`reserve-until-${seat.id}`}>Held until</Label><Input id={`reserve-until-${seat.id}`} name="until" type="datetime-local" required /></div><Button type="submit" size="sm" disabled={busy || eligibleApplications.length === 0}>Reserve seat</Button>{eligibleApplications.length === 0 && <p className="text-xs text-muted-foreground">No pending applicant requested this seat.</p>}</form></details>}
                  </div>
                </div>
                <div className="mt-4 rounded-lg border border-border p-4"><p className="font-semibold">Waiting list {waiting.some((item) => item.flagged) && <span className="ml-2 text-attention">Seat opening flagged</span>}</p>{waiting.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No applicants waiting. Waitlist an application from the Applications screen.</p> : <ol className="mt-3 space-y-2">{waiting.map((item) => <li key={item.id} className="flex gap-3 text-sm"><span className="font-semibold text-primary">{item.position}.</span><span>{item.applications?.full_name ?? "Applicant"} <span className="text-muted-foreground">{item.applications?.email}</span></span></li>)}</ol>}</div>
              </Card>
            );
          })}
        </div>
      )}
    </AdminScreen>
  );
}
