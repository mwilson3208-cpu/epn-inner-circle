import { defineConfig } from "drizzle-kit";

// MySQL / MariaDB on Hostinger. Migrations in ./migrations are applied automatically
// when the server starts (see src/server/db/migrate.ts).
export default defineConfig({
  dialect: "mysql",
  schema: "./src/server/db/schema.ts",
  out: "./migrations",
  dbCredentials: {
    url: process.env["DATABASE_URL"] ?? "",
  },
});
