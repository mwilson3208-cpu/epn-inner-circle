import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/notifications")({
  head: () => ({
    meta: [
      { title: "Notification settings | EPN Inner Circle" },
      { name: "description", content: "Choose in-app, email, or off for each kind of update." },
      { property: "og:title", content: "Notification settings | EPN Inner Circle" },
      { property: "og:description", content: "Choose in-app, email, or off for each kind of update." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NotificationsPage,
});

function NotificationsPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Account" title="Notification settings">
        <p className="mt-2 text-muted-foreground">Choose in-app, email, or off for each kind of update.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="Notification settings open with the communication release." />
    </div>
  );
}
