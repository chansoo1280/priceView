import assert from "node:assert/strict";
import { test } from "node:test";
import {
  markStage,
  endStage,
  addCounter,
  incrementCounter,
  getAllTelemetry,
  resetTelemetry,
  incrementApiFetchCounter,
  getApiFetchTelemetry,
  mergeTelemetry,
  createTelemetryContext,
} from "../src/telemetry.ts";

test("telemetry: markStage/endStage records timing and counters", () => {
  const start = Date.now();
  markStage("clean", { rows_input: 100 });
  // Small delay to ensure measurable duration
  const end = Date.now();
  addCounter("rows_kept", 95);
  const telemetry = endStage();

  assert.ok(telemetry.started_at);
  assert.ok(telemetry.finished_at);
  assert.ok(telemetry.duration_ms >= 0);
  assert.equal(telemetry.rows_input, 100);
  assert.equal(telemetry.rows_kept, 95);
});

test("telemetry: throws if starting stage before ending previous", () => {
  markStage("clean");
  assert.throws(() => markStage("resolve"), /not ended/);
});

test("telemetry: throws if ending with no running stage", () => {
  resetTelemetry(); // Ensure clean state
  assert.throws(() => endStage(), /No running stage/);
});

test("telemetry: incrementCounter increments counter in running stage", () => {
  markStage("clean");
  incrementCounter("duplicates_removed");
  incrementCounter("duplicates_removed", 3);
  const telemetry = endStage();
  assert.equal(telemetry.duplicates_removed, 4);
});

test("telemetry: incrementCounter does nothing if no stage running", () => {
  incrementCounter("test");
  // Should not throw
  assert.ok(true);
});

test("telemetry: getAllTelemetry returns all completed stages", () => {
  markStage("clean", { rows_input: 100 });
  endStage();
  markStage("resolve");
  endStage();

  const all = getAllTelemetry() as Record<string, { rows_input?: number }>;
  assert.ok(all.clean);
  assert.ok(all.resolve);
  assert.equal(all.clean!.rows_input, 100);
});

test("telemetry: getAllTelemetry includes api_fetch when counters exist", () => {
  incrementApiFetchCounter("requests_total", 5);
  incrementApiFetchCounter("rows_fetched", 1000);

  const all = getAllTelemetry() as Record<string, { requests_total?: number; rows_fetched?: number }>;
  assert.ok(all.api_fetch);
  assert.equal(all.api_fetch!.requests_total, 5);
  assert.equal(all.api_fetch!.rows_fetched, 1000);
});

test("telemetry: getAllTelemetry excludes api_fetch when no counters", () => {
  resetTelemetry();
  const all = getAllTelemetry();
  assert.equal(all.api_fetch, undefined);
});

test("telemetry: resetTelemetry clears all stages and api counters", () => {
  markStage("clean");
  endStage();
  incrementApiFetchCounter("requests_total", 1);

  resetTelemetry();

  const all = getAllTelemetry();
  assert.equal(all.clean, undefined);
  assert.equal(all.api_fetch, undefined);
});

test("telemetry: mergeTelemetry shallow merges stage objects", () => {
  const existing = {
    clean: { started_at: "2024-01-01T00:00:00.000Z", finished_at: "2024-01-01T00:00:01.000Z", duration_ms: 1000, rows_input: 100 },
    resolve: { started_at: "2024-01-01T00:00:01.000Z", finished_at: "2024-01-01T00:00:02.000Z", duration_ms: 1000, market: { exact: 10, by_number: 1, new: 0, manual: 0 } },
  };
  const update = {
    clean: { rows_kept: 95, rejected: { bad_price: 2 } },
    validate: { pre_store: { checks_run: 4, checks_passed: 4, duration_ms: 50 } },
  };

  const merged = mergeTelemetry(existing, update);

  assert.deepEqual(merged.clean, {
    started_at: "2024-01-01T00:00:00.000Z",
    finished_at: "2024-01-01T00:00:01.000Z",
    duration_ms: 1000,
    rows_input: 100,
    rows_kept: 95,
    rejected: { bad_price: 2 },
  });
  assert.deepEqual(merged.resolve, existing.resolve);
  assert.deepEqual(merged.validate, update.validate);
});

test("telemetry: mergeTelemetry replaces non-object values", () => {
  const existing = { clean: { duration_ms: 100 } };
  const update = { clean: "new-value" };
  const merged = mergeTelemetry(existing, update);
  assert.equal(merged.clean, "new-value");
});

test("telemetry: createTelemetryContext provides isolated telemetry state", () => {
  const ctx = createTelemetryContext();
  ctx.markStage("clean", { rows_input: 100 });
  ctx.endStage();

  const all = ctx.getAll() as Record<string, { rows_input?: number }>;
  assert.ok(all.clean);
  assert.equal(all.clean!.rows_input, 100);
});

test("telemetry: createTelemetryContext is independent of module-level state", () => {
  const ctx = createTelemetryContext();
  ctx.markStage("clean");
  ctx.endStage();

  // Module-level state should be empty
  const moduleAll = getAllTelemetry();
  assert.equal(moduleAll.clean, undefined);

  // Context state should have the stage
  const ctxAll = ctx.getAll();
  assert.ok(ctxAll.clean);
});

test("telemetry: createTelemetryContext tracks api counters separately", () => {
  const ctx = createTelemetryContext();
  ctx.incrementApiCounter("requests_total", 3);
  ctx.incrementApiCounter("rows_fetched", 500);

  const all = ctx.getAll() as Record<string, { requests_total?: number; rows_fetched?: number }>;
  assert.ok(all.api_fetch);
  assert.equal(all.api_fetch!.requests_total, 3);
  assert.equal(all.api_fetch!.rows_fetched, 500);
});

test("telemetry: createTelemetryContext resets independently", () => {
  const ctx = createTelemetryContext();
  ctx.markStage("clean");
  ctx.endStage();
  ctx.reset();

  const all = ctx.getAll();
  assert.equal(all.clean, undefined);
});