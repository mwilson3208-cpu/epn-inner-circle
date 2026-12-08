import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, EmptyState } from "@/components/epn/Section";

export const Route = createFileRoute("/_authenticated/_member/profile")({
  head: () => ({
    meta: [
      { title: "My profile | EPN Inner Circle" },
      { name: "description", content: "Your business profile, seen only by your chapter." },
      { property: "og:title", content: "My profile | EPN Inner Circle" },
      { property: "og:description", content: "Your business profile, seen only by your chapter." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Account" title="My profile">
        <p className="mt-2 text-muted-foreground">Your business profile, seen only by your chapter.</p>
      </PageHeader>
      <EmptyState message="Nothing here yet." hint="Profile editing opens with the membership release." />
    </div>
  );
}
