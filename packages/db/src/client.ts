import { neon, Pool } from "@neondatabase/serverless";
import { drizzle as drizzleHttp } from "drizzle-orm/neon-http";
import { drizzle as drizzlePool } from "drizzle-orm/neon-serverless";
import * as schema from "./schema.ts";

function requireUrl(url?: string): string {
  const value = url ?? process.env.DATABASE_URL;
  if (!value) throw new Error("DATABASE_URL is not set");
  return value;
}

/** One-shot HTTP queries. For the web app (Vercel functions, build-time static generation). */
export function createHttpDb(url?: string) {
  return drizzleHttp({ client: neon(requireUrl(url)), schema });
}

/**
 * WebSocket pool with real transactions. For the collector (GitHub Actions, local scripts).
 * Call `close()` when done so the process can exit.
 */
export function createPoolDb(url?: string) {
  const pool = new Pool({ connectionString: requireUrl(url) });
  const db = drizzlePool({ client: pool, schema });
  return { db, close: () => pool.end() };
}

export type HttpDb = ReturnType<typeof createHttpDb>;
export type PoolDb = ReturnType<typeof createPoolDb>["db"];
