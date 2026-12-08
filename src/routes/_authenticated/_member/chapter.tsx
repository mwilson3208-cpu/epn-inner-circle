import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/chapter")({
  head: () => ({
    meta: [
      { title: "Chapter directory | EPN Inner Circle" },
      { name: "description", content: "The directory lists every member of your chapter." },
      { property: "og:title", content: "Chapter directory | EPN Inner Circle" },
      { property: "og:description", content: "The directory lists every member of your chapter." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChapterPage,
});

function ChapterPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Chapter" title="Chapter directory">
        <p className="mt-2 text-muted-foreground">The directory lists every member of your chapter.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="Member profiles and search open with the membership release." />
    </div>
  );
}
