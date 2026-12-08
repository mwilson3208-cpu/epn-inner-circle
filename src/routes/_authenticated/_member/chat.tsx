import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/chat")({
  head: () => ({
    meta: [
      { title: "Chapter chat | EPN Inner Circle" },
      { name: "description", content: "Your chapter's private group chat." },
      { property: "og:title", content: "Chapter chat | EPN Inner Circle" },
      { property: "og:description", content: "Your chapter's private group chat." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChatPage,
});

function ChatPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Chat" title="Chapter chat">
        <p className="mt-2 text-muted-foreground">Your chapter's private group chat.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="Chapter chat opens with the communication release. Messages stay inside your chapter." />
    </div>
  );
}
