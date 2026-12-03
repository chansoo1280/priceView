import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// DATABASE_URL lives in the repo-root .env (never committed).
config({ path: "../../.env", quiet: true });

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set (repo-root .env)");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL },
  strict: true,
  verbose: true,
});
