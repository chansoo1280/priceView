// Runs a .sql file in one transaction. Usage: pnpm --filter @priceview/db sql fixes/<file>.sql
import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { Pool } from "@neondatabase/serverless";

config({ path: new URL("../../../.env", import.meta.url), quiet: true });
const file = process.argv[2];
if (!file || !process.env.DATABASE_URL) throw new Error("usage: sql <file.sql> (DATABASE_URL required)");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();
try {
  await client.query("begin");
  const statements = readFileSync(file, "utf8")
    .split(/;\s*$/m)
    .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
    .filter(Boolean);
  for (const s of statements) {
    const res = await client.query(s);
    console.log(`${res.command} ${res.rowCount ?? ""}`);
  }
  await client.query("commit");
} catch (err) {
  await client.query("rollback");
  throw err;
} finally {
  client.release();
  await pool.end();
}
