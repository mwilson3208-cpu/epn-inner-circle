// Cookie sessions. The browser holds a random token in an httpOnly cookie; the database
// stores only its sha256, so a database leak does not expose working sessions.
import { and, eq, gt, lt } from "drizzle-orm";
import { deleteCookie, getCookie, setCookie } from "@tanstack/react-start/server";
import type { DB } from "../db";
import { sessions, userRoles, users, type AppRole } from "../db/schema";
import { hashToken, newToken } from "./tokens";

export const SESSION_COOKIE = "epn_session";
const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  mustResetPassword: boolean;
  roles: AppRole[];
}

function cookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: process.env["NODE_ENV"] === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

export async function startSession(db: DB, userId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.insert(sessions).values({ id: hashToken(token), user_id: userId, expires_at: expiresAt });
  await db.update(users).set({ last_sign_in_at: new Date() }).where(eq(users.id, userId));
  setCookie(SESSION_COOKIE, token, cookieOptions(expiresAt));
  if (Math.random() < 0.05) await db.delete(sessions).where(lt(sessions.expires_at, new Date()));
}

export async function endSession(db: DB) {
  const token = getCookie(SESSION_COOKIE);
  if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  deleteCookie(SESSION_COOKIE, { path: "/" });
}

export async function endAllSessions(db: DB, userId: string) {
  await db.delete(sessions).where(eq(sessions.user_id, userId));
}

export async function loadUser(db: DB, userId: string): Promise<SessionUser | null> {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) return null;
  const roles = await db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.user_id, userId));
  return {
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    mustResetPassword: u.must_reset_password,
    roles: roles.map((r) => r.role),
  };
}

export async function currentUser(db: DB): Promise<SessionUser | null> {
  const token = getCookie(SESSION_COOKIE);
  if (!token) return null;
  const [s] = await db
    .select({ userId: sessions.user_id })
    .from(sessions)
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expires_at, new Date())));
  if (!s) return null;
  return loadUser(db, s.userId);
}
