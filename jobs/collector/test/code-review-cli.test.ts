import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

type Snapshot = {
  scenario: string;
  connectionAttempts: number;
  mutations: { op: string; table: string }[];
  runs: {id: number; status: string; stageTelemetry?: Record<string, unknown>}[];
  logs: string[];
  fetchAttempts: number;
};
const fixture = fileURLToPath(new URL("./fixtures/code-review-cli.mjs", import.meta.url));

function run(scenario: string, ...args: string[]) {
  // Deliberately construct a clean environment instead of inheriting any local
  // DB credentials. Even missing mocks cannot resolve a real production target.
  const result = spawnSync(process.execPath,
    ["--experimental-test-module-mocks", "--experimental-transform-types", fixture, scenario, ...args], {
      encoding: "utf8", timeout: 20_000, env: {
        ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
        ...(process.env.PATH ? { PATH: process.env.PATH } : {}),
        DATABASE_URL: "postgresql://fixture:fixture@127.0.0.1:1/review_fake",
        API_KEY: "test-fixture", TZ: "UTC",
      },
    });
  assert.equal(result.error, undefined, "harness process error");
  const line = result.stdout.split(/\r?\n/).find((l) => l.startsWith("CODE_REVIEW_RESULT "));
  assert.ok(line, "No fixture result: " + result.stderr + "\n" + result.stdout);
  const state = JSON.parse(line.slice("CODE_REVIEW_RESULT ".length)) as Snapshot;
  assert.equal(state.scenario, scenario);
  assert.doesNotMatch(result.stderr + result.stdout, /FIXTURE_UNHANDLED_SQL|ERR_MODULE_NOT_FOUND|ERR_UNKNOWN_FILE_EXTENSION|ECONNREFUSED|Unexpected select|AssertionError/);
  return { status: result.status, state, output: result.stdout + result.stderr };
}

const weekly = ["weekly", "--weeks", "1", "--district", "마포구"];

test("control: actual weekly CLI dry-run uses fixture API and performs no database mutation", () => {
  const { status, state } = run("control", ...weekly, "--dry-run");
  assert.equal(status, 0);
  assert.equal(state.fetchAttempts, 1);
  assert.equal(state.connectionAttempts, 0);
  assert.deepEqual(state.mutations, []);
});

test("control: normal weekly uses synthetic database and finalizes a successful collection", () => {
  const { status, state } = run("control", ...weekly);
  assert.equal(status, 0);
  assert.equal(state.fetchAttempts, 1);
  assert.equal(state.runs[0]?.status, "succeeded");
  assert.ok(state.mutations.some((m) => m.table === "prices"));
});

test("review 01a: prune --dry-run must reject or perform zero database writes", () => {
  const { state } = run("dry-prune", "prune", "--dry-run");
  assert.deepEqual(state.mutations, [], "dry-run must not issue DELETE");
});

test("review 01b: validate --dry-run must reject or perform zero database writes", () => {
  const { state } = run("dry-validate", "validate", "--run-id", "10", "--dry-run");
  assert.deepEqual(state.mutations, [], "dry-run must not UPDATE import_runs");
});

test("review 02: failure after storing must not leave the entire collection counted as succeeded", () => {
  const { status, state, output } = run("late-failure", ...weekly);
  assert.equal(status, 1);
  assert.match(output, /FIXTURE_POST_STORE_HISTORY_FAILED/);
  assert.ok(state.mutations.some((m) => m.table === "prices"), "fixture reached actual price upsert");
  assert.equal(state.runs.length, 1);
  assert.equal(state.runs[0]?.status, "failed", "batch belongs to failed collection");
});

test("review 03a: weekly scoped to a district must not be blocked by totals from wider historical scope", () => {
  const { status, state, output } = run("scope", ...weekly);
  assert.equal(state.fetchAttempts, 1);
  assert.equal(status, 0, "no comparable historical total: " + output);
});

test("review 03b: explicit run-id revalidates that collection, not another on the same KST day", () => {
  const { status, state } = run("validate-same-day", "validate", "--run-id", "10", "--json");
  assert.equal(status, 0);
  const report = state.logs.map((line) => {
    try { return JSON.parse(line) as { kind?: string; runs?: number[] }; } catch { return null; }
  }).find((row) => row?.kind === "api_weekly" && row.runs);
  assert.ok(report, "actual CLI emitted revalidation result");
  assert.deepEqual(report.runs, [10, 10]);
});

test("review 04a: persisted API telemetry counts every attempt, HTTP error, fetched row and district", () => {
  const { status, state } = run("telemetry", ...weekly);
  assert.equal(status, 0);
  assert.equal(state.fetchAttempts, 2, "one failed and one successful actual fetch");
  const actual = state.runs[0]?.stageTelemetry?.api_fetch as Record<string, unknown> | undefined;
  assert.ok(actual, "persisted real collector telemetry");
  assert.deepEqual({
    requests_total: actual.requests_total, retries_total: actual.retries_total,
    http_errors: actual.http_errors, rows_fetched: actual.rows_fetched,
    districts_processed: actual.districts_processed,
  }, { requests_total: 2, retries_total: 1, http_errors: 1, rows_fetched: 1, districts_processed: 1 });
});

test("review 04b: successful API request log includes response status, latency, rows and total", () => {
  const { status, state } = run("telemetry", ...weekly);
  assert.equal(status, 0);
  const event = state.logs.map((line) => {
    try { return JSON.parse(line) as Record<string, unknown>; } catch { return null; }
  }).find((row) => row?.stage === "api_fetch" && row.attempt === 2);
  assert.ok(event, "actual API success log");
  assert.deepEqual({ http_status: event.http_status, latency_type: typeof event.latency_ms,
    rows_returned: event.rows_returned, total_count: event.total_count },
    { http_status: 200, latency_type: "number", rows_returned: 1, total_count: 1 });
});

test("review 04c: executed pipeline stages persist start/end/duration telemetry (FR-01/02)", () => {
  const { status, state } = run("control", ...weekly);
  assert.equal(status, 0);
  const actual = state.runs[0]?.stageTelemetry;
  assert.ok(actual);
  // CPI is optional and not attempted with the intentionally missing key.
  const required = ["clean", "resolve", "store", "aggregate", "prune"];
  const recorded = required.filter((key) => {
    const stage = actual[key] as Record<string, unknown> | undefined;
    return stage && typeof stage.started_at === "string" && typeof stage.finished_at === "string" &&
      Number.isFinite(stage.duration_ms);
  });
  assert.deepEqual(recorded, required, "all executed pipeline stages must be recorded with timing");
});
