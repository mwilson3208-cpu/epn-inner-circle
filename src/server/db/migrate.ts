// Applies pending migrations from ./migrations once per server start.
// A MySQL named lock keeps two app processes from migrating at the same time.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { databaseUrl } from "./index";

let migrated: Promise<void> | undefined;

function migrationsFolder(): string {
  const candidates = [
    process.env["MIGRATIONS_DIR"],
    // next to the built server: .output/server/index.mjs -> .output/migrations
    process.argv[1] ? path.resolve(path.dirname(process.argv[1]), "..", "migrations") : undefined,
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations"),
    path.resolve(process.cwd(), ".output", "migrations"),
    path.resolve(process.cwd(), "migrations"),
    path.resolve(process.cwd(), "..", "migrations"),
  ].filter((p): p is string => !!p);
  const found = candidates.find((p) => existsSync(path.join(p, "meta", "_journal.json")));
  if (!found) throw new Error(`Database migrations folder not found (looked in ${candidates.join(", ")})`);
  return found;
}

export async function runMigrations(url = databaseUrl()): Promise<void> {
  const conn = await mysql.createConnection({ uri: url, timezone: "Z", multipleStatements: false });
  try {
    const [rows] = await conn.query("SELECT GET_LOCK('epn_migrations', 60) AS got");
    if ((rows as Array<{ got: number }>)[0]?.got !== 1) throw new Error("Could not get the migration lock");
    try {
      await migrate(drizzle(conn), { migrationsFolder: migrationsFolder() });
    } finally {
      await conn.query("SELECT RELEASE_LOCK('epn_migrations')");
    }
  } finally {
    await conn.end();
  }
}

export function ensureMigrated(): Promise<void> {
  if (process.env["SKIP_MIGRATIONS"] === "1") return Promise.resolve();
  migrated ??= runMigrations().catch((err) => {
    migrated = undefined; // retry on the next request
    throw err;
  });
  return migrated;
}
