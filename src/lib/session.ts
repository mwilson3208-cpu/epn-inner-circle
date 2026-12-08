import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type AppRole = Database["public"]["Enums"]["app_role"];

export interface Me {
  userId: string;
  email: string;
  fullName: string;
  roles: AppRole[];
  chapterId: string | null;
  chapterName: string | null;
  timezone: string;
}

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async (): Promise<Me | null> => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return null;
    const [roles, profile, membership] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", u.user.id),
      supabase.from("profiles").select("full_name").eq("id", u.user.id).maybeSingle(),
      supabase
        .from("chapter_memberships")
        .select("chapter_id, chapters(name, timezone)")
        .eq("user_id", u.user.id)
        .eq("status", "active")
        .maybeSingle(),
    ]);
    if (roles.error) throw roles.error;
    const ch = membership.data?.chapters as { name: string; timezone: string } | null | undefined;
    return {
      userId: u.user.id,
      email: u.user.email ?? "",
      fullName: profile.data?.full_name || (u.user.user_metadata?.['full_name'] as string) || "",
      roles: (roles.data ?? []).map((r) => r.role),
      chapterId: membership.data?.chapter_id ?? null,
      chapterName: ch?.name ?? null,
      timezone: ch?.timezone ?? "America/Chicago",
    };
  },
  staleTime: 60_000,
});

export function isApproved(roles: AppRole[]) {
  return roles.some((r) => r === "member" || r === "chapter_leader" || r === "epn_admin");
}
export function isLeaderOrAdmin(roles: AppRole[]) {
  return roles.includes("chapter_leader") || roles.includes("epn_admin");
}
export function firstName(full: string) {
  return full.trim().split(/\s+/)[0] || "";
}
