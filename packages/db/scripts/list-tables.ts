// Prints the tables in the public schema with row counts. Usage: pnpm --filter @priceview/db tables
import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

config({ path: new URL("../../../.env", import.meta.url), quiet: true });
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (repo-root .env)");
const sql = neon(process.env.DATABASE_URL);

const tables = (await sql`
  select table_name from information_schema.tables
  where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`) as { table_name: string }[];
for (const { table_name } of tables) {
  const [row] = (await sql.query(`select count(*)::int as n from "${table_name}"`)) as { n: number }[];
  console.log(`${table_name.padEnd(24)} ${row?.n ?? "?"} rows`);
}
const [ver] = (await sql`select version()`) as { version: string }[];
console.log(ver?.version);
