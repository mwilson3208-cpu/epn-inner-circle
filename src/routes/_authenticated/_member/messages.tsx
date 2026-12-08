import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/messages")({
  head: () => ({
    meta: [
      { title: "Messages | EPN Inner Circle" },
      { name: "description", content: "Private conversations with members of your chapter." },
      { property: "og:title", content: "Messages | EPN Inner Circle" },
      { property: "og:description", content: "Private conversations with members of your chapter." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MessagesPage,
});

function MessagesPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Messages" title="Messages">
        <p className="mt-2 text-muted-foreground">Private conversations with members of your chapter.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="Private and small group messages open with the communication release." />
    </div>
  );
}
