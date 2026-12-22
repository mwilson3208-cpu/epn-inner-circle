import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { rpc } from "@/lib/actions.functions";
import { getMembersPage } from "@/lib/data.functions";
import { isLeaderOrAdmin, meQuery } from "@/lib/session";
import { adminChaptersQuery, adminIndustriesQuery, adminProfilesQuery, formatDate, NO_EMAIL_MESSAGE, throwIfError } from "@/lib/admin";
import { createMemberAccount } from "@/lib/admin.functions";
import { ADMIN_SEAT, ADMIN_SEAT_LABEL, NEW_INDUSTRY_OPTION, openChapterIndustries } from "@/lib/member-industries";
import { validateAdminSearch } from "@/lib/admin-search";
import { AdminChapterFilter, AdminError, AdminLoading, AdminScreen, AdminSearchBox, selectClass, StatusBadge } from "@/components/epn/Admin";
import { Card, EmptyState } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MemberCsvImport } from "@/components/epn/MemberCsvImport";
import { EditMemberButton, EditMemberPanel } from "@/components/epn/EditMember";

const membershipsQuery = (chapter?: string) => queryOptions({
  queryKey: ["admin", "memberships", chapter ?? ""],
  queryFn: () => getMembersPage({ data: chapter ? { chapter } : {} }),
});

export const Route = createFileRoute("/_authenticated/_member/admin_/members")({
  validateSearch: validateAdminSearch,
  loaderDeps: ({ search }) => ({ chapter: search.chapter }),
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (!me || !isLeaderOrAdmin(me.roles)) throw new Error("Chapter Leader or EPN Administrator access required.");
  },
  loader: async ({ context, deps }) => { await Promise.all([context.queryClient.ensureQueryData(adminChaptersQuery), context.queryClient.ensureQueryData(adminProfilesQuery), context.queryClient.ensureQueryData(adminIndustriesQuery), context.queryClient.ensureQueryData(membershipsQuery(deps.chapter))]); },
  pendingComponent: AdminLoading, errorComponent: AdminError,
  head: () => ({ meta: [
    { title: "Members | EPN Admin" }, { name: "description", content: "Add, move, pause, and remove EPN Inner Circle members and their industry seats." },
    { property: "og:title", content: "Members | EPN Admin" }, { property: "og:description", content: "Add, move, pause, and remove EPN Inner Circle members and their industry seats." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: MembersAdmin,
});

function MembersAdmin() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const qc = useQueryClient();
  const { data: chapters } = useSuspenseQuery(adminChaptersQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const { data: industries } = useSuspenseQuery(adminIndustriesQuery);
  const { data } = useSuspenseQuery(membershipsQuery(search.chapter));
  const { data: me } = useSuspenseQuery(meQuery);
  const canAddIndustries = me?.roles.includes("epn_admin") ?? false;
  const [addChapter, setAddChapter] = useState("");
  const [addIndustry, setAddIndustry] = useState("");
  const [addProxy, setAddProxy] = useState(false);
  const [addProxyFor, setAddProxyFor] = useState("");
  const [moveChapters, setMoveChapters] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setBusy("add");
    const form = new FormData(formElement);
    try {
      const base = { fullName: String(form.get("full_name") ?? ""), email: String(form.get("email") ?? ""), chapterId: String(form.get("chapter_id") ?? "") };
      const created = await createMemberAccount({ data: addProxy
        ? { ...base, industryId: "", proxyFor: addProxyFor }
        : { ...base, industryId: addIndustry === NEW_INDUSTRY_OPTION ? "" : addIndustry, ...(addIndustry === NEW_INDUSTRY_OPTION ? { newIndustryName: String(form.get("new_industry_name") ?? "") } : {}) } });
      formElement.reset();
      setAddChapter("");
      setAddIndustry("");
      setAddProxy(false);
      setAddProxyFor("");
      toast.success(created.existing ? "Added to the chapter using their existing account." : created.emailSent ? "Member added. We emailed them a link to set their password." : `Member added. ${NO_EMAIL_MESSAGE} The member can use password reset to set a password.`);
      await qc.invalidateQueries({ queryKey: ["admin"] });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Member could not be added."); } finally { setBusy(null); }
  }

  async function setStatus(membershipId: string, status: "active" | "paused") {
    setBusy(membershipId);
    const { error } = await rpc("admin_set_membership", { _membership: membershipId, _status: status });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success(status === "paused" ? "Membership paused." : "Membership resumed.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function moveMember(event: FormEvent<HTMLFormElement>, membershipId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(membershipId);
    const { error } = await rpc("admin_move_member", { _membership: membershipId, _to_chapter: String(form.get("to_chapter") ?? ""), _to_industry: String(form.get("to_industry") ?? "") });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success("Member moved. Their former seat was released.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function removeMember(event: FormEvent<HTMLFormElement>, membershipId: string) {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    setBusy(membershipId);
    const { error } = await rpc("admin_remove_member", { _membership: membershipId, _reason: reason });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    toast.success(`Member removed and access ended. ${NO_EMAIL_MESSAGE}`);
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  const query = search.q?.toLowerCase() ?? "";
  const rows = data.memberships.filter((membership) => {
    const profile = profiles.find((item) => item.id === membership.user_id);
    const seat = data.seats.find((item) => item.member_id === membership.user_id && item.chapter_id === membership.chapter_id);
    const industry = industries.find((item) => item.id === (seat?.industry_id ?? profile?.industry_id));
    const haystack = `${profile?.full_name ?? ""} ${profile?.business_name ?? ""} ${profile?.email ?? ""} ${industry?.name ?? ""}`.toLowerCase();
    return !query || haystack.includes(query);
  });
  const openIndustries = openChapterIndustries(addChapter, data.seats, industries);
  const nameOf = (userId: string | null | undefined) => profiles.find((item) => item.id === userId)?.full_name || profiles.find((item) => item.id === userId)?.email || "a former member";
  // People a proxy can stand in for: current, non-proxy members of a chapter.
  const proxyTargets = (chapterId: string, exceptUser?: string) => data.memberships
    .filter((item) => item.chapter_id === chapterId && item.status !== "ended" && !item.proxy_for && item.user_id !== exceptUser)
    .map((item) => ({ id: item.user_id, name: nameOf(item.user_id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const addTargets = proxyTargets(addChapter);

  return (
    <AdminScreen title="Members" description="Search every membership, assign an industry seat, move chapters, pause access, or remove a member with a recorded reason.">
      <Card title="Add a member"><p className="mb-4 text-sm text-muted-foreground">Creates an account, assigns the chapter and seat immediately, and emails the member a link to set their password.</p><form onSubmit={addMember} className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="add-full-name">Full name</Label><Input id="add-full-name" name="full_name" required /></div>
        <div className="space-y-2"><Label htmlFor="add-email">Email</Label><Input id="add-email" name="email" type="email" required /></div>
        <div className="space-y-2"><Label htmlFor="add-chapter">Chapter</Label><select id="add-chapter" name="chapter_id" className={selectClass} value={addChapter} onChange={(event) => { setAddChapter(event.target.value); setAddIndustry(""); }} required><option value="">Choose chapter</option>{chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}</select></div>
        {addProxy ? <div className="space-y-2"><Label htmlFor="add-proxy-for">Proxy to</Label><select id="add-proxy-for" name="proxy_for" className={selectClass} value={addProxyFor} onChange={(event) => setAddProxyFor(event.target.value)} disabled={!addChapter} required><option value="">{!addChapter ? "Choose a chapter first" : addTargets.length === 0 ? "No members in this chapter" : "Choose member"}</option>{addTargets.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select><p className="text-xs text-muted-foreground">A proxy stands in for this member and does not take an industry seat.</p></div> :
        <div className="space-y-2"><Label htmlFor="add-industry">Open industry seat</Label><select id="add-industry" name="industry_id" className={selectClass} value={addIndustry} onChange={(event) => setAddIndustry(event.target.value)} disabled={!addChapter} required><option value="">{!addChapter ? "Choose a chapter first" : openIndustries.length === 0 ? "No open industry seats" : "Choose seat"}</option>{canAddIndustries && addChapter && <option value={ADMIN_SEAT}>Admin (administrators only, does not use up a seat)</option>}{openIndustries.map((industry) => <option key={industry.id} value={industry.id}>{industry.name}</option>)}{canAddIndustries && addChapter && <option value={NEW_INDUSTRY_OPTION}>Add an industry not listed</option>}</select></div>}
        {!addProxy && addIndustry === NEW_INDUSTRY_OPTION && canAddIndustries && <div className="space-y-2"><Label htmlFor="add-new-industry">New industry name</Label><Input id="add-new-industry" name="new_industry_name" required /></div>}
        <div className="flex flex-wrap items-center justify-between gap-4 md:col-span-2"><Button type="submit" disabled={busy === "add" || !addChapter || (addProxy ? !addProxyFor : !addIndustry)}>{busy === "add" ? "Adding member" : addProxy ? "Add proxy" : "Add member"}</Button><label htmlFor="add-proxy" className="flex cursor-pointer items-center gap-2 text-sm font-medium"><input id="add-proxy" type="checkbox" className="h-4 w-4 accent-primary" checked={addProxy} onChange={(event) => { setAddProxy(event.target.checked); setAddProxyFor(""); }} />Proxy</label></div>
      </form></Card>

      <MemberCsvImport chapters={chapters} industries={industries} seats={data.seats} canAddIndustries={canAddIndustries} />

      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 lg:flex-row lg:items-end"><AdminChapterFilter chapters={chapters} value={search.chapter} onChange={(chapter) => void navigate({ replace: true, search: (previous) => ({ ...previous, chapter: chapter || undefined, event: undefined }) })} /><AdminSearchBox value={search.q} onSearch={(q) => void navigate({ replace: true, search: (previous) => ({ ...previous, q: q || undefined }) })} /></div>
      {rows.length === 0 ? <EmptyState message="No members match" hint="Clear the search or chapter filter, or add a member above." /> : <div className="space-y-4">{rows.map((membership) => {
        const profile = profiles.find((item) => item.id === membership.user_id);
        const chapter = chapters.find((item) => item.id === membership.chapter_id);
        const seat = data.seats.find((item) => item.member_id === membership.user_id && item.chapter_id === membership.chapter_id);
        const industry = industries.find((item) => item.id === (seat?.industry_id ?? profile?.industry_id));
        const isLeader = data.leaders.some((leader) => leader.user_id === membership.user_id && leader.chapter_id === membership.chapter_id);
        const isAdminPerson = data.adminIds.includes(membership.user_id);
        const canUseAdminSeat = canAddIndustries && isAdminPerson;
        const moveChapter = moveChapters[membership.id] ?? "";
        const targetIndustries = openChapterIndustries(moveChapter, data.seats, industries);
        return <Card key={membership.id} title={profile?.full_name || "Former member"} action={<StatusBadge value={membership.status} />}>
          <div className="grid gap-3 text-sm md:grid-cols-2 lg:grid-cols-4"><p><span className="text-muted-foreground">Chapter:</span> {chapter?.name}</p>{membership.proxy_for ? <p><span className="text-muted-foreground">Proxy for:</span> {nameOf(membership.proxy_for)}</p> : <p><span className="text-muted-foreground">Industry:</span> {seat ? industry?.name : isAdminPerson ? "Admin" : (industry?.name ?? "Seat released")}</p>}<p><span className="text-muted-foreground">Role:</span> {isLeader ? "Chapter Leader" : membership.proxy_for ? "Proxy" : "Member"}</p><p><span className="text-muted-foreground">Payment:</span> <StatusBadge value={membership.payment_status} /></p></div>
          <p className="mt-3 break-all text-sm text-muted-foreground">{profile?.email} · Joined {formatDate(membership.started_at)}{membership.ended_at ? ` · Ended ${formatDate(membership.ended_at)}` : ""}</p>
          {membership.end_reason && <p className="mt-2 text-sm text-muted-foreground">Reason: {membership.end_reason}</p>}
          {membership.status !== "ended" && <div className="mt-5 flex flex-wrap gap-2"><EditMemberButton open={editingId === membership.id} onToggle={() => setEditingId(editingId === membership.id ? null : membership.id)} /><Button variant="outline" size="sm" disabled={busy === membership.id} onClick={() => setStatus(membership.id, membership.status === "paused" ? "active" : "paused")}>{membership.status === "paused" ? "Resume membership" : "Pause membership"}</Button>{!membership.proxy_for && <details className="rounded-lg border border-border px-3 py-2"><summary className="tap cursor-pointer text-primary">Move member</summary><form onSubmit={(event) => moveMember(event, membership.id)} className="mt-3 grid min-w-0 gap-3 md:w-xl"><div className="space-y-2"><Label htmlFor={`move-chapter-${membership.id}`}>New chapter</Label><select id={`move-chapter-${membership.id}`} name="to_chapter" className={selectClass} value={moveChapter} onChange={(event) => { setMoveChapters((previous) => ({ ...previous, [membership.id]: event.target.value })); const seatSelect = event.currentTarget.form?.elements.namedItem("to_industry"); if (seatSelect instanceof HTMLSelectElement) seatSelect.value = ""; }} required><option value="">Choose chapter</option>{chapters.filter((item) => item.id !== membership.chapter_id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><div className="space-y-2"><Label htmlFor={`move-industry-${membership.id}`}>New open seat</Label><select id={`move-industry-${membership.id}`} name="to_industry" className={selectClass} defaultValue="" disabled={!moveChapter} required><option value="">{!moveChapter ? "Choose a chapter first" : targetIndustries.length === 0 ? "No open industry seats" : "Choose seat"}</option>{moveChapter && canUseAdminSeat && <option value={ADMIN_SEAT}>{ADMIN_SEAT_LABEL}</option>}{targetIndustries.map((industry) => <option key={industry.id} value={industry.id}>{industry.name}</option>)}</select></div><Button type="submit" size="sm" disabled={busy === membership.id || !moveChapter || (targetIndustries.length === 0 && !canUseAdminSeat)}>Move member</Button></form></details>}<details className="rounded-lg border border-destructive px-3 py-2"><summary className="tap cursor-pointer text-destructive">Remove member</summary><form onSubmit={(event) => removeMember(event, membership.id)} className="mt-3 w-full space-y-3 md:w-96"><div className="space-y-2"><Label htmlFor={`remove-reason-${membership.id}`}>Reason for removal</Label><Textarea id={`remove-reason-${membership.id}`} name="reason" required /></div><p className="text-xs text-muted-foreground">Access ends immediately. The seat is released, the waiting list is flagged, payment is canceled, and the date and reason are recorded.</p><Button type="submit" variant="destructive" size="sm" disabled={busy === membership.id}>Remove member</Button></form></details></div>}
          {editingId === membership.id && membership.status !== "ended" && <EditMemberPanel memberId={membership.user_id} membershipId={membership.id} currentIndustryId={seat?.industry_id ?? null} currentIndustryName={seat ? (industry?.name ?? null) : null} isAdminPerson={isAdminPerson} canUseAdminSeat={canUseAdminSeat} openIndustries={openChapterIndustries(membership.chapter_id, data.seats, industries)} proxyFor={membership.proxy_for} proxyTargets={proxyTargets(membership.chapter_id, membership.user_id)} isAdmin={canAddIndustries} onDone={() => setEditingId(null)} />}
        </Card>;
      })}</div>}
    </AdminScreen>
  );
}
