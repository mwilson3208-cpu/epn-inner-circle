// Simple database-backed throttle for sign-in, sign-up and reset attempts.
import { and, eq, gt, lt, sql } from "drizzle-orm";
import type { DB } from "../db";
import { authAttempts } from "../db/schema";

export async function tooManyAttempts(
  db: DB,
  kind: string,
  key: string,
  max: number,
  windowMinutes: number,
): Promise<boolean> {
  const since = new Date(Date.now() - windowMinutes * 60_000);
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(authAttempts)
    .where(and(eq(authAttempts.kind, kind), eq(authAttempts.key, key.toLowerCase()), gt(authAttempts.created_at, since)));
  return Number(row?.n ?? 0) >= max;
}

export async function recordAttempt(db: DB, kind: string, key: string) {
  await db.insert(authAttempts).values({ kind, key: key.toLowerCase() });
  // keep the table small
  if (Math.random() < 0.05) {
    await db.delete(authAttempts).where(lt(authAttempts.created_at, new Date(Date.now() - 24 * 3600_000)));
  }
}

export async function clearAttempts(db: DB, kind: string, key: string) {
  await db.delete(authAttempts).where(and(eq(authAttempts.kind, kind), eq(authAttempts.key, key.toLowerCase())));
}
