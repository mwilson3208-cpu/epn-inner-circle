import { createFileRoute, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "EPN Inner Circle" },
      { name: "description", content: "Members-only peer advisory app for Entrepreneur Power Network." },
      { property: "og:title", content: "EPN Inner Circle" },
      { property: "og:description", content: "Members-only peer advisory app for Entrepreneur Power Network." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    throw redirect({ to: data.user ? "/home" : "/auth" });
  },
});
