// Run the real CLI in a fresh process; all external I/O is replaced by test fixtures.
// No external credentials, real database, API requests, or deployment.
import assert from "node:assert/strict";
import { mock } from "node:test";
import { PgDialect } from "drizzle-orm/pg-core";
import { getTableName } from "drizzle-orm";
import * as schema from "@priceview/db/schema";

const [scenario, ...argv] = process.argv.slice(2);
assert.ok(scenario);
const dbUrl = "postgresql://fixture:fixture@127.0.0.1:1/review_fake";
assert.equal(process.env.DATABASE_URL, dbUrl);
assert.equal(process.env.API_KEY, "test-fixture");
assert.equal(process.env.KOSIS_API_KEY, undefined);

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-23T00:00:00Z") });
const dialect = new PgDialect();
const mutations = [];
const runs = new Map();
const logs = [];
let connectionAttempts = 0;
let fetchAttempts = 0;
const fixtureRows = [
  { SN: "1", MRKT_MART_NO: "7", MRKT_MART_NM: "망원시장",
    MRKT_TYPE_SE_NM: "전통시장", SGG_NM: "마포구", ITEM_NO: "21",
    ITEM_NAME: "배추", UNIT: "1포기", PRC: "3500", YM: "2026-12", CHCK_YMD: "2026-12-22" },
];

// External APIs are replaced before importing CLI or any code that uses fetch.
globalThis.fetch = async (input) => {
  const url = new URL(typeof input === "string" ? input : input.url ?? String(input));
  assert.equal(url.hostname, "openapi.seoul.go.kr");
  assert.ok(url.pathname.startsWith("/test-fixture/json/ListNecessariesPricesService/"));
  fetchAttempts++;
  if (scenario === "telemetry" && fetchAttempts === 1) return new Response("", { status: 503 });
  return Response.json({ ListNecessariesPricesService: {
    RESULT: { CODE: "INFO-000", MESSAGE: "fixture" }, list_total_count: fixtureRows.length, row: fixtureRows,
  } });
};

const dimensions = {
  districts: [{ id: 1, name: "마포구" }],
  market_types: [{ id: 1, name: "전통시장" }],
  markets: [{ id: 7, name: "망원시장", districtId: 1 }],
  market_aliases: [{ sourceNo: "7", sourceName: "망원시장", marketId: 7 }],
  items: [{ id: 21, name: "배추" }],
  item_aliases: [{ sourceNo: "21", sourceName: "배추", itemId: 21 }],
};
const historical = ["2026-12-02", "2026-12-09", "2026-12-16"].flatMap((day, i) =>
  ["마포구", "종로구"].map((district, j) => ({
    id: i * 2 + j + 1, day, district, rows_read: 100, rows_upserted: 100, rows_rejected: 0, resolve: null,
    kind: "api_weekly", detail: "api 2026-12 " + district,
    stage_telemetry: { collection: { kind: "api_weekly", months: ["2026-12"], districts: 2, batches: 2 } },
  })),
);
const manualRuns = [
  { id: 10, day: "2026-12-23", kind: "api_weekly", district: "마포구", rows_read: 3, rows_upserted: 3, rows_rejected: 0, resolve: null,
    stage_telemetry: { collection: { kind: "api_weekly", districts: 1, batches: 1, months: ["2026-12"] } } },
  { id: 11, day: "2026-12-23", kind: "api_weekly", district: "종로구", rows_read: 7, rows_upserted: 7, rows_rejected: 0, resolve: null,
    stage_telemetry: { collection: { kind: "api_weekly", districts: 1, batches: 1, months: ["2026-12"] } } },
];
for (const row of manualRuns) if (scenario === "validate-same-day" || scenario === "dry-validate") {
  runs.set(row.id, { id: row.id, kind: row.kind, status: "succeeded", stageTelemetry: row.stage_telemetry });
}

let nextId = 1000;
const fakeDb = {
  select() {
    return { from(table) {
      const name = getTableName(table);
      assert.ok(Object.hasOwn(dimensions, name), "Unexpected select " + name);
      return Promise.resolve(dimensions[name]);
    } };
  },
  insert(table) {
    const name = getTableName(table);
    return { values(values) {
      mutations.push({ op: "insert", table: name, count: Array.isArray(values) ? values.length : 1 });
      if (name === "import_runs") {
        const id = nextId++;
        runs.set(id, { id, status: "running", ...values });
        return { returning: async () => [{ id }] };
      }
      return { onConflictDoUpdate: async () => {}, onConflictDoNothing: async () => {} };
    } };
  },
  update(table) {
    const name = getTableName(table);
    return { set(fields) { return { async where(condition) {
      const { params } = dialect.sqlToQuery(condition);
      const ids = params.filter((x) => typeof x === "number");
      mutations.push({ op: "update", table: name, ids });
      if (name === "import_runs") for (const id of ids) {
        if (runs.has(id)) Object.assign(runs.get(id), fields);
      }
    } }; } };
  },
  async execute(query) {
    const { sql, params } = dialect.sqlToQuery(query);
    const q = sql.toLowerCase().replace(/\s+/g, " ").trim();
    if (/^(insert|update|delete)\b/.test(q) || q.includes("update prices p")) {
      const table = /(?:insert into|delete from|update)\s+([\w.]+)/.exec(q)?.[1];
      mutations.push({ op: "sql-write", table: table ?? "prices", sql: q });
    }
    if (q.includes("from import_runs") && q.includes("started_at > now()")) {
      if (scenario === "late-failure") throw new Error("FIXTURE_POST_STORE_HISTORY_FAILED");
      // The source SQL currently filters kind, status, age, beforeId, but not
      // requested district set or period. Return all matching realistic rows.
      return { rows: scenario === "scope" ? historical : [] };
    }
    if (q.includes("from import_runs") && q.includes("order by id desc limit 1")) {
      const id = params.find((p) => typeof p === "number") ?? manualRuns.at(-1).id;
      return { rows: manualRuns.filter((r) => r.id === id) };
    }
    if (q.includes("from import_runs") && q.includes("split_part(detail")) return { rows: manualRuns };
    if (q.includes("max(survey_date)")) return { rows: [{ d: "2026-12-22" }] };
    if (q.includes("select not exists")) return { rows: [{ pruned: true }] };
    if (q.includes("count(*) as c from agg_monthly_prices")) return { rows: [{ c: "100" }] };
    if (q.includes("avg(sample_count)")) return { rows: [{ avg_sample: "2" }] };
    if (/^(insert|update|delete)\b/.test(q) || q.includes("update prices p")) return { rows: [], rowCount: 0 };
    throw new Error("FIXTURE_UNHANDLED_SQL: " + q);
  },
  async transaction(fn) { return fn(fakeDb); },
};

// Mock only infrastructure (not product clean/resolve/store/validate/aggregate).
// Do not load the real client factory or dotenv configuration in this process.
mock.module("@priceview/db", { namedExports: {
  ...schema,
  createPoolDb(url) {
    assert.equal(url, dbUrl);
    connectionAttempts++;
    return { db: fakeDb, close: async () => {} };
  },
} });
mock.module("dotenv", { namedExports: { config: () => ({ parsed: {} }) } });

const realLog = console.log;
console.log = (...args) => {
  logs.push(args.map(String).join(" "));
  realLog(...args);
};
process.on("beforeExit", () => {
  realLog("CODE_REVIEW_RESULT " + JSON.stringify({ scenario, connectionAttempts, mutations,
    runs: [...runs.values()], logs, fetchAttempts }));
});
process.argv = [process.execPath, "fixture-cli.ts", ...argv];
await import("../../src/cli.ts");
