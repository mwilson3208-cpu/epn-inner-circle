import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarDays, Handshake, ListChecks, MessagesSquare, HandHelping } from "lucide-react";
import { meQuery, firstName } from "@/lib/session";
import { Card, EmptyState } from "@/components/epn/Section";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/_member/home")({
  head: () => ({
    meta: [
      { title: "My Inner Circle | EPN Inner Circle" },
      { name: "description", content: "Your next meeting, partner, commitments, messages, and chapter requests in one place." },
      { property: "og:title", content: "My Inner Circle | EPN Inner Circle" },
      { property: "og:description", content: "Your next meeting, partner, commitments, messages, and chapter requests in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data: me } = useSuspenseQuery(meQuery);
  const name = firstName(me?.fullName ?? "");

  return (
    <div className="mx-auto max-w-5xl">
      <header>
        <p className="eyebrow">My Inner Circle{me?.chapterName ? ` · ${me.chapterName}` : ""}</p>
        <h1 className="mt-1 text-2xl md:text-3xl">{name ? `Good to see you, ${name}.` : "Welcome back."}</h1>
        <p className="mt-2 text-muted-foreground">Bring a real challenge. Commit to an action. Report back.</p>
        <div className="gold-rule mt-5 max-w-24" />
      </header>

      {/* Weekly check-in call to action: shown while this week's check-in is not done */}
      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-primary bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display font-semibold text-primary">This week's check-in is open</p>
          <p className="text-sm text-muted-foreground">Three questions. Under two minutes.</p>
        </div>
        <Button asChild>
          <Link to="/accountability">Start check-in</Link>
        </Button>
      </div>

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <Card title="Next meeting" action={<CalendarDays className="size-5 text-primary" aria-hidden />}>
          <EmptyState
            message="No meeting scheduled yet."
            hint="Your chapter leader will post the next meeting. RSVP and the hot seat appear here."
            action={<Button variant="outline" size="sm" asChild><Link to="/calendar">Open calendar</Link></Button>}
          />
        </Card>

        <Card title="Accountability partner" action={<Handshake className="size-5 text-primary" aria-hidden />}>
          <EmptyState message="Your chapter leader will assign your accountability partner." />
        </Card>

        <Card title="Current commitments" action={<ListChecks className="size-5 text-primary" aria-hidden />}>
          <EmptyState
            message="No open action steps."
            hint="Your next commitment from this week's check-in becomes an action step here."
            action={<Button variant="outline" size="sm" asChild><Link to="/accountability">Add a commitment</Link></Button>}
          />
        </Card>

        <Card title="Unread messages" action={<MessagesSquare className="size-5 text-primary" aria-hidden />}>
          <ul className="divide-y divide-border">
            {[
              { label: "Chapter chat", to: "/chat" },
              { label: "Private messages", to: "/messages" },
              { label: "Mentions", to: "/chat" },
            ].map((r) => (
              <li key={r.label}>
                <Link to={r.to} className="tap flex items-center justify-between py-2 text-sm hover:text-primary">
                  <span>{r.label}</span>
                  <span className="font-display font-semibold text-muted-foreground">0</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">You are all caught up.</p>
        </Card>

        <div className="md:col-span-2">
          <Card title="Chapter requests for help" action={<HandHelping className="size-5 text-primary" aria-hidden />}>
            <EmptyState
              message="No open requests in your chapter."
              hint="When a member asks for help, it shows here with an I can help button."
              action={<Button variant="outline" size="sm" asChild><Link to="/requests">Post a request</Link></Button>}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
