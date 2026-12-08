import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isLeaderOrAdmin, meQuery } from "@/lib/session";
import { adminChaptersQuery, adminProfilesQuery, formatDate, formatLabel, profileName, throwIfError } from "@/lib/admin";
import { AdminError, AdminLoading, AdminScreen, selectClass, StatusBadge } from "@/components/epn/Admin";
import { Card, EmptyState } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const rolesQuery = queryOptions({
  queryKey: ["admin", "roles-audit"],
  queryFn: async () => {
    const [roles, leaders, audit] = await Promise.all([
      supabase.from("user_roles").select("*"),
      supabase.from("chapter_leaders").select("*"),
      supabase.from("audit_log").select("*").order("created_at", { ascending: false }).limit(200),
    ]);
    throwIfError(roles.error); throwIfError(leaders.error); throwIfError(audit.error);
    return { roles: roles.data ?? [], leaders: leaders.data ?? [], audit: audit.data ?? [] };
  },
});

export const Route = createFileRoute("/_authenticated/_member/admin_/roles")({
  beforeLoad: async ({ context }) => { const me = await context.queryClient.ensureQueryData(meQuery); if (!me || !isLeaderOrAdmin(me.roles)) throw new Error("Chapter Leader or EPN Administrator access required."); },
  loader: async ({ context }) => { await Promise.all([context.queryClient.ensureQueryData(adminChaptersQuery), context.queryClient.ensureQueryData(adminProfilesQuery), context.queryClient.ensureQueryData(rolesQuery)]); },
  pendingComponent: AdminLoading, errorComponent: AdminError,
  head: () => ({ meta: [
    { title: "Roles and audit log | EPN Admin" }, { name: "description", content: "Manage Chapter Leader and EPN Administrator roles and review administrative actions." },
    { property: "og:title", content: "Roles and audit log | EPN Admin" }, { property: "og:description", content: "Manage Chapter Leader and EPN Administrator roles and review administrative actions." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  component: RolesAdmin,
});

function RolesAdmin() {
  const qc = useQueryClient();
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: chapters } = useSuspenseQuery(adminChaptersQuery);
  const { data: profiles } = useSuspenseQuery(adminProfilesQuery);
  const { data } = useSuspenseQuery(rolesQuery);
  const [busy, setBusy] = useState(false);
  const isAdmin = me?.roles.includes("epn_admin") ?? false;
  const admins = data.roles.filter((role) => role.role === "epn_admin");

  async function setRole(userId: string, role: "chapter_leader" | "epn_admin", assign: boolean, chapterId?: string) {
    setBusy(true);
    const { error } = await supabase.rpc("admin_set_role", { _user: userId, _role: role, _assign: assign, ...(chapterId ? { _chapter: chapterId } : {}) });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(assign ? "Role assigned." : "Role removed.");
    await qc.invalidateQueries({ queryKey: ["admin"] });
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await setRole(String(form.get("user")), String(form.get("role")) as "chapter_leader" | "epn_admin", true, String(form.get("chapter") ?? "") || undefined);
  }

  return (
    <AdminScreen title="Roles" description="EPN Administrators assign and remove Chapter Leader and EPN Administrator roles. Every change is written to the audit log.">
      {!isAdmin && <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">You can review roles and your chapters' audit entries. Only EPN Administrators can change roles.</p>}
      {isAdmin && <Card title="Assign a role"><form onSubmit={assign} className="grid gap-4 md:grid-cols-3 md:items-end"><div className="space-y-2"><Label htmlFor="role-user">Member</Label><select id="role-user" name="user" className={selectClass} required><option value="">Choose member</option>{profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.full_name || profile.email}</option>)}</select></div><div className="space-y-2"><Label htmlFor="role-name">Role</Label><select id="role-name" name="role" className={selectClass}><option value="chapter_leader">Chapter Leader</option><option value="epn_admin">EPN Administrator</option></select></div><div className="space-y-2"><Label htmlFor="role-chapter">Chapter for Chapter Leader</Label><select id="role-chapter" name="chapter" className={selectClass}><option value="">Not needed for EPN Administrator</option>{chapters.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.name}</option>)}</select></div><div className="md:col-span-3"><Button type="submit" disabled={busy}>Assign role</Button></div></form></Card>}

      <Card title="EPN Administrators"><p className="mb-4 text-sm text-muted-foreground">The database prevents removal of the last EPN Administrator.</p>{admins.length === 0 ? <EmptyState message="No administrator roles found" hint="Contact the project owner before making further role changes." /> : <div className="space-y-3">{admins.map((role) => <div key={role.id} className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{profileName(profiles, role.user_id)}</p><p className="text-sm text-muted-foreground">{profiles.find((profile) => profile.id === role.user_id)?.email}</p></div>{isAdmin && <Button variant="outline" size="sm" disabled={busy || admins.length <= 1} onClick={() => setRole(role.user_id, "epn_admin", false)}>Remove administrator</Button>}</div>)}</div>}</Card>

      <Card title="Chapter Leaders"><div className="space-y-3">{data.leaders.length === 0 ? <EmptyState message="No Chapter Leaders assigned" hint={isAdmin ? "Assign a Chapter Leader above." : "An EPN Administrator can assign leaders."} /> : data.leaders.map((leader) => <div key={leader.id} className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">{profileName(profiles, leader.user_id)}</p><p className="text-sm text-muted-foreground">{chapters.find((chapter) => chapter.id === leader.chapter_id)?.name}</p></div>{isAdmin && <Button variant="outline" size="sm" disabled={busy} onClick={() => setRole(leader.user_id, "chapter_leader", false, leader.chapter_id)}>Remove Chapter Leader</Button>}</div>)}</div></Card>

      <Card title="Audit log"><p className="mb-4 text-sm text-muted-foreground">Approvals, role changes, seat changes, removals, payment overrides, rotations, attendance, standards, and moderation actions.</p>{data.audit.length === 0 ? <EmptyState message="No administrative actions yet" hint="Complete an action in any admin screen and it will appear here." /> : <div className="space-y-3">{data.audit.map((entry) => <article key={entry.id} className="rounded-lg border border-border p-4"><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><p className="font-semibold">{formatLabel(entry.action)}</p><StatusBadge value={entry.target_type ?? "system"} /></div><p className="mt-2 text-sm text-muted-foreground">By {profileName(profiles, entry.actor_id)} · {formatDate(entry.created_at, true)}</p>{entry.details && <details className="mt-2"><summary className="tap cursor-pointer text-sm text-primary">Action details</summary><pre className="mt-2 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-popover p-3 text-xs text-muted-foreground">{JSON.stringify(entry.details, null, 2)}</pre></details>}</article>)}</div>}</Card>
    </AdminScreen>
  );
}
