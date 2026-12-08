import { queryOptions } from "@tanstack/react-query";
import { getMe, type Me } from "@/lib/data.functions";
import type { Database } from "@/lib/db-types";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type { Me };

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async (): Promise<Me | null> => {
    try {
      return await getMe();
    } catch {
      // Not signed in (or the session expired).
      return null;
    }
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
