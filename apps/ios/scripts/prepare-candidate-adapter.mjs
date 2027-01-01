// Only the disposable iOS candidate CI checkout gets this connection adapter.
// Real Next pages, Drizzle SQL compilation, routing and UI are unchanged.
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const fixtureURL = "postgresql://priceview_fixture@127.0.0.1:55436/priceview_ios_fixture";
export function verifyFixtureEnvironment(env) {
  if (env.PRICEVIEW_IOS_FIXTURE_DB !== "1" || env.DATABASE_URL !== fixtureURL) {
    throw new Error("Only the isolated loopback iOS candidate database is permitted");
  }
}

export function overlayClient(source) {
  const prefix = 'import { neon, Pool } from "@neondatabase/serverless";';
  const original = '  const pool = new Pool({ connectionString: requireUrl(url), max: 3, idleTimeoutMillis: 5_000, allowExitOnIdle: true });\n  return drizzlePool({ client: pool, schema });';
  if (source.split(prefix).length !== 2 || source.split(original).length !== 2) {
    throw new Error("Production DB client changed; review the test-only adapter before building");
  }
  return source.replace(prefix, prefix + '\nimport { Pool as FixturePool } from "pg";\nimport { PgDialect } from "drizzle-orm/pg-core";\nimport type { SQL } from "drizzle-orm";')
    .replace(original, '  const connectionString = requireUrl(url);\n' +
      '  if (process.env.PRICEVIEW_IOS_FIXTURE_DB !== "1" || connectionString !== ' + JSON.stringify(fixtureURL) + ') throw new Error("Isolated fixture database required");\n' +
      '  const pool = new FixturePool({ connectionString, max: 3, idleTimeoutMillis: 5_000, allowExitOnIdle: true });\n' +
      '  const dialect = new PgDialect();\n' +
      '  return { execute(query: SQL) { const compiled = dialect.sqlToQuery(query); return pool.query(compiled.sql, compiled.params); } };');
}

export function prepareCandidateAdapter(root, env = process.env) {
  verifyFixtureEnvironment(env);
  const db = join(root, "packages/db");
  const sourcePath = join(db, "src/client.ts");
  const fixture = join(root, "apps/ios/scripts/fixture-db/node_modules");
  const overlay = overlayClient(readFileSync(sourcePath, "utf8").replaceAll("\r\n", "\n"));
  // The fixture npm lock is separate from every production package and pnpm lockfile.
  // Do not override any real workspace dependency/link.
  const links = ["pg", "@types/pg"].map(name => ({ target: join(fixture, name), link: join(db, "node_modules", name) }));
  for (const { target, link } of links) {
    if (!existsSync(target) || existsSync(link)) throw new Error("Fixture dependency missing or unexpected workspace dependency: " + link);
  }
  for (const { target, link } of links) {
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(target, link, "junction");
  }
  writeFileSync(sourcePath, overlay);
  console.log("Installed isolated PostgreSQL adapter in disposable candidate checkout");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  prepareCandidateAdapter(resolve(dirname(fileURLToPath(import.meta.url)), "../../.."));
}
