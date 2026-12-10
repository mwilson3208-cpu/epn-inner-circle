// Server functions for the Accountability page. Members only ever read or change their own rows.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/middleware";
import type { Database } from "@/lib/db-types";

type Row<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];

const visibility = z.enum(["only_me", "partner", "chapter"]);
const text = (max: number) => z.string().max(max).nullable().optional();

async function friendly<T>(fn: () => Promise<T>): Promise<T> {
  const { AccountabilityError } = await import("@/server/accountability");
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AccountabilityError) throw new Error(err.message);
    throw err;
  }
}

export type Goal = Row<"goals"> & { updates: Row<"goal_updates">[] };
export type Checkin = Row<"checkins">;
export interface MyAccountability {
  weekStart: string;
  quarter: string;
  lastWeekStart: string;
  goals: Goal[];
  thisWeek: Checkin | null;
  previous: Checkin | null;
  history: Checkin[];
}

export const getMyAccountability = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const { getMyAccountability: load } = await import("@/server/accountability");
    const { toWire } = await import("@/server/wire");
    return toWire(await friendly(() => load(context.db, context.user.id))) as unknown as MyAccountability;
  });

export const saveMyGoal = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(
    z.object({ id: z.string().uuid().optional(), title: z.string().max(300), why_it_matters: text(2100), success_measure: text(2100), quarter: z.string().max(16), visibility }),
  )
  .handler(async ({ data, context }) => {
    const { saveGoal } = await import("@/server/accountability");
    return { id: await friendly(() => saveGoal(context.db, context.user.id, data)) };
  });

export const setMyGoalStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(z.object({ id: z.string().uuid(), status: z.enum(["on_track", "at_risk", "done", "dropped"]) }))
  .handler(async ({ data, context }) => {
    const { setGoalStatus } = await import("@/server/accountability");
    await friendly(() => setGoalStatus(context.db, context.user.id, data));
    return { ok: true };
  });

export const addMyGoalUpdate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(z.object({ goalId: z.string().uuid(), body: z.string().max(2100) }))
  .handler(async ({ data, context }) => {
    const { addGoalUpdate } = await import("@/server/accountability");
    await friendly(() => addGoalUpdate(context.db, context.user.id, data));
    return { ok: true };
  });

export const deleteMyGoal = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { deleteGoal } = await import("@/server/accountability");
    await friendly(() => deleteGoal(context.db, context.user.id, data));
    return { ok: true };
  });

export const saveMyCheckin = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .inputValidator(
    z.object({ last_commitment_done: z.boolean().nullable(), accomplished: text(3100), next_commitment: text(2100), need_help: text(2100), visibility }),
  )
  .handler(async ({ data, context }) => {
    const { saveCheckin } = await import("@/server/accountability");
    return { weekStart: await friendly(() => saveCheckin(context.db, context.user.id, data)) };
  });
