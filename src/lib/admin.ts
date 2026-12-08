import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Chapter = Database["public"]["Tables"]["chapters"]["Row"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Membership = Database["public"]["Tables"]["chapter_memberships"]["Row"];
export type AppRole = Database["public"]["Enums"]["app_role"];

export const NO_EMAIL_MESSAGE = "Saved. No email was sent because email is not configured.";

export function throwIfError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export const adminChaptersQuery = queryOptions({
  queryKey: ["admin", "chapters"],
  queryFn: async () => {
    const { data, error } = await supabase.from("chapters").select("*").order("name");
    throwIfError(error);
    return data ?? [];
  },
});

export const adminProfilesQuery = queryOptions({
  queryKey: ["admin", "profiles"],
  queryFn: async () => {
    const { data, error } = await supabase.from("profiles").select("*").order("full_name");
    throwIfError(error);
    return data ?? [];
  },
});

export const adminIndustriesQuery = queryOptions({
  queryKey: ["admin", "industries"],
  queryFn: async () => {
    const { data, error } = await supabase.from("industries").select("*").order("name");
    throwIfError(error);
    return data ?? [];
  },
});

export function formatLabel(value: string | null | undefined) {
  if (!value) return "Not set";
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function formatDate(value: string | null | undefined, includeTime = false) {
  if (!value) return "Not recorded";
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    ...(includeTime ? { hour: "numeric", minute: "2-digit" } : {}),
  }).format(date);
}

export function formatMoney(cents: number | null | undefined) {
  if (cents == null) return "Not set";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function defaultQuarter() {
  const start = new Date();
  const end = new Date(start);
  end.setMonth(end.getMonth() + 3);
  end.setDate(end.getDate() - 1);
  return { starts: isoDate(start), ends: isoDate(end) };
}

export function downloadJson(filename: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** Greedy minimum-repeat pairing. An odd count always leaves exactly one group of three. */
export function suggestPairings(memberIds: string[], pastGroups: string[][]): string[][] {
  const remaining = [...new Set(memberIds)].sort();
  if (remaining.length < 2) return [];
  const repeatCost = (a: string, b: string) =>
    pastGroups.reduce((score, group) => score + (group.includes(a) && group.includes(b) ? 1 : 0), 0);
  const groups: string[][] = [];
  while (remaining.length > 3) {
    const first = remaining.shift()!;
    let bestIndex = 0;
    let bestCost = Number.POSITIVE_INFINITY;
    remaining.forEach((candidate, index) => {
      const cost = repeatCost(first, candidate);
      if (cost < bestCost) {
        bestCost = cost;
        bestIndex = index;
      }
    });
    groups.push([first, remaining.splice(bestIndex, 1)[0]!]);
  }
  if (remaining.length === 3) {
    let best = [remaining[0]!, remaining[1]!, remaining[2]!];
    let bestCost = Number.POSITIVE_INFINITY;
    for (let a = 0; a < remaining.length - 2; a += 1) {
      for (let b = a + 1; b < remaining.length - 1; b += 1) {
        for (let c = b + 1; c < remaining.length; c += 1) {
          const triple = [remaining[a]!, remaining[b]!, remaining[c]!];
          const cost = repeatCost(triple[0]!, triple[1]!) + repeatCost(triple[0]!, triple[2]!) + repeatCost(triple[1]!, triple[2]!);
          if (cost < bestCost) {
            best = triple;
            bestCost = cost;
          }
        }
      }
    }
    groups.push(best);
  } else if (remaining.length === 2) {
    groups.push([remaining[0]!, remaining[1]!]);
  }
  return groups;
}

export function profileName(profiles: Profile[], id: string | null | undefined) {
  if (!id) return "Not assigned";
  return profiles.find((profile) => profile.id === id)?.full_name || "Former member";
}
