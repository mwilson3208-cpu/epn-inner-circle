import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/standards")({
  head: () => ({
    meta: [
      { title: "Community standards | EPN Inner Circle" },
      { name: "description", content: "The confidentiality agreement and community standards every member accepts." },
      { property: "og:title", content: "Community standards | EPN Inner Circle" },
      { property: "og:description", content: "The confidentiality agreement and community standards every member accepts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StandardsPage,
});

function StandardsPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Account" title="Community standards">
        <p className="mt-2 text-muted-foreground">The confidentiality agreement and community standards every member accepts.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="Acceptance tracking opens with the membership release." />
    </div>
  );
}
