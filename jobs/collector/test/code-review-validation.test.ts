import assert from "node:assert/strict";
import { test } from "node:test";
import type { PoolDb } from "@priceview/db";
import { PgDialect } from "drizzle-orm/pg-core";
import { getTableName, type SQL } from "drizzle-orm";
import { cleanBatch, storeBatch } from "../src/pipeline.ts";
import type { Resolver } from "../src/load/resolve.ts";
import { validatePhase1, validatePhase3 } from "../src/validate.ts";

test("review 05a: fatal pre-store finding does not write prices or create canonical aliases", async () => {
  const batch = cleanBatch("fixture", [{
    marketNo: "7", marketName: "망원시장", itemNo: "21", itemName: "배추",
    surveyDate: "2026-12-20", price: "3500",
  }]);
  assert.equal(batch.rows.length, 1);
  // Fault injection after cleaning: a typed but invalid row crosses the independent
  // Phase 1 guard. FR-04/FR-10 require the failed batch not to write data.
  batch.rows[0]!.price = 0;
  batch.report.phase1 = validatePhase1(batch);
  assert.ok(batch.report.phase1.failures.some(f => f.check === "valid_price"));

  const dataWrites: string[] = [];
  const fakeDb = {
    insert(table: Parameters<typeof getTableName>[0]) {
      const name = getTableName(table);
      if (name !== "import_runs") dataWrites.push(name);
      return { values() {
        return { returning: async () => [{ id: 1 }], onConflictDoUpdate: async () => {} };
      } };
    },
    update() { return { set() { return { where: async () => {} }; } }; },
  } as unknown as PoolDb;
  const resolver = { async market() { dataWrites.push("market-resolution"); return 7; },
    async item() { dataWrites.push("item-resolution"); return 21; } } as unknown as Resolver;
  // A rejection is allowed, or a recorded skip. The guarantee is no data write.
  await storeBatch(fakeDb, resolver, "api_weekly", "api", batch).catch(() => undefined);
  assert.deepEqual(dataWrites, [], "fatal Phase 1 finding must precede all data writes");
});

test("review 05b: missing current-period aggregates must warn even with historical monthly aggregates", async () => {
  // FR-06: check expected periods in BOTH week/month aggregates. Fixture contains
  // one historical monthly row, no aggregates for the run on 2026-12-23.
  const dialect = new PgDialect();
  const months = [{ month: "2026-11-01", sample_count: 4 }];
  const weeks: { week: string; sample_count: number }[] = [];
  const fakeDb = {
    async execute(query: SQL) {
      const { sql, params } = dialect.sqlToQuery(query);
      const q = sql.toLowerCase().replace(/\s+/g, " ");
      if (q.includes("import_runs")) return { rows: [{
        id: 42, kind: "api_weekly", day: "2026-12-23", detail: "api 2026-12 마포구",
        started_at: "2026-12-23T00:00:00Z",
      }] };
      const data = q.includes("agg_weekly_prices") ? weeks : q.includes("agg_monthly_prices") ? months : null;
      assert.ok(data, "fixture supports aggregate count/average only: " + q);
      // A historical unscoped count and average are real positive values.
      // Period-scoped predicates for the run month/week would find nothing.
      const scoped = params.some(p => typeof p === "string" && p.startsWith("2026-12"));
      const rows = scoped ? [] : data;
      if (q.includes("avg(sample_count)")) return {
        rows: [{ avg_sample: rows.length ? rows.reduce((sum, r) => sum + r.sample_count, 0) / rows.length : null }],
      };
      assert.match(q, /count\(/, "unsupported aggregate query");
      return { rows: [{ c: rows.length }] };
    },
  } as unknown as PoolDb;
  const result = await validatePhase3(fakeDb, 42);
  assert.equal(result.passed, false, "historical aggregates cannot satisfy the current expected period");
});
