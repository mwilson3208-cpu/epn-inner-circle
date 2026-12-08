// Server function middleware: loads the signed-in user from the session cookie.
import { createMiddleware } from "@tanstack/react-start";

export const withUser = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const { ensureMigrated } = await import("@/server/db/migrate");
  const { getDb } = await import("@/server/db");
  const { currentUser } = await import("@/server/auth/session");
  const { checkMailOnce } = await import("@/server/mail");
  await ensureMigrated();
  checkMailOnce();
  const db = getDb();
  const user = await currentUser(db);
  return next({ context: { db, user } });
});

export const requireUser = createMiddleware({ type: "function" })
  .middleware([withUser])
  .server(async ({ next, context }) => {
    if (!context.user) throw new Error("Please sign in again.");
    return next({ context: { db: context.db, user: context.user } });
  });
