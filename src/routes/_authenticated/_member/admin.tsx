import { createFileRoute, redirect } from "@tanstack/react-router";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { meQuery, isLeaderOrAdmin } from "@/lib/session";
import { PageHeader, Card } from "@/components/epn/Section";
import { AdminLinkCard } from "@/components/epn/Admin";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/_member/admin")({
  head: () => ({
    meta: [
      { title: "Admin | EPN Inner Circle" },
      { name: "description", content: "Chapter and network administration for EPN Inner Circle." },
      { property: "og:title", content: "Admin | EPN Inner Circle" },
      { property: "og:description", content: "Chapter and network administration for EPN Inner Circle." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (!me || !isLeaderOrAdmin(me.roles)) throw redirect({ to: "/home" });
  },
  component: AdminPage,
});

const SECTIONS = [
  { to: "/admin/applications", title: "Applications", description: "Review answers, approve seats, waitlist, decline, and record notes." },
  { to: "/admin/seats", title: "Industry seats", description: "Manage industries, seat holds, occupancy, and waiting lists." },
  { to: "/admin/chapters", title: "Chapters", description: "Edit meeting details, capacity, chapter pricing, and leaders." },
  { to: "/admin/members", title: "Members", description: "Add, move, pause, search, and remove chapter members." },
  { to: "/admin/partners", title: "Partner assignments", description: "Draft, suggest, confirm, and retain partner rotations." },
  { to: "/admin/payments", title: "Payments", description: "Track QuickBooks statuses, renewals, and offline payments." },
  { to: "/admin/engagement", title: "Attendance and engagement", description: "Mark attendance, review counts, and log personal follow-ups." },
  { to: "/admin/roles", title: "Roles", description: "Manage leaders and administrators, and review the audit log." },
  { to: "/admin/standards", title: "Standards and reports", description: "Publish documents, resolve concerns, and handle data requests." },
];

function AdminPage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const qc = useQueryClient();
  const isAdmin = me?.roles.includes("epn_admin") ?? false;
  const [busy, setBusy] = useState(false);

  async function removeDemo() {
    setBusy(true);
    const { error } = await supabase.rpc("remove_demo_data");
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Demo data removed.");
    qc.invalidateQueries();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader eyebrow={isAdmin ? "EPN Administrator" : "Chapter Leader"} title="Admin">
        <p className="mt-2 text-muted-foreground">
          {isAdmin ? "You manage every chapter and all settings." : "You manage the chapters you lead."}
        </p>
      </PageHeader>

      <section>
        <p className="eyebrow mb-4">Sections</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {SECTIONS.map((section) => <AdminLinkCard key={section.to} {...section} />)}
        </div>
      </section>

      {isAdmin && (
        <Card title="Demo data">
          <p className="text-sm text-muted-foreground">
            The Harlingen chapter includes demo members and activity, each labeled Demo, so every screen can be reviewed. Remove it before inviting real members.
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" className="mt-4" disabled={busy}>
                {busy ? "Removing" : "Remove demo data"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="border-border bg-popover">
              <AlertDialogHeader>
                <AlertDialogTitle>Remove all demo data?</AlertDialogTitle>
                <AlertDialogDescription>
                  This deletes every demo member, message, event, request, and announcement. Real members and chapters are not affected. This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={removeDemo}>Remove demo data</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </Card>
      )}
    </div>
  );
}
