import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/billing")({
  head: () => ({
    meta: [
      { title: "Billing | EPN Inner Circle" },
      { name: "description", content: "Membership billing is handled directly by Entrepreneur Power Network." },
      { property: "og:title", content: "Billing | EPN Inner Circle" },
      { property: "og:description", content: "Membership billing is handled directly by Entrepreneur Power Network." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BillingPage,
});

function BillingPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Account" title="Billing">
        <p className="mt-2 text-muted-foreground">Membership billing is handled directly by Entrepreneur Power Network.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="Your membership status will show here. Contact EPN with billing questions." />
    </div>
  );
}
