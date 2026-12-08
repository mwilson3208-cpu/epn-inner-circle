import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/accountability")({
  head: () => ({
    meta: [
      { title: "Partner, goals, and check-in | EPN Inner Circle" },
      { name: "description", content: "Your partner space, quarterly goals, and weekly check-in." },
      { property: "og:title", content: "Partner, goals, and check-in | EPN Inner Circle" },
      { property: "og:description", content: "Your partner space, quarterly goals, and weekly check-in." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AccountabilityPage,
});

function AccountabilityPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Accountability" title="Partner, goals, and check-in">
        <p className="mt-2 text-muted-foreground">Your partner space, quarterly goals, and weekly check-in.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="Weekly check-ins, goals, and the partner space open with the accountability release." />
    </div>
  );
}
