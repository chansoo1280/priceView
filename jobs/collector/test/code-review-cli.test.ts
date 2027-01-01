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
  const { status, state } = run("dry-prune", "prune", "--dry-run");
  assert.equal(status, 1);
  assert.equal(state.connectionAttempts, 0);
  assert.deepEqual(state.mutations, [], "dry-run must not issue DELETE");
});

test("review 01b: validate --dry-run must reject or perform zero database writes", () => {
  const { status, state } = run("dry-validate", "validate", "--run-id", "10", "--dry-run");
  assert.equal(status, 1);
  assert.equal(state.connectionAttempts, 0);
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

test("aggregate --dry-run rejects before database connection", () => {
  const { status, state } = run("control", "aggregate", "--from", "2026-12", "--to", "2026-12", "--dry-run");
  assert.equal(status, 1);
  assert.equal(state.connectionAttempts, 0);
  assert.deepEqual(state.mutations, []);
});