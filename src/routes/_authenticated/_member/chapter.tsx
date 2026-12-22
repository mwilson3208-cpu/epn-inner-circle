import { createFileRoute } from "@tanstack/react-router";
import { ChapterComments } from "@/components/epn/ChapterComments";
import { Card, PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/chapter")({
  head: () => ({
    meta: [
      { title: "Chapter | EPN Inner Circle" },
      {
        name: "description",
        content: "Comments and members, for your chapter and the rest of the network.",
      },
      { property: "og:title", content: "Chapter | EPN Inner Circle" },
      {
        property: "og:description",
        content: "Comments and members, for your chapter and the rest of the network.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChapterPage,
});

function ChapterPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader eyebrow="Chapter" title="Chapters">
        <p className="mt-2 text-muted-foreground">
          Comments and members, for your chapter and the rest of the network.
        </p>
      </PageHeader>
      <ChapterComments />
      <Card title="Chapter directory">
        <EmptyState
          message="Nothing here yet."
          hint="Member profiles and search open with the membership release."
        />
      </Card>
    </div>
  );
}
