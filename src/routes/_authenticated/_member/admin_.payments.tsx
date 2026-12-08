import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isLeaderOrAdmin, meQuery } from "@/lib/session";
import { adminChaptersQuery, adminProfilesQuery, formatDate, formatLabel, formatMoney, isoDate, throwIfError } from "@/lib/admin";
import { validateAdminSearch } from "@/lib/admin-search";
import { AdminChapterFilter, AdminError, AdminLoading, AdminScreen, selectClass, StatusBadge } from "@/components/epn/Admin";
import { Card, EmptyState } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const paymentsQuery = (chapter?: string) => queryOptions({
  queryKey: ["admin", "payments", chapter ?? ""],
  queryFn: async () => {
    let membershipsQuery = supabase.from("chapter_memberships").select("*").order("started_at", { ascending: false });
    if (chapter) membershipsQuery = membershipsQuery.eq("chapter_id", chapter);
    const { data: memberships, error } = await membershipsQuery;
    throwIfError(error);
    const ids = (memberships ?? []).map((membership) => membership.id);
    const { data: payments, error: paymentError } = ids.length ? await supabase.from("payment_records").select("*").in("membership_id", ids).order("paid_on", { ascending: false }) : { data: [], error: null };
    throwIfError(paymentError);
    return { memberships: memberships ?? [], payments: payments ?? [] };
  },
});

export const Route = createFileRoute("/_authenticated/_member/admin_/payments")({
  validateSearch: validateAdminSearch,
  loaderDeps: ({ search }) => ({ chapter: search.chapter }),
  beforeLoad: async ({ context }) => { const me = await context.queryClient.ensureQueryData(meQuery); if (!me || !isLeaderOrAdmin(me.roles)) throw new Error("Chapter Leader or EPN Administrator access required."); },
  loader: async ({ context, deps }) => { await Promise.all([context.queryClient.ensureQueryData(adminChaptersQuery), context.queryClient.ensureQueryData(adminProfilesQuery), context.queryClient.ensureQueryData(paymentsQuery(deps.chapter))]); },
  pendingComponent: AdminLoading, errorComponent: AdminError,
  head: () => ({ meta: [
    { title: "Payments | EPN Admin" }, { name: "description", content: "Track QuickBooks billing, membership payment status, renewal dates, and offline payments." },
    { property: "og:title", content: "Payments | EPN Admin" }, { property: "og:description", content: "Track QuickBooks billing, membership payment status, renewal dates, and offline payments." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: PaymentsAdmin,
});

function PaymentsAdmin() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const qc = useQueryClient();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: chapters } = useSuspenseQuery(adminChaptersQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const { data } = useSuspenseQuery(paymentsQuery(search.chapter));
  const [busy, setBusy] = useState(false);
  const isAdmin = me?.roles.includes("epn_admin") ?? false;

  async function saveStatus(event: FormEvent<HTMLFormElement>, membershipId: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const { error } = await supabase.rpc("admin_set_payment", { _membership: membershipId, _status: String(form.get("status")) as "active" | "past_due" | "canceled" | "paused" | "complimentary", _renewal: (String(form.get("renewal")) || null) as string });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Payment status and renewal date saved.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>, membershipId: string) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setBusy(true);
    const { error } = await supabase.rpc("admin_record_payment", { _membership: membershipId, _amount_cents: Math.round(Number(form.get("amount")) * 100), _paid_on: String(form.get("paid_on")), _method: String(form.get("method") ?? ""), _note: String(form.get("note") ?? "") });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    formElement.reset();
    toast.success("Offline payment recorded. No payment processor was used.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  return (
    <AdminScreen title="Payments" description="Billing is handled outside the app in QuickBooks. Record statuses, renewals, complimentary memberships, and offline payments here.">
      <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">No payment processor is connected. These controls update membership records only.{!isAdmin && " Only EPN Administrators can change payment records."}</p>
      <AdminChapterFilter chapters={chapters} value={search.chapter} onChange={(chapter) => void navigate({ replace: true, search: (previous) => ({ ...previous, chapter: chapter || undefined, event: undefined }) })} />
      {data.memberships.length === 0 ? <EmptyState message="No memberships found" hint="Choose another chapter or add a member from the Members screen." /> : <div className="space-y-5">{data.memberships.map((membership) => {
        const profile = profiles.find((item) => item.id === membership.user_id);
        const chapter = chapters.find((item) => item.id === membership.chapter_id);
        const history = data.payments.filter((payment) => payment.membership_id === membership.id);
        return <Card key={membership.id} title={profile?.full_name || "Former member"} action={<StatusBadge value={membership.payment_status} />}>
          <div className="grid gap-3 text-sm md:grid-cols-3"><p><span className="text-muted-foreground">Chapter:</span> {chapter?.name}</p><p><span className="text-muted-foreground">Chapter price:</span> {formatMoney(chapter?.membership_price_cents)} / {chapter?.billing_period ?? "period not set"}</p><p><span className="text-muted-foreground">Membership:</span> {formatLabel(membership.status)}</p></div>
          <form onSubmit={(event) => saveStatus(event, membership.id)} className="mt-5 grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"><div className="space-y-2"><Label htmlFor={`payment-status-${membership.id}`}>Payment status</Label><select id={`payment-status-${membership.id}`} name="status" className={selectClass} defaultValue={membership.payment_status} disabled={!isAdmin}>{["active", "past_due", "canceled", "paused", "complimentary"].map((status) => <option key={status} value={status}>{formatLabel(status)}</option>)}</select></div><div className="space-y-2"><Label htmlFor={`renewal-${membership.id}`}>Renewal date</Label><Input id={`renewal-${membership.id}`} name="renewal" type="date" defaultValue={membership.renewal_date ?? ""} disabled={!isAdmin} /></div><Button type="submit" variant="outline" disabled={!isAdmin || busy}>Save status</Button></form>
          <div className="mt-5 grid gap-4 lg:grid-cols-2"><details className="rounded-lg border border-border p-4"><summary className="tap cursor-pointer font-semibold">Payment history ({history.length})</summary>{history.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No offline payments recorded.</p> : <div className="mt-3 space-y-3">{history.map((payment) => <div key={payment.id} className="text-sm"><p className="font-semibold text-primary">{formatMoney(payment.amount_cents)}</p><p>{formatDate(payment.paid_on)} · {payment.method || "Method not set"}</p>{payment.note && <p className="text-muted-foreground">{payment.note}</p>}</div>)}</div>}</details>
          {isAdmin && <details className="rounded-lg border border-border p-4"><summary className="tap cursor-pointer font-semibold text-primary">Record an offline payment</summary><form onSubmit={(event) => recordPayment(event, membership.id)} className="mt-4 space-y-3"><div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor={`amount-${membership.id}`}>Amount (USD)</Label><Input id={`amount-${membership.id}`} name="amount" type="number" min="0.01" step="0.01" required /></div><div className="space-y-2"><Label htmlFor={`paid-on-${membership.id}`}>Paid on</Label><Input id={`paid-on-${membership.id}`} name="paid_on" type="date" defaultValue={isoDate(new Date())} required /></div></div><div className="space-y-2"><Label htmlFor={`method-${membership.id}`}>Method</Label><Input id={`method-${membership.id}`} name="method" placeholder="QuickBooks, check, bank transfer" /></div><div className="space-y-2"><Label htmlFor={`note-${membership.id}`}>Note</Label><Textarea id={`note-${membership.id}`} name="note" /></div><Button type="submit" size="sm" disabled={busy}>Record payment</Button></form></details>}</div>
        </Card>;
      })}</div>}
    </AdminScreen>
  );
}
