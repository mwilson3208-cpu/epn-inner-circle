import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/announcements")({
  head: () => ({
    meta: [
      { title: "Announcements and polls | EPN Inner Circle" },
      { name: "description", content: "Updates from your chapter leader and EPN." },
      { property: "og:title", content: "Announcements and polls | EPN Inner Circle" },
      { property: "og:description", content: "Updates from your chapter leader and EPN." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AnnouncementsPage,
});

function AnnouncementsPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Announcements" title="Announcements and polls">
        <p className="mt-2 text-muted-foreground">Updates from your chapter leader and EPN.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="Announcements and polls open with the chapter board release." />
    </div>
  );
}
