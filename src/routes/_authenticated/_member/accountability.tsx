import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  addMyGoalUpdate,
  deleteMyGoal,
  getMyAccountability,
  saveMyCheckin,
  saveMyGoal,
  setMyGoalStatus,
  type Checkin,
  type Goal,
} from "@/lib/accountability.functions";
import { formatQuarter, formatWeek, upcomingQuarters } from "@/lib/weeks";
import { PageHeader, Card, EmptyState } from "@/components/epn/Section";
import { AdminError, AdminLoading, selectClass } from "@/components/epn/Admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const accountabilityQuery = queryOptions({ queryKey: ["my-accountability"], queryFn: () => getMyAccountability() });

export const Route = createFileRoute("/_authenticated/_member/accountability")({
  loader: ({ context }) => context.queryClient.ensureQueryData(accountabilityQuery),
  pendingComponent: AdminLoading,
  errorComponent: AdminError,
  head: () => ({
    meta: [
      { title: "Goals and check-ins | EPN Inner Circle" },
      { name: "description", content: "Your quarterly goals and weekly check-in." },
      { property: "og:title", content: "Goals and check-ins | EPN Inner Circle" },
      { property: "og:description", content: "Your quarterly goals and weekly check-in." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountabilityPage,
});

const STATUS_LABELS: Record<Goal["status"], string> = { on_track: "On track", at_risk: "Needs attention", done: "Done", dropped: "Set aside" };
const STATUS_TONES: Record<Goal["status"], string> = {
  on_track: "border-success text-success",
  at_risk: "border-attention text-attention",
  done: "border-primary text-primary",
  dropped: "border-border text-muted-foreground",
};
const VISIBILITY_LABELS = { only_me: "Only me", partner: "Me and my accountability partner", chapter: "My whole chapter" } as const;

function AccountabilityPage() {
  const { data } = useSuspenseQuery(accountabilityQuery);
  const current = data.goals.filter((g) => g.quarter === data.quarter || (g.quarter > data.quarter));
  const past = data.goals.filter((g) => g.quarter < data.quarter);
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader eyebrow="Accountability" title="Goals and check-ins">
        <p className="mt-2 text-muted-foreground">Set a few goals for the quarter, then check in each week on what you did and what comes next.</p>
      </PageHeader>
      <CheckinCard data={data} />
      <GoalsSection title={`Your goals for ${formatQuarter(data.quarter)}`} goals={current} quarter={data.quarter} canAdd />
      {past.length > 0 && <GoalsSection title="Earlier goals" goals={past} quarter={data.quarter} />}
      <CheckinHistory history={data.history} />
    </div>
  );
}

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["my-accountability"] });
}

// ---------------------------------------------------------------- weekly check-in

function CheckinCard({ data }: { data: Awaited<ReturnType<typeof getMyAccountability>> }) {
  const refresh = useRefresh();
  const existing = data.thisWeek;
  const [editing, setEditing] = useState(!existing);
  const [saving, setSaving] = useState(false);
  const [kept, setKept] = useState<"yes" | "no" | "">(existing?.last_commitment_done == null ? "" : existing.last_commitment_done ? "yes" : "no");
  const previousCommitment = data.previous?.next_commitment;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await saveMyCheckin({
        data: {
          last_commitment_done: kept === "" ? null : kept === "yes",
          accomplished: String(form.get("accomplished") ?? ""),
          next_commitment: String(form.get("next_commitment") ?? ""),
          need_help: String(form.get("need_help") ?? ""),
          visibility: String(form.get("visibility") ?? "partner") as Checkin["visibility"],
        },
      });
      toast.success(existing ? "Check-in updated." : "Check-in saved. Nice work.");
      await refresh();
      setEditing(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save your check-in.");
    } finally {
      setSaving(false);
    }
  }

  if (existing && !editing) {
    return (
      <Card title={`This week's check-in · ${formatWeek(data.weekStart)}`} action={<Button variant="outline" size="sm" onClick={() => setEditing(true)}>Edit</Button>}>
        <p className="mb-4 text-sm text-success">You checked in this week.</p>
        <CheckinDetails checkin={existing} />
      </Card>
    );
  }

  return (
    <Card title={`Weekly check-in · ${formatWeek(data.weekStart)}`}>
      <form onSubmit={save} className="space-y-5">
        {previousCommitment && (
          <fieldset className="space-y-3 rounded-lg border border-border p-4">
            <legend className="px-1 text-sm font-semibold">Last time you committed to</legend>
            <p className="text-sm">{previousCommitment}</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Did you do it?">
              <span className="mr-2 self-center text-sm text-muted-foreground">Did you do it?</span>
              {(["yes", "no"] as const).map((v) => (
                <Button key={v} type="button" size="sm" variant={kept === v ? "default" : "outline"} role="radio" aria-checked={kept === v} onClick={() => setKept(kept === v ? "" : v)}>
                  {v === "yes" ? "Yes, done" : "Not yet"}
                </Button>
              ))}
            </div>
          </fieldset>
        )}
        <Field id="checkin-accomplished" label="What did you get done this week?">
          <Textarea id="checkin-accomplished" name="accomplished" rows={3} defaultValue={existing?.accomplished ?? ""} placeholder="Wins, progress on your goals, numbers that moved." />
        </Field>
        <Field id="checkin-next" label="What will you commit to next week?" hint="One clear commitment works best. You'll be asked about it next week.">
          <Textarea id="checkin-next" name="next_commitment" rows={2} defaultValue={existing?.next_commitment ?? ""} placeholder="For example: Call 10 past clients for referrals." />
        </Field>
        <Field id="checkin-help" label="Where could you use help? (optional)">
          <Textarea id="checkin-help" name="need_help" rows={2} defaultValue={existing?.need_help ?? ""} placeholder="An introduction, advice, or a resource." />
        </Field>
        <VisibilityField id="checkin-visibility" value={existing?.visibility ?? "partner"} />
        <div className="flex gap-2">
          <Button type="submit" disabled={saving}>{saving ? "Saving" : existing ? "Save changes" : "Submit check-in"}</Button>
          {existing && <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
        </div>
      </form>
    </Card>
  );
}

function CheckinDetails({ checkin }: { checkin: Checkin }) {
  return (
    <dl className="grid gap-3 text-sm">
      {checkin.last_commitment_done != null && <Detail label="Kept last commitment">{checkin.last_commitment_done ? "Yes" : "Not yet"}</Detail>}
      {checkin.accomplished && <Detail label="Got done">{checkin.accomplished}</Detail>}
      {checkin.next_commitment && <Detail label="Next commitment">{checkin.next_commitment}</Detail>}
      {checkin.need_help && <Detail label="Could use help with">{checkin.need_help}</Detail>}
      <Detail label="Shared with">{VISIBILITY_LABELS[checkin.visibility]}</Detail>
    </dl>
  );
}

function CheckinHistory({ history }: { history: Checkin[] }) {
  if (!history.length) return null;
  const kept = history.filter((c) => c.last_commitment_done === true).length;
  const answered = history.filter((c) => c.last_commitment_done != null).length;
  return (
    <Card title="Past check-ins">
      {answered > 0 && <p className="mb-4 text-sm text-muted-foreground">You kept {kept} of {answered} weekly commitments.</p>}
      <div className="space-y-3">
        {history.map((c) => (
          <details key={c.id} className="rounded-lg border border-border p-4">
            <summary className="tap cursor-pointer font-semibold">{formatWeek(c.week_start)}</summary>
            <div className="mt-3"><CheckinDetails checkin={c} /></div>
          </details>
        ))}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- goals

function GoalsSection({ title, goals, quarter, canAdd = false }: { title: string; goals: Goal[]; quarter: string; canAdd?: boolean }) {
  const [adding, setAdding] = useState(false);
  return (
    <Card title={title} action={canAdd && !adding ? <Button size="sm" onClick={() => setAdding(true)}><Plus aria-hidden />Add a goal</Button> : undefined}>
      {adding && <GoalForm quarter={quarter} onDone={() => setAdding(false)} />}
      {goals.length === 0 && !adding ? (
        <EmptyState message="No goals yet" hint="Most members pick one to three goals each quarter. Click Add a goal to start." />
      ) : (
        <div className="space-y-4">{goals.map((g) => <GoalCard key={g.id} goal={g} quarter={quarter} />)}</div>
      )}
    </Card>
  );
}

function GoalForm({ goal, quarter, onDone }: { goal?: Goal; quarter: string; onDone: () => void }) {
  const refresh = useRefresh();
  const [saving, setSaving] = useState(false);
  const quarters = Array.from(new Set([...(goal ? [goal.quarter] : []), ...upcomingQuarters(quarter)]));
  const key = goal?.id ?? "new";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await saveMyGoal({
        data: {
          ...(goal ? { id: goal.id } : {}),
          title: String(form.get("title") ?? ""),
          why_it_matters: String(form.get("why_it_matters") ?? ""),
          success_measure: String(form.get("success_measure") ?? ""),
          quarter: String(form.get("quarter") ?? quarter),
          visibility: String(form.get("visibility") ?? "partner") as Goal["visibility"],
        },
      });
      toast.success(goal ? "Goal updated." : "Goal added.");
      await refresh();
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save this goal.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="mb-4 grid gap-4 rounded-lg border border-primary/40 p-4 md:grid-cols-2">
      <Field id={`goal-title-${key}`} label="Goal" wide>
        <Input id={`goal-title-${key}`} name="title" defaultValue={goal?.title ?? ""} placeholder="For example: Sign 5 new commercial clients" required maxLength={255} />
      </Field>
      <Field id={`goal-measure-${key}`} label="How you'll know you hit it">
        <Textarea id={`goal-measure-${key}`} name="success_measure" rows={2} defaultValue={goal?.success_measure ?? ""} placeholder="A number or a clear finish line." />
      </Field>
      <Field id={`goal-why-${key}`} label="Why it matters">
        <Textarea id={`goal-why-${key}`} name="why_it_matters" rows={2} defaultValue={goal?.why_it_matters ?? ""} />
      </Field>
      <Field id={`goal-quarter-${key}`} label="Quarter">
        <select id={`goal-quarter-${key}`} name="quarter" className={selectClass} defaultValue={goal?.quarter ?? quarter}>
          {quarters.map((q) => <option key={q} value={q}>{formatQuarter(q)}</option>)}
        </select>
      </Field>
      <VisibilityField id={`goal-visibility-${key}`} value={goal?.visibility ?? "partner"} />
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" disabled={saving}>{saving ? "Saving" : goal ? "Save goal" : "Add goal"}</Button>
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

function GoalCard({ goal, quarter }: { goal: Goal; quarter: string }) {
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const body = String(new FormData(formElement).get("body") ?? "");
    await run(() => addMyGoalUpdate({ data: { goalId: goal.id, body } }), "Progress note added.");
    formElement.reset();
  }

  if (editing) return <GoalForm goal={goal} quarter={quarter} onDone={() => setEditing(false)} />;

  return (
    <article className="rounded-lg border border-border p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className={`font-semibold ${goal.status === "done" ? "line-through decoration-primary/60" : ""}`}>{goal.title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{formatQuarter(goal.quarter)} · Shared with {VISIBILITY_LABELS[goal.visibility].toLowerCase()}</p>
        </div>
        <span className={`inline-flex w-fit rounded-full border px-3 py-1 text-xs font-medium ${STATUS_TONES[goal.status]}`}>{STATUS_LABELS[goal.status]}</span>
      </div>
      {(goal.success_measure || goal.why_it_matters) && (
        <dl className="mt-3 grid gap-2 text-sm">
          {goal.success_measure && <Detail label="Finish line">{goal.success_measure}</Detail>}
          {goal.why_it_matters && <Detail label="Why it matters">{goal.why_it_matters}</Detail>}
        </dl>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Label htmlFor={`goal-status-${goal.id}`} className="sr-only">Status</Label>
        <div className="w-48"><select
          id={`goal-status-${goal.id}`}
          className={`${selectClass} h-9 text-sm`}
          value={goal.status}
          disabled={busy}
          onChange={(e) => void run(() => setMyGoalStatus({ data: { id: goal.id, status: e.target.value as Goal["status"] } }), "Status updated.")}
        >
          {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></div>
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>Edit</Button>
        <details className="rounded-lg border border-destructive px-3 py-1.5">
          <summary className="tap cursor-pointer text-sm text-destructive">Delete</summary>
          <div className="mt-2 space-y-2">
            <p className="text-xs text-muted-foreground">This deletes the goal and its progress notes.</p>
            <Button variant="destructive" size="sm" disabled={busy} onClick={() => void run(() => deleteMyGoal({ data: { id: goal.id } }), "Goal deleted.")}><Trash2 aria-hidden />Delete goal</Button>
          </div>
        </details>
      </div>
      <div className="mt-4 border-t border-border pt-4">
        <form onSubmit={addNote} className="flex flex-col gap-2 sm:flex-row">
          <Label htmlFor={`goal-note-${goal.id}`} className="sr-only">Progress note</Label>
          <Input id={`goal-note-${goal.id}`} name="body" placeholder="Add a progress note" required maxLength={2000} />
          <Button type="submit" size="sm" variant="outline" disabled={busy} className="sm:h-11">Add note</Button>
        </form>
        {goal.updates.length > 0 && (
          <ul className="mt-3 space-y-2">
            {goal.updates.map((u) => (
              <li key={u.id} className="text-sm">
                <span className="text-muted-foreground">{new Date(u.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}:</span> {u.body}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

// ---------------------------------------------------------------- small pieces

function VisibilityField({ id, value }: { id: string; value: Goal["visibility"] }) {
  return (
    <Field id={id} label="Who can see this">
      <select id={id} name="visibility" className={selectClass} defaultValue={value}>
        {Object.entries(VISIBILITY_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select>
    </Field>
  );
}

function Field({ id, label, hint, wide, children }: { id: string; label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`space-y-2 ${wide ? "md:col-span-2" : ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-wrap">{children}</dd>
    </div>
  );
}
