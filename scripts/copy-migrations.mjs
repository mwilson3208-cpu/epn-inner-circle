// Ship the database migrations next to the built server so it can apply them on start.
import { cpSync, existsSync } from "node:fs";
if (!existsSync(".output")) throw new Error("Run the build first");
cpSync("migrations", ".output/migrations", { recursive: true });
console.log("Copied migrations to .output/migrations");
