import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isLeaderOrAdmin, meQuery } from "@/lib/session";
import { adminChaptersQuery, adminProfilesQuery, formatDate, formatLabel, NO_EMAIL_MESSAGE, throwIfError } from "@/lib/admin";
import { validateAdminSearch } from "@/lib/admin-search";
import { AdminChapterFilter, AdminError, AdminLoading, AdminScreen, selectClass, StatusBadge } from "@/components/epn/Admin";
import { Card, EmptyState } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const applicationsQuery = (chapter?: string, status?: string) => queryOptions({
  queryKey: ["admin", "applications", chapter ?? "", status ?? ""],
  queryFn: async () => {
    let query = supabase.from("applications").select("*, chapters(name), industries(name)").order("created_at", { ascending: false });
    if (chapter) query = query.eq("chapter_id", chapter);
    if (status) query = query.eq("status", status as "under_review" | "more_info" | "waitlisted" | "approved" | "declined");
    const { data: applications, error } = await query;
    throwIfError(error);
    const ids = (applications ?? []).map((application) => application.id);
    const chapterIds = [...new Set((applications ?? []).map((application) => application.chapter_id).filter(Boolean))] as string[];
    const [seats, decisions, notes, templates] = await Promise.all([
      chapterIds.length ? supabase.from("industry_seats").select("*").in("chapter_id", chapterIds) : Promise.resolve({ data: [], error: null }),
      ids.length ? supabase.from("application_decisions").select("*").in("application_id", ids).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      ids.length ? supabase.from("application_notes").select("*").in("application_id", ids).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
      supabase.from("email_templates").select("*").order("key"),
    ]);
    throwIfError(seats.error); throwIfError(decisions.error); throwIfError(notes.error); throwIfError(templates.error);
    return { applications: applications ?? [], seats: seats.data ?? [], decisions: decisions.data ?? [], notes: notes.data ?? [], templates: templates.data ?? [] };
  },
});

export const Route = createFileRoute("/_authenticated/_member/admin_/applications")({
  validateSearch: validateAdminSearch,
  loaderDeps: ({ search }) => ({ chapter: search.chapter, status: search.status }),
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (!me || !isLeaderOrAdmin(me.roles)) throw new Error("Chapter Leader or EPN Administrator access required.");
  },
  loader: async ({ context, deps }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(adminChaptersQuery),
      context.queryClient.ensureQueryData(adminProfilesQuery),
      context.queryClient.ensureQueryData(applicationsQuery(deps.chapter, deps.status)),
    ]);
  },
  pendingComponent: AdminLoading,
  errorComponent: AdminError,
  head: () => ({ meta: [
    { title: "Applications | EPN Admin" },
    { name: "description", content: "Review EPN Inner Circle applications, industry seats, notes, and decision history." },
    { property: "og:title", content: "Applications | EPN Admin" },
    { property: "og:description", content: "Review EPN Inner Circle applications, industry seats, notes, and decision history." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: ApplicationsAdmin,
});

function ApplicationsAdmin() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const qc = useQueryClient();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: chapters } = useSuspenseQuery(adminChaptersQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const { data } = useSuspenseQuery(applicationsQuery(search.chapter, search.status));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const isAdmin = me?.roles.includes("epn_admin") ?? false;

  async function decide(applicationId: string, decision: "approved" | "waitlisted" | "declined" | "more_info") {
    setBusy(`${applicationId}:${decision}`);
    const note = notes[applicationId]?.trim();
    const { error } = await supabase.rpc("review_application", { _application: applicationId, _decision: decision, ...(note ? { _note: note } : {}) });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    setNotes((current) => ({ ...current, [applicationId]: "" }));
    toast.success(decision === "approved" ? `Application approved. ${NO_EMAIL_MESSAGE}` : NO_EMAIL_MESSAGE);
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function addNote(event: FormEvent<HTMLFormElement>, applicationId: string) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const body = String(new FormData(formElement).get("body") ?? "").trim();
    if (!body) return;
    setBusy(`note:${applicationId}`);
    const { error } = await supabase.rpc("add_application_note", { _application: applicationId, _body: body });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    formElement.reset();
    toast.success("Internal note added.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function saveTemplate(event: FormEvent<HTMLFormElement>, key: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const { error } = await supabase.rpc("save_email_template", { _key: key, _subject: String(form.get("subject") ?? ""), _body: String(form.get("body") ?? "") });
    if (error) { toast.error(error.message); return; }
    toast.success("Email template saved. No email was sent.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  return (
    <AdminScreen title="Applications" description="Review answers, check the requested industry seat, record internal notes, and keep a complete decision history.">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-end">
        <AdminChapterFilter chapters={chapters} value={search.chapter} onChange={(chapter) => void navigate({ replace: true, search: (previous) => ({ ...previous, chapter: chapter || undefined, event: undefined }) })} />
        <div className="w-full sm:max-w-xs"><Label htmlFor="status-filter">Status</Label><select id="status-filter" className={`${selectClass} mt-2`} value={search.status ?? ""} onChange={(event) => void navigate({ replace: true, search: (previous) => ({ ...previous, status: event.target.value || undefined }) })}><option value="">All statuses</option>{["under_review", "more_info", "waitlisted", "approved", "declined"].map((status) => <option key={status} value={status}>{formatLabel(status)}</option>)}</select></div>
      </div>
      <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">Decisions take effect immediately. No email is sent because email is not configured. Templates below are ready for a future provider.</p>

      {data.applications.length === 0 ? (
        <EmptyState message="No applications match these filters" hint="Change the filters, or open the Apply form to check the applicant experience." action={<Button variant="outline" asChild><Link to="/apply">Open Apply form</Link></Button>} />
      ) : (
        <div className="space-y-5">
          {data.applications.map((application) => {
            const seat = data.seats.find((item) => item.chapter_id === application.chapter_id && item.industry_id === application.industry_id);
            const decisions = data.decisions.filter((item) => item.application_id === application.id);
            const internalNotes = data.notes.filter((item) => item.application_id === application.id);
            const isFinal = application.status === "approved" || application.status === "declined";
            return (
              <Card key={application.id} title={application.full_name} action={<StatusBadge value={application.status} />}>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2 text-sm">
                    <p><span className="text-muted-foreground">Business:</span> {application.business_name}</p>
                    <p><span className="text-muted-foreground">Contact:</span> <span className="break-all">{application.email}</span>{application.phone ? ` · ${application.phone}` : ""}</p>
                    <p><span className="text-muted-foreground">Chapter:</span> {application.chapters?.name ?? "Not selected"}</p>
                    <p><span className="text-muted-foreground">Industry:</span> {application.industries?.name ?? application.industry_other ?? "Not selected"}</p>
                    <p><span className="text-muted-foreground">Requested seat:</span> <StatusBadge value={seat?.status ?? "open"} />{seat?.reserved_until ? ` until ${formatDate(seat.reserved_until)}` : ""}</p>
                    <p><span className="text-muted-foreground">City / experience:</span> {application.city ?? "Not given"} · {application.years_in_business ?? 0} years</p>
                    {application.website && <p className="break-all"><span className="text-muted-foreground">Website:</span> {application.website}</p>}
                    <p><span className="text-muted-foreground">Referred by:</span> {application.referred_by ?? "Not given"}</p>
                    <p><span className="text-muted-foreground">Applied:</span> {formatDate(application.created_at, true)}</p>
                  </div>
                  <div className="space-y-4 text-sm">
                    <div><p className="font-semibold">What they want</p><p className="mt-1 whitespace-pre-wrap text-muted-foreground">{application.wants || "Not answered"}</p></div>
                    <div><p className="font-semibold">What they contribute</p><p className="mt-1 whitespace-pre-wrap text-muted-foreground">{application.contributes || "Not answered"}</p></div>
                    <p className="text-muted-foreground">Ownership, active-owner, non-MLM, confidentiality, and standards confirmations: {application.owns_business && application.confirm_active_owner && application.confirm_not_mlm && application.confirm_confidential && application.confirm_standards ? "Confirmed" : "Incomplete"}</p>
                  </div>
                </div>
                <div className="mt-5 space-y-2"><Label htmlFor={`decision-note-${application.id}`}>Decision note or information requested</Label><Textarea id={`decision-note-${application.id}`} value={notes[application.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [application.id]: event.target.value }))} placeholder="Required for Request more information; optional for other decisions" /></div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button disabled={busy !== null || isFinal} onClick={() => decide(application.id, "approved")}>{busy === `${application.id}:approved` ? "Approving" : "Approve"}</Button>
                  <Button variant="outline" disabled={busy !== null || isFinal} onClick={() => decide(application.id, "waitlisted")}>Waitlist</Button>
                  <Button variant="outline" disabled={busy !== null || isFinal || !notes[application.id]?.trim()} onClick={() => decide(application.id, "more_info")}>Request more information</Button>
                  <Button variant="destructive" disabled={busy !== null || isFinal} onClick={() => decide(application.id, "declined")}>Decline</Button>
                </div>

                <div className="mt-6 grid gap-4 border-t border-border pt-5 lg:grid-cols-2">
                  <details className="rounded-lg border border-border p-4"><summary className="tap cursor-pointer font-semibold">Decision history ({decisions.length})</summary><div className="mt-3 space-y-3">{decisions.length === 0 ? <p className="text-sm text-muted-foreground">No decisions recorded yet.</p> : decisions.map((decision) => <div key={decision.id} className="text-sm"><p><StatusBadge value={decision.decision} /> <span className="ml-2 text-muted-foreground">{formatDate(decision.created_at, true)}</span></p><p className="mt-1">By {profiles.find((profile) => profile.id === decision.decided_by)?.full_name ?? "Reviewer"}</p>{decision.note && <p className="mt-1 text-muted-foreground">{decision.note}</p>}</div>)}</div></details>
                  <div className="rounded-lg border border-border p-4"><p className="font-semibold">Internal notes ({internalNotes.length})</p><div className="mt-3 max-h-48 space-y-3 overflow-y-auto">{internalNotes.map((note) => <div key={note.id} className="text-sm"><p>{note.body}</p><p className="mt-1 text-xs text-muted-foreground">{profiles.find((profile) => profile.id === note.author_id)?.full_name ?? "Reviewer"} · {formatDate(note.created_at, true)}</p></div>)}</div><form onSubmit={(event) => addNote(event, application.id)} className="mt-3 space-y-2"><Label htmlFor={`internal-note-${application.id}`}>Add internal note</Label><Input id={`internal-note-${application.id}`} name="body" required /><Button type="submit" size="sm" variant="quiet" disabled={busy === `note:${application.id}`}>Add note</Button></form></div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {isAdmin && <Card title="Decision email templates"><p className="mb-5 text-sm text-muted-foreground">These templates are editable now. No provider is connected and no email is sent.</p><div className="space-y-4">{data.templates.length === 0 ? <EmptyState message="No email templates" hint="Add the four application templates before connecting a provider." /> : data.templates.map((template) => <details key={template.key} className="rounded-lg border border-border p-4"><summary className="tap cursor-pointer font-semibold">{formatLabel(template.key.replace("application_", ""))}</summary><form onSubmit={(event) => saveTemplate(event, template.key)} className="mt-4 space-y-3"><div className="space-y-2"><Label htmlFor={`${template.key}-subject`}>Subject</Label><Input id={`${template.key}-subject`} name="subject" defaultValue={template.subject} required /></div><div className="space-y-2"><Label htmlFor={`${template.key}-body`}>Body</Label><Textarea id={`${template.key}-body`} name="body" defaultValue={template.body} rows={4} required /><p className="text-xs text-muted-foreground">Available tokens: {"{{full_name}}, {{chapter_name}}, {{industry_name}}, {{info_request}}"}</p></div><Button type="submit" variant="outline" size="sm">Save template</Button></form></details>)}</div></Card>}
    </AdminScreen>
  );
}
