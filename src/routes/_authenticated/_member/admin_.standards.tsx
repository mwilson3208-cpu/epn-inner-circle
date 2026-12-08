import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isLeaderOrAdmin, meQuery } from "@/lib/session";
import { adminProfilesQuery, downloadJson, formatDate, formatLabel, NO_EMAIL_MESSAGE, profileName, throwIfError } from "@/lib/admin";
import { deleteFormerMemberAccount } from "@/lib/admin.functions";
import { AdminError, AdminLoading, AdminScreen, selectClass, StatusBadge } from "@/components/epn/Admin";
import { Card, EmptyState } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

const standardsQuery = queryOptions({
  queryKey: ["admin", "standards-reports"],
  queryFn: async () => {
    const [documents, acceptances, reports, memberships] = await Promise.all([
      supabase.from("standards_documents").select("*").order("kind").order("version", { ascending: false }),
      supabase.from("standards_acceptances").select("*").order("accepted_at", { ascending: false }),
      supabase.from("reports").select("*").order("created_at", { ascending: false }),
      supabase.from("chapter_memberships").select("*").order("started_at", { ascending: false }),
    ]);
    throwIfError(documents.error); throwIfError(acceptances.error); throwIfError(reports.error); throwIfError(memberships.error);
    const messageIds = (reports.data ?? []).filter((report) => report.target_type === "message" && report.target_id).map((report) => report.target_id!);
    const { data: messages, error: messageError } = messageIds.length ? await supabase.from("messages").select("id,body,author_id,deleted_at").in("id", messageIds) : { data: [], error: null };
    throwIfError(messageError);
    return { documents: documents.data ?? [], acceptances: acceptances.data ?? [], reports: reports.data ?? [], memberships: memberships.data ?? [], messages: messages ?? [] };
  },
});

export const Route = createFileRoute("/_authenticated/_member/admin_/standards")({
  beforeLoad: async ({ context }) => { const me = await context.queryClient.ensureQueryData(meQuery); if (!me || !isLeaderOrAdmin(me.roles)) throw new Error("Chapter Leader or EPN Administrator access required."); },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(adminProfilesQuery), context.queryClient.ensureQueryData(standardsQuery)]); },
  pendingComponent: AdminLoading, errorComponent: AdminError,
  head: () => ({ meta: [
    { title: "Standards and reports | EPN Admin" }, { name: "description", content: "Publish community documents, review acceptances and reports, and handle former-member data requests." },
    { property: "og:title", content: "Standards and reports | EPN Admin" }, { property: "og:description", content: "Publish community documents, review acceptances and reports, and handle former-member data requests." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: StandardsAdmin,
});

function StandardsAdmin() {
  const qc = useQueryClient();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const { data } = useSuspenseQuery(standardsQuery);
  const [busy, setBusy] = useState(false);
  const isAdmin = me?.roles.includes("epn_admin") ?? false;
  const formerMembers = profiles.filter((profile) => profile.is_former_member);
  const activeMembers = data.memberships.filter((membership) => membership.status !== "ended");

  async function publish(event: FormEvent<HTMLFormElement>, kind: "confidentiality" | "community") {
    event.preventDefault();
    const body = String(new FormData(event.currentTarget).get("body") ?? "");
    setBusy(true);
    const { error } = await supabase.rpc("publish_standard", { _kind: kind, _body: body });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("New version published. Members must accept it again.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function updateReport(event: FormEvent<HTMLFormElement>, reportId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const member = String(form.get("member") ?? "");
    const { error } = await supabase.rpc("admin_update_report", { _report: reportId, _status: String(form.get("status")) as "new" | "reviewing" | "resolved", _action: String(form.get("action") ?? "none"), ...(member ? { _member: member } : {}) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Report updated. ${NO_EMAIL_MESSAGE}`);
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function exportMember(userId: string) {
    setBusy(true);
    const { data: exportData, error } = await supabase.rpc("export_former_member_data", { _user: userId });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    downloadJson(`epn-personal-data-${userId}.json`, exportData);
    toast.success("Personal data export downloaded.");
  }

  async function deleteMember(userId: string) {
    setBusy(true);
    try {
      await deleteFormerMemberAccount({ data: { userId } });
      toast.success("Former member's personal data and sign-in account deleted.");
      await qc.invalidateQueries({ queryKey: ["admin"] });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Personal data could not be deleted."); } finally { setBusy(false); }
  }

  return (
    <AdminScreen title="Standards and reports" description="Publish versioned agreements, review acceptance records, resolve concerns, and respond to former-member privacy requests.">
      {(["confidentiality", "community"] as const).map((kind) => {
        const versions = data.documents.filter((document) => document.kind === kind);
        const current = versions[0];
        return <Card key={kind} title={kind === "confidentiality" ? "Confidentiality Agreement" : "Community Standards"} action={current ? <StatusBadge value={`Version ${current.version}`} /> : undefined}>
          {current ? <><p className="text-sm text-muted-foreground">Published {formatDate(current.published_at, true)}</p><p className="mt-4 whitespace-pre-wrap rounded-lg border border-border p-4 text-sm">{current.body}</p></> : <EmptyState message="No document published" hint={isAdmin ? "Publish version one below." : "An EPN Administrator must publish this document."} />}
          {isAdmin && <details className="mt-4 rounded-lg border border-border p-4"><summary className="tap cursor-pointer font-semibold text-primary">Publish a new version</summary><form onSubmit={(event) => publish(event, kind)} className="mt-4 space-y-3"><Label htmlFor={`${kind}-body`}>Document text</Label><Textarea id={`${kind}-body`} name="body" rows={8} defaultValue={current?.body ?? ""} required /><Button type="submit" disabled={busy}>Publish new version</Button></form></details>}
        </Card>;
      })}

      <Card title="Acceptance records">{data.acceptances.length === 0 ? <EmptyState message="No acceptances recorded" hint="Members accept the current documents during onboarding and after a new version is published." /> : <div className="space-y-3">{data.acceptances.map((acceptance) => { const document = data.documents.find((item) => item.id === acceptance.document_id); return <div key={acceptance.id} className="rounded-lg border border-border p-4 text-sm"><p className="font-semibold">{profileName(profiles, acceptance.user_id)}</p><p className="mt-1 text-muted-foreground">{document ? `${formatLabel(document.kind)} · Version ${document.version}` : "Document version"} · {formatDate(acceptance.accepted_at, true)}</p></div>; })}</div>}</Card>

      <Card title="Reports of concern"><p className="mb-4 text-sm text-muted-foreground">Reports and reported content are visible only to EPN Administrators. Warning creates an in-app notification; no email is sent.</p>{!isAdmin ? <EmptyState message="Reports are administrator-only" hint="Contact an EPN Administrator if a concern needs review." /> : data.reports.length === 0 ? <EmptyState message="No reports of concern" hint="New member reports will appear here for review." /> : <div className="space-y-4">{data.reports.map((report) => {
        const message = data.messages.find((item) => item.id === report.target_id);
        return <article key={report.id} className="rounded-lg border border-border p-4"><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><h3 className="text-lg">{formatLabel(report.target_type)} report</h3><StatusBadge value={report.status} /></div><p className="mt-3 whitespace-pre-wrap text-sm">{report.reason}</p><p className="mt-2 text-xs text-muted-foreground">Reported by {profileName(profiles, report.reporter_id)} · {formatDate(report.created_at, true)}</p>{message && <blockquote className="mt-3 border-l-2 border-primary pl-3 text-sm text-muted-foreground">{message.body}{message.deleted_at ? " (removed)" : ""}</blockquote>}{report.action_taken && <p className="mt-2 text-sm text-primary">Action: {formatLabel(report.action_taken)}</p>}
          <form onSubmit={(event) => updateReport(event, report.id)} className="mt-4 grid gap-3 md:grid-cols-2"><div className="space-y-2"><Label htmlFor={`report-status-${report.id}`}>Status</Label><select id={`report-status-${report.id}`} name="status" className={selectClass} defaultValue={report.status}><option value="new">New</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option></select></div><div className="space-y-2"><Label htmlFor={`report-action-${report.id}`}>Action</Label><select id={`report-action-${report.id}`} name="action" className={selectClass} defaultValue={report.action_taken ?? "none"}><option value="none">No member action</option><option value="warn">Warn a member</option>{report.target_type === "message" && <option value="remove_content">Remove content</option>}<option value="suspend">Suspend a member</option><option value="remove">Remove a member</option></select></div><div className="space-y-2 md:col-span-2"><Label htmlFor={`report-member-${report.id}`}>Member for warning, suspension, or removal</Label><select id={`report-member-${report.id}`} name="member" className={selectClass}><option value="">Not applicable</option>{activeMembers.map((membership) => <option key={membership.id} value={membership.user_id}>{profileName(profiles, membership.user_id)}</option>)}</select></div><div className="md:col-span-2"><Button type="submit" variant="outline" disabled={busy}>Save report review</Button></div></form>
        </article>;
      })}</div>}</Card>

      <Card title="Former-member personal data"><p className="mb-4 text-sm text-muted-foreground">Export a JSON copy or permanently delete personal data and the sign-in account after membership has ended.</p>{!isAdmin ? <EmptyState message="Privacy requests are administrator-only" hint="An EPN Administrator handles export and deletion requests." /> : formerMembers.length === 0 ? <EmptyState message="No former members" hint="After a membership ends, the former member will appear here for export or deletion requests." /> : <div className="space-y-3">{formerMembers.map((profile) => <div key={profile.id} className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{profile.full_name}</p><p className="break-all text-sm text-muted-foreground">{profile.email}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={busy} onClick={() => exportMember(profile.id)}>Export data</Button><AlertDialog><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={busy}>Delete data</Button></AlertDialogTrigger><AlertDialogContent className="border-border bg-popover"><AlertDialogHeader><AlertDialogTitle>Permanently delete personal data?</AlertDialogTitle><AlertDialogDescription>This deletes the former member's personal records and sign-in account. Past chat messages remain only as removed-content placeholders. This cannot be undone.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleteMember(profile.id)}>Delete personal data</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></div>)}</div>}</Card>
    </AdminScreen>
  );
}
