import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/calendar")({
  head: () => ({
    meta: [
      { title: "Events and hot seats | EPN Inner Circle" },
      { name: "description", content: "Chapter meetings, retreats, workshops, and the hot seat schedule." },
      { property: "og:title", content: "Events and hot seats | EPN Inner Circle" },
      { property: "og:description", content: "Chapter meetings, retreats, workshops, and the hot seat schedule." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CalendarPage,
});

function CalendarPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Calendar" title="Events and hot seats">
        <p className="mt-2 text-muted-foreground">Chapter meetings, retreats, workshops, and the hot seat schedule.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="The calendar and RSVPs open with the meetings release." />
    </div>
  );
}
