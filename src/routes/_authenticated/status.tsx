import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/epn/Logo";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated/status")({
  head: () => ({
    meta: [
      { title: "Application status | EPN Inner Circle" },
      { name: "description", content: "Track the status of your EPN Inner Circle application." },
      { property: "og:title", content: "Application status | EPN Inner Circle" },
      { property: "og:description", content: "Track the status of your EPN Inner Circle application." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StatusPage,
});

const LABELS: Record<string, { title: string; body: string }> = {
  under_review: { title: "Under review", body: "Your application is with the chapter's reviewers. Return to this screen for the decision." },
  more_info: { title: "More information requested", body: "The reviewers need a little more from you before they decide." },
  waitlisted: { title: "Waitlisted", body: "The industry seat in that chapter is taken. You are on the waiting list and will be contacted when it opens." },
  approved: { title: "Approved", body: "Welcome to the Inner Circle. Sign out and back in to continue to onboarding." },
  declined: { title: "Declined", body: "We are not able to offer membership at this time. Thank you for applying." },
};

function StatusPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["my-application"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from("applications")
        .select("status, info_request, created_at")
        .eq("user_id", u.user!.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const info = q.data ? LABELS[q.data.status] : null;

  return (
    <main className="flex min-h-screen flex-col items-center px-5 py-10">
      <Logo width={280} />
      <section className="mt-8 w-full max-w-lg rounded-xl border border-border bg-card p-6">
        <p className="eyebrow">Application status</p>
        {q.isLoading ? (
          <div className="mt-4 space-y-3">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-4 w-full" />
          </div>
        ) : q.isError ? (
          <div className="mt-4 space-y-3">
            <p role="alert" className="text-destructive">We could not load your application. Try again.</p>
            <Button variant="outline" onClick={() => q.refetch()}>Try again</Button>
          </div>
        ) : info ? (
          <>
            <h1 className="mt-2 text-2xl text-primary">{info.title}</h1>
            <p className="mt-3 text-muted-foreground">{info.body}</p>
            {q.data?.status === "more_info" && q.data.info_request && (
              <p className="mt-4 rounded-lg border border-border bg-popover p-4">{q.data.info_request}</p>
            )}
          </>
        ) : (
          <>
            <h1 className="mt-2 text-2xl">No application yet</h1>
            <p className="mt-3 text-muted-foreground">
              Your account is ready. Tell the reviewers about you and your business, and request a chapter and industry seat.
            </p>
            <Button className="mt-5" asChild><Link to="/apply">Start my application</Link></Button>
          </>
        )}
        <div className="gold-rule my-6" />
        <p className="text-sm text-muted-foreground">
          Membership is by application. Each chapter holds one seat per industry, so every member brings a different perspective to the table.
        </p>
      </section>
      <Button variant="quiet" className="mt-6" onClick={signOut}>Sign out</Button>
    </main>
  );
}
