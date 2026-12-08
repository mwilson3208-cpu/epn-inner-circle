import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/report")({
  head: () => ({
    meta: [
      { title: "Report a concern | EPN Inner Circle" },
      { name: "description", content: "Reports go only to EPN Administrators." },
      { property: "og:title", content: "Report a concern | EPN Inner Circle" },
      { property: "og:description", content: "Reports go only to EPN Administrators." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReportPage,
});

function ReportPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Account" title="Report a concern">
        <p className="mt-2 text-muted-foreground">Reports go only to EPN Administrators.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="Reporting opens with the administration release." />
    </div>
  );
}
