// Server-only database access. Never import this from browser code.
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

export type DB = MySql2Database<typeof schema>;
// A transaction handle has the same query API as the database.
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

let pool: mysql.Pool | undefined;
let db: DB | undefined;

export function databaseUrl(): string {
  const url = process.env["DATABASE_URL"];
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add it in Hostinger under Websites > Node.js > Environment variables.",
    );
  }
  return url;
}

export function getPool(): mysql.Pool {
  if (!pool) {
    pool = mysql.createPool({
      uri: databaseUrl(),
      connectionLimit: 5,
      timezone: "Z",
      supportBigNumbers: true,
    });
  }
  return pool;
}

export function getDb(): DB {
  if (!db) db = drizzle(getPool(), { schema, mode: "default" });
  return db;
}

/** Test helper: close the pool so a test process can exit. */
export async function closeDb() {
  await pool?.end();
  pool = undefined;
  db = undefined;
}
