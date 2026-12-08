import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { meQuery, isApproved } from "@/lib/session";
import { AppShell } from "@/components/epn/AppShell";

export const Route = createFileRoute("/_authenticated/_member")({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (!me) throw redirect({ to: "/auth" });
    if (!isApproved(me.roles)) throw redirect({ to: "/status" });
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
