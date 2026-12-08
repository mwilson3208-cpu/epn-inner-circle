// Database tests: run against a real, empty MySQL/MariaDB database.
//   TEST_DATABASE_URL=mysql://user:pass@127.0.0.1:3306/epn_test bun run test:db
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.db.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
  },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
