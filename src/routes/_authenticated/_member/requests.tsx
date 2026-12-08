import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/requests")({
  head: () => ({
    meta: [
      { title: "Requests for help | EPN Inner Circle" },
      { name: "description", content: "Challenges, introductions, and recommendations from your chapter." },
      { property: "og:title", content: "Requests for help | EPN Inner Circle" },
      { property: "og:description", content: "Challenges, introductions, and recommendations from your chapter." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RequestsPage,
});

function RequestsPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Requests" title="Requests for help">
        <p className="mt-2 text-muted-foreground">Challenges, introductions, and recommendations from your chapter.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="The request board opens with the chapter board release." />
    </div>
  );
}
