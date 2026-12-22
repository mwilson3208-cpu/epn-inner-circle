// A member's own goals, goal progress notes, and weekly check-ins.
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { DB } from "./db";
import { chapterMemberships, chapters, checkins, goalUpdates, goals } from "./db/schema";
import { isApprovedMember } from "./permissions";
import { addDays, currentQuarter, currentWeekStart } from "@/lib/weeks";

export class AccountabilityError extends Error {}
const fail = (message: string): never => {
  throw new AccountabilityError(message);
};

export const GOAL_STATUSES = ["on_track", "at_risk", "done", "dropped"] as const;
export const VISIBILITY_OPTIONS = ["only_me", "partner", "chapter"] as const;
type Visibility = (typeof VISIBILITY_OPTIONS)[number];

async function assertMember(db: DB, uid: string) {
  if (!(await isApprovedMember(db, uid))) fail("Goals and check-ins are for approved members.");
}

/** The member's active chapter and its time zone, if they have one. */
async function memberChapter(db: DB, uid: string) {
  const [row] = await db
    .select({ id: chapters.id, timezone: chapters.timezone })
    .from(chapterMemberships)
    .innerJoin(chapters, eq(chapters.id, chapterMemberships.chapter_id))
    .where(and(eq(chapterMemberships.user_id, uid), eq(chapterMemberships.status, "active")))
    .orderBy(asc(chapterMemberships.started_at), asc(chapterMemberships.id))
    .limit(1);
  return row ?? null;
}

const clean = (value: string | null | undefined, max: number) => {
  const v = (value ?? "").trim();
  if (v.length > max) fail(`Please keep this under ${max} characters.`);
  return v || null;
};

export async function getMyAccountability(db: DB, uid: string) {
  await assertMember(db, uid);
  const chapter = await memberChapter(db, uid);
  const tz = chapter?.timezone || "America/Chicago";
  const weekStart = currentWeekStart(new Date(), tz);
  const quarter = currentQuarter(new Date(), tz);
  const myGoals = await db.select().from(goals).where(eq(goals.user_id, uid)).orderBy(desc(goals.created_at));
  const updates = myGoals.length
    ? await db.select().from(goalUpdates).where(inArray(goalUpdates.goal_id, myGoals.map((g) => g.id))).orderBy(desc(goalUpdates.created_at))
    : [];
  const history = await db.select().from(checkins).where(eq(checkins.user_id, uid)).orderBy(desc(checkins.week_start)).limit(26);
  return {
    weekStart,
    quarter,
    goals: myGoals.map((g) => ({ ...g, updates: updates.filter((u) => u.goal_id === g.id) })),
    thisWeek: history.find((c) => c.week_start === weekStart) ?? null,
    // The most recent earlier check-in, so the member can say whether they kept that commitment.
    previous: history.find((c) => c.week_start < weekStart) ?? null,
    lastWeekStart: addDays(weekStart, -7),
    history: history.filter((c) => c.week_start !== weekStart),
  };
}

export async function saveGoal(
  db: DB,
  uid: string,
  data: { id?: string | undefined; title: string; why_it_matters?: string | null | undefined; success_measure?: string | null | undefined; quarter: string; visibility: Visibility },
) {
  await assertMember(db, uid);
  const title = clean(data.title, 255);
  if (!title) fail("Give your goal a short title.");
  if (!/^\d{4}-Q[1-4]$/.test(data.quarter)) fail("Choose a quarter.");
  const values = {
    title: title!,
    why_it_matters: clean(data.why_it_matters, 2000),
    success_measure: clean(data.success_measure, 2000),
    quarter: data.quarter,
    visibility: data.visibility,
  };
  if (data.id) {
    const [own] = await db.select({ id: goals.id }).from(goals).where(and(eq(goals.id, data.id), eq(goals.user_id, uid)));
    if (!own) fail("Goal not found.");
    await db.update(goals).set(values).where(eq(goals.id, data.id));
    return data.id;
  }
  const id = crypto.randomUUID();
  await db.insert(goals).values({ id, user_id: uid, ...values });
  return id;
}

async function ownGoal(db: DB, uid: string, id: string) {
  const [goal] = await db.select().from(goals).where(and(eq(goals.id, id), eq(goals.user_id, uid)));
  if (!goal) fail("Goal not found.");
  return goal!;
}

export async function setGoalStatus(db: DB, uid: string, data: { id: string; status: (typeof GOAL_STATUSES)[number] }) {
  await assertMember(db, uid);
  await ownGoal(db, uid, data.id);
  await db.update(goals).set({ status: data.status }).where(eq(goals.id, data.id));
}

export async function addGoalUpdate(db: DB, uid: string, data: { goalId: string; body: string }) {
  await assertMember(db, uid);
  const goal = await ownGoal(db, uid, data.goalId);
  const body = clean(data.body, 2000);
  if (!body) fail("Write a short progress note.");
  await db.insert(goalUpdates).values({ goal_id: goal.id, user_id: uid, body: body!, visibility: goal.visibility });
}

export async function deleteGoal(db: DB, uid: string, data: { id: string }) {
  await assertMember(db, uid);
  await ownGoal(db, uid, data.id);
  await db.delete(goals).where(eq(goals.id, data.id));
}

/** Save this week's check-in. Saving again the same week updates it. */
export async function saveCheckin(
  db: DB,
  uid: string,
  data: { last_commitment_done: boolean | null; accomplished?: string | null | undefined; next_commitment?: string | null | undefined; need_help?: string | null | undefined; visibility: Visibility },
) {
  await assertMember(db, uid);
  const chapter = await memberChapter(db, uid);
  const weekStart = currentWeekStart(new Date(), chapter?.timezone || "America/Chicago");
  const values = {
    last_commitment_done: data.last_commitment_done,
    accomplished: clean(data.accomplished, 3000),
    next_commitment: clean(data.next_commitment, 2000),
    need_help: clean(data.need_help, 2000),
    visibility: data.visibility,
  };
  if (!values.accomplished && !values.next_commitment) fail("Share what you got done or what you commit to next week.");
  const [existing] = await db.select({ id: checkins.id }).from(checkins).where(and(eq(checkins.user_id, uid), eq(checkins.week_start, weekStart)));
  if (existing) {
    await db.update(checkins).set({ ...values, submitted_at: new Date() }).where(eq(checkins.id, existing.id));
  } else {
    await db.insert(checkins).values({ user_id: uid, chapter_id: chapter?.id ?? null, week_start: weekStart, ...values });
  }
  return weekStart;
}
