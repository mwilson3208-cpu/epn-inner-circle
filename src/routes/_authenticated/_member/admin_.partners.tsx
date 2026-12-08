import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isLeaderOrAdmin, meQuery } from "@/lib/session";
import { adminChaptersQuery, adminProfilesQuery, defaultQuarter, formatDate, NO_EMAIL_MESSAGE, profileName, suggestPairings, throwIfError } from "@/lib/admin";
import { validateAdminSearch } from "@/lib/admin-search";
import { AdminChapterFilter, AdminError, AdminLoading, AdminScreen, StatusBadge } from "@/components/epn/Admin";
import { Card, EmptyState } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const partnerQuery = (chapter?: string) => queryOptions({
  queryKey: ["admin", "partners", chapter ?? ""],
  queryFn: async () => {
    const [periods, pairings, pairingMembers, memberships] = await Promise.all([
      chapter ? supabase.from("partner_periods").select("*").eq("chapter_id", chapter).order("starts_on", { ascending: false }) : supabase.from("partner_periods").select("*").order("starts_on", { ascending: false }),
      chapter ? supabase.from("partner_pairings").select("*").eq("chapter_id", chapter).order("started_at", { ascending: false }) : supabase.from("partner_pairings").select("*").order("started_at", { ascending: false }),
      supabase.from("partner_pairing_members").select("*"),
      chapter ? supabase.from("chapter_memberships").select("*").eq("chapter_id", chapter).eq("status", "active") : supabase.from("chapter_memberships").select("*").eq("status", "active"),
    ]);
    throwIfError(periods.error); throwIfError(pairings.error); throwIfError(pairingMembers.error); throwIfError(memberships.error);
    return { periods: periods.data ?? [], pairings: pairings.data ?? [], pairingMembers: pairingMembers.data ?? [], memberships: memberships.data ?? [] };
  },
});

export const Route = createFileRoute("/_authenticated/_member/admin_/partners")({
  validateSearch: validateAdminSearch,
  loaderDeps: ({ search }) => ({ chapter: search.chapter }),
  beforeLoad: async ({ context }) => { const me = await context.queryClient.ensureQueryData(meQuery); if (!me || !isLeaderOrAdmin(me.roles)) throw new Error("Chapter Leader or EPN Administrator access required."); },
  loader: async ({ context, deps }) => { await Promise.all([context.queryClient.ensureQueryData(adminChaptersQuery), context.queryClient.ensureQueryData(adminProfilesQuery), context.queryClient.ensureQueryData(partnerQuery(deps.chapter))]); },
  pendingComponent: AdminLoading, errorComponent: AdminError,
  head: () => ({ meta: [
    { title: "Partner assignments | EPN Admin" }, { name: "description", content: "Suggest, review, confirm, and retain accountability partner rotations." },
    { property: "og:title", content: "Partner assignments | EPN Admin" }, { property: "og:description", content: "Suggest, review, confirm, and retain accountability partner rotations." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: PartnersAdmin,
});

function PartnersAdmin() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const qc = useQueryClient();
  const { data: chapters } = useSuspenseQuery(adminChaptersQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const { data } = useSuspenseQuery(partnerQuery(search.chapter));
  const quarter = defaultQuarter();
  const [starts, setStarts] = useState(quarter.starts);
  const [ends, setEnds] = useState(quarter.ends);
  const [draft, setDraft] = useState<string[][]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const members = data.memberships.map((membership) => membership.user_id);
  const pastGroups = data.pairings.map((pairing) => data.pairingMembers.filter((member) => member.pairing_id === pairing.id).map((member) => member.user_id)).filter((group) => group.length > 0);

  function suggest() {
    if (!search.chapter) { toast.error("Choose a chapter first."); return; }
    setDraft(suggestPairings(members, pastGroups));
    setSelected([]);
  }

  function toggleMember(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 3 ? [...current, id] : current);
  }

  function addManualGroup() {
    if (selected.length < 2) { toast.error("Choose two or three members."); return; }
    setDraft((current) => [...current, selected]);
    setSelected([]);
  }

  async function saveDraft() {
    if (!search.chapter || draft.length === 0) return;
    setBusy(true);
    const { error } = await supabase.rpc("create_partner_period", { _chapter: search.chapter, _starts: starts, _ends: ends, _groups: draft });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    setDraft([]);
    toast.success(`Rotation saved for leader review. ${NO_EMAIL_MESSAGE}`);
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function confirm(periodId: string) {
    setBusy(true);
    const { error } = await supabase.rpc("confirm_partner_period", { _period: periodId });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`Rotation confirmed and now active. ${NO_EMAIL_MESSAGE}`);
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  return (
    <AdminScreen title="Partner assignments" description="Draft a rotation by hand or with suggestions, review it, then confirm it. Past pairings remain permanently recorded.">
      <AdminChapterFilter chapters={chapters} value={search.chapter} onChange={(chapter) => void navigate({ replace: true, search: (previous) => ({ ...previous, chapter: chapter || undefined, event: undefined }) })} />
      <Card title="New rotation">
        {!search.chapter ? <EmptyState message="Choose a chapter first" hint="The chapter filter scopes members and pairing history for this rotation." /> : members.length < 2 ? <EmptyState message="At least two active members are needed" hint="Add or resume members before creating a rotation." /> : <>
          <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="rotation-start">Rotation starts</Label><Input id="rotation-start" type="date" value={starts} onChange={(event) => setStarts(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="rotation-end">Rotation ends</Label><Input id="rotation-end" type="date" value={ends} onChange={(event) => setEnds(event.target.value)} /></div></div>
          <div className="mt-4 flex flex-wrap gap-3"><Button variant="outline" onClick={suggest}>Suggest pairings</Button><span className="self-center text-sm text-muted-foreground">Avoids earlier pairings where possible and creates one group of three for an odd count.</span></div>
          <details className="mt-5 rounded-lg border border-border p-4"><summary className="tap cursor-pointer font-semibold">Assign partners by hand</summary><div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{members.map((id) => <label key={id} className="tap flex items-center gap-3 rounded-lg border border-border p-3"><input type="checkbox" className="size-5 accent-primary" checked={selected.includes(id)} onChange={() => toggleMember(id)} disabled={!selected.includes(id) && (selected.length >= 3 || draft.some((group) => group.includes(id)))} /><span>{profileName(profiles, id)}</span></label>)}</div><Button className="mt-4" variant="outline" onClick={addManualGroup} disabled={selected.length < 2}>Add group of {selected.length || 2}</Button></details>
          <div className="mt-5 rounded-lg border border-border p-4"><p className="font-semibold">Draft for review ({draft.length} groups)</p>{draft.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Use suggestions or add a manual group.</p> : <div className="mt-3 space-y-2">{draft.map((group, index) => <div key={group.join("-")} className="flex items-center justify-between gap-3 rounded-lg bg-popover p-3 text-sm"><span>{group.map((id) => profileName(profiles, id)).join(" + ")}</span><Button size="sm" variant="ghost" onClick={() => setDraft((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</Button></div>)}</div>}<Button className="mt-4" onClick={saveDraft} disabled={busy || draft.length === 0 || ends <= starts}>Save rotation for review</Button></div>
        </>}
      </Card>
      <p className="text-sm text-muted-foreground">Confirming a rotation creates in-app notifications. No email is sent because email is not configured.</p>

      {data.periods.length === 0 ? <EmptyState message="No partner rotations yet" hint="Choose a chapter and save the first draft above." /> : <div className="space-y-4">{data.periods.map((period) => {
        const pairings = data.pairings.filter((pairing) => pairing.period_id === period.id);
        return <Card key={period.id} title={`${chapters.find((chapter) => chapter.id === period.chapter_id)?.name}: ${formatDate(period.starts_on)} – ${formatDate(period.ends_on)}`} action={<StatusBadge value={period.confirmed ? "confirmed" : "draft"} />}>
          <div className="space-y-2">{pairings.map((pairing) => { const group = data.pairingMembers.filter((member) => member.pairing_id === pairing.id); return <div key={pairing.id} className="rounded-lg border border-border p-3 text-sm"><p>{group.map((member) => profileName(profiles, member.user_id)).join(" + ")}</p><p className="mt-1 text-xs text-muted-foreground">{pairing.is_active ? "Active" : "Not active"} · {formatDate(pairing.started_at)} – {formatDate(pairing.ended_at)}</p></div>; })}</div>
          {!period.confirmed && <Button className="mt-4" onClick={() => confirm(period.id)} disabled={busy}>Confirm and activate rotation</Button>}
        </Card>;
      })}</div>}
    </AdminScreen>
  );
}
