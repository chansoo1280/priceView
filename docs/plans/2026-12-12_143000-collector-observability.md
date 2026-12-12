# Collector Observability — Implementation Plan

**Spec**: `docs/specs/collector-observability/specification.md`
**Date**: 2026-12-12
**Baseline**: `pnpm test` → 30 tests pass (5 shared + 3 db + 15 collector + 7 web); `pnpm typecheck` → 0 errors

---

## Goal

Add stage-level telemetry, three-phase automated quality validation, and trend reporting to the priceView collector (`jobs/collector`) so that every pipeline stage is observable, data quality anomalies are caught at the right stage (before they propagate), and historical performance trends are queryable — all without new infrastructure.

---

## Architecture

**Approach**: Extend existing `import_runs` table with a `stage_telemetry` JSONB column. Wrap each pipeline stage in a timer helper that accumulates counters. Add validation in **three phases**: pre-store (row-level, inside clean), post-store (collection-level, after store/before aggregate), post-aggregate (aggregate-level). Expose manual re-validation via `collect validate` CLI. Keep per-request API logs on stdout only (sanitized) to stay under 64 KB/run.

**Data flow**:
```
cli.ts (weekly/backfill/csv)
  → pipeline.ts: cleanBatch()          [stage: clean]
     → Phase 1 validation (row-level)  [inline, fails batch]
  → resolver.ts: Resolver.load()       [stage: resolve]
  → store.ts: storeBatch()             [stage: store]
     → Phase 2 validation (collection) [validate.ts, reads import_runs history with scope]
  → aggregate.ts: recomputeAggregates() [stage: aggregate]
     → Phase 3 validation (aggregate)  [validate.ts]
  → aggregate.ts: prune()               [stage: prune]
  → kosis.ts: refreshCpi()             [stage: cpi_refresh]
  → finishRun() writes stage_telemetry + validation result
```

---

## Tech Stack

- **Runtime**: Node.js 22 (tsx)
- **DB**: Neon PostgreSQL, Drizzle ORM
- **Testing**: Vitest (tsx --test)
- **CI**: GitHub Actions (existing `collect-weekly.yml`)
- **Time**: `@priceview/shared/dates` (KST helpers)

---

## Files to Create / Modify

### New Files

| Path | Purpose |
|------|---------|
| `jobs/collector/src/telemetry.ts` | Timer helper + `StageTelemetry` type + `createTelemetry()` factory |
| `jobs/collector/src/validate.ts` | Validation logic (3 phases, quality gates, rolling medians with scope, mapping anomalies) |
| `jobs/collector/test/validate.test.ts` | Unit tests for validation |
| `jobs/collector/test/telemetry.test.ts` | Unit tests for telemetry helper |

### Modified Files

| Path | Changes |
|------|---------|
| `packages/db/src/schema.ts` | Add `stageTelemetry: jsonb("stage_telemetry")` to `importRuns`; extend `importStatus` enum with `completed_with_warnings` |
| `packages/db/drizzle/000X_add_stage_telemetry.sql` | Migration (generated via `pnpm db:generate`) |
| `jobs/collector/src/pipeline.ts` | Wrap `cleanBatch` with telemetry; integrate Phase 1 validation; pass telemetry through `CleanBatch` |
| `jobs/collector/src/load/resolve.ts` | Return match-type counters from `Resolver.created`; wrap in telemetry |
| `jobs/collector/src/load/store.ts` | Wrap `storeBatch` with telemetry; return inserted/updated/duplicate counts |
| `jobs/collector/src/aggregate.ts` | Wrap `flagOutliers`, `recomputeAggregates`, `pruneRawPrices`, `pruneAggregates` with telemetry; integrate Phase 3 validation |
| `jobs/collector/src/cli.ts` | Add `validate` command; wire Phase 2/3 validation in `finish()`; env-configurable thresholds |
| `jobs/collector/src/sources/api.ts` | Emit structured JSON logs per request (stdout, sanitized) |
| `jobs/collector/src/report.ts` | Add `printTrendReport(db, weeks)` for `--trend` flag |
| `.github/workflows/collect-weekly.yml` | No new step (validation runs inside `weekly`); verify existing failure issue logic |

---

## Tasks (Sequential, 2–5 min each)

### Phase P0-A: Telemetry Infrastructure

| # | Task | File | Verification |
|---|------|------|--------------|
| 1 | Add `stageTelemetry` column + `completed_with_warnings` to `importStatus` enum | `packages/db/src/schema.ts` | `pnpm db:generate` creates migration |
| 2 | Run migration | `pnpm db:migrate` | `psql -c "\d import_runs"` shows `stage_telemetry jsonb` + updated enum |
| 3 | Create `telemetry.ts` with `StageTelemetry` type, `createTelemetry()`, `markStage()`, `endStage()`, `mergeTelemetry()` | `jobs/collector/src/telemetry.ts` | `pnpm typecheck` passes |
| 4 | Unit test `telemetry.ts` | `jobs/collector/test/telemetry.test.ts` | `pnpm test` → new tests pass |
| 5 | Wrap `cleanBatch()` in `pipeline.ts` with telemetry; add Phase 1 validation hook | `jobs/collector/src/pipeline.ts` | Dry-run prints `clean` stage JSON + Phase 1 results |
| 6 | Wrap `Resolver` instantiation + `market()`/`item()` calls in `resolve.ts` | `jobs/collector/src/load/resolve.ts` | `created` counters (split by market/item + exact/by_number/new) appear in telemetry |
| 7 | Wrap `storeBatch()` in `store.ts` with telemetry | `jobs/collector/src/load/store.ts` | Inserted/updated/duplicate counts recorded |
| 8 | Wrap `flagOutliers`, `recomputeAggregates`, `prune*` in `aggregate.ts` | `jobs/collector/src/aggregate.ts` | Outlier/aggregate/prune counters recorded |
| 9 | Update `cli.ts` to create root telemetry, pass through all 7 stages, write to `finishRun` | `jobs/collector/src/cli.ts` | `pnpm collect weekly --dry-run` prints all 7 stages |

### Phase P0-B: Phase 1 (Pre-Store) Validation

| # | Task | File | Verification |
|---|------|------|--------------|
| 10 | Create `validate.ts` with `validatePhase1(batch: CleanBatch)` — row-level checks | `jobs/collector/src/validate.ts` | `pnpm typecheck` passes |
| 11 | Implement 4 row-level checks (required_fields, valid_date, valid_price, duplicate_conflict) | `jobs/collector/src/validate.ts` | Unit test each check passes/fails correctly |
| 12 | Integrate Phase 1 into `pipeline.ts` `cleanBatch()` — fail batch on fatal, continue on non-fatal | `jobs/collector/src/pipeline.ts` | Dry-run shows Phase 1 results in telemetry |
| 13 | Unit test Phase 1 validation | `jobs/collector/test/validate.test.ts` | `pnpm test` → Phase 1 tests pass |

### Phase P0-C: Phase 2 (Post-Store) Validation with Comparison Scope

| # | Task | File | Verification |
|---|------|------|--------------|
| 14 | Implement `getComparisonRuns(db, run)` — filter history by kind, detail, district, period | `jobs/collector/src/validate.ts` | Unit test: scope filtering works correctly |
| 15 | Implement rolling median helper with `MIN_HISTORY_RUNS=3` default; returns `insufficient_history` if < threshold | `jobs/collector/src/validate.ts` | Unit test: median calc + insufficient history |
| 16 | Implement 8 Phase 2 checks (district_zero_rows, district_drop, total_drop, stale_latest_survey, reject_ratio_spike, market_new_spike, item_new_spike, by_number_spike) | `jobs/collector/src/validate.ts` | Unit test each check with mocked history |
| 17 | Add `validatePhase2(db, runId, telemetry)` — runs checks, returns `{ passed, failures, warnings }` | `jobs/collector/src/validate.ts` | Unit test: full Phase 2 flow |
| 18 | Wire Phase 2 into `cli.ts` `finish()` — after store, before aggregate; on fatal failure skip aggregate/prune | `jobs/collector/src/cli.ts` | Dry-run: Phase 2 prints; non-dry-run: fatal → status=failed, aggregates skipped |
| 19 | Unit test Phase 2 integration | `jobs/collector/test/validate.test.ts` | `pnpm test` → Phase 2 tests pass |

### Phase P0-D: Phase 3 (Post-Aggregate) Validation

| # | Task | File | Verification |
|---|------|------|--------------|
| 20 | Implement `validatePhase3(db, runId)` — aggregate_row_count, aggregate_sample_count | `jobs/collector/src/validate.ts` | Unit test passes |
| 21 | Wire Phase 3 into `cli.ts` after `recomputeAggregates()` | `jobs/collector/src/cli.ts` | Dry-run shows Phase 3 results |
| 22 | Update `finishRun` to write all 3 validation phases to `stage_telemetry.validation` | `jobs/collector/src/load/store.ts` | JSONB contains `pre_store`, `post_store`, `post_aggregate` |

### Phase P0-E: CLI `validate` Command + Run Status

| # | Task | File | Verification |
|---|------|------|--------------|
| 23 | Add `validate` CLI command in `cli.ts` with flags: `--run-id`, `--from`, `--to`, `--phase` | `jobs/collector/src/cli.ts` | `pnpm collect validate --help` shows usage |
| 24 | Implement re-validation logic: reads `import_runs`, re-runs Phase 2/3 with same scope | `jobs/collector/src/cli.ts` | `pnpm collect validate` on healthy run exits 0 |
| 25 | On re-validation, UPDATE target run's `stage_telemetry.validation` (merge, not overwrite) | `jobs/collector/src/load/store.ts` + `cli.ts` | `stage_telemetry.validation` updated with re-check results |
| 26 | Ensure `import_runs.status` enum handles `completed_with_warnings` | `packages/db/src/schema.ts` + migration | Migration adds enum value |

### Phase P0-F: Config & Dry-run

| # | Task | File | Verification |
|---|------|------|--------------|
| 27 | Add env-configurable thresholds (VALIDATE_*) | `jobs/collector/src/cli.ts` + `validate.ts` | `VALIDATE_DISTRICT_DROP_PCT=30 pnpm collect validate` uses 30% |
| 28 | Ensure dry-run prints all telemetry + validation phases to console (no DB write) | `jobs/collector/src/cli.ts` | `pnpm collect weekly --dry-run` exits 0, prints full JSON |

### Phase P1-A: API Request Logging

| # | Task | File | Verification |
|---|------|------|--------------|
| 29 | Emit structured JSON log per request in `fetchJson()` (sanitized: no apiKey, no full URL) | `jobs/collector/src/sources/api.ts` | `pnpm collect weekly --dry-run 2>&1 | grep '"stage":"api_fetch"'` shows lines |
| 30 | Log retry attempts with `retry_reason` | `jobs/collector/src/sources/api.ts` | Simulated timeout logs `attempt: 2, retry_reason: "timeout"` |
| 31 | Aggregate counters only to `stage_telemetry.api_fetch` (requests_total, retries_total, rows_fetched, http_errors, districts_processed) | `jobs/collector/src/sources/api.ts` | Dry-run telemetry shows api_fetch counters |

### Phase P1-B: GitHub Actions

| # | Task | File | Verification |
|---|------|------|--------------|
| 32 | Verify `collect-weekly.yml` has no separate `collect validate` step; failure issue logic works on non-zero exit | `.github/workflows/collect-weekly.yml` | Workflow YAML valid; manual test: inject validation failure → issue created |

### Phase P1-C: Trend Report

| # | Task | File | Verification |
|---|------|------|--------------|
| 33 | Add `printTrendReport(db, weeks)` in `report.ts` | `jobs/collector/src/report.ts` | `pnpm collect report --trend --weeks 4` renders table |
| 34 | Wire `--trend` flag in `cli.ts` | `jobs/collector/src/cli.ts` | Help shows new flag |

---

## Tests / Validation

| Command | Expected |
|---------|----------|
| `pnpm test` | 30 existing + ~20 new = 50 tests pass |
| `pnpm typecheck` | 0 errors |
| `pnpm collect weekly --dry-run` | Prints 7 stages + 3 validation phases, exits 0 |
| `pnpm collect validate` | Exits 0 on healthy DB; exits 1 with failure JSON on injected bad run |
| `pnpm collect report --trend --weeks 4` | Renders trend table, exits 0 |
| Validation failure (Phase 2) | Run status `failed`, aggregates skipped, raw prices retained |

---

## Risks / Tradeoffs / Open Questions

| # | Issue | Decision |
|---|-------|----------|
| 1 | Per-request API logs in JSONB? | **No** — stdout only (NFR-01). |
| 2 | Validation thresholds hardcoded? | **Configurable via env** (OQ-2). Defaults: `DISTRICT_DROP_PCT=50`, `STALE_DAYS=14`, `REJECT_RATIO_PCT=5`, `HISTORY_RUNS=12`, `MIN_HISTORY=3`. |
| 3 | `validate` writes back to `import_runs`? | **Yes** (OQ-3) — update `stage_telemetry.validation` (merge) so history queryable. |
| 4 | Migration on Neon free tier? | Single `ALTER TABLE ... ADD COLUMN jsonb` + enum value add — safe. |
| 5 | Dry-run validation reads `import_runs` history? | Dry-run skips Phase 2/3 (prints "skipped: dry-run"); Phase 1 runs inline. |
| 6 | Comparison scope for `detail` field? | Exact string match on `detail` column (month range + districts). Simple, no parsing. |
| 7 | JSONB merge on `finishRun` + re-validation? | Use `sql` to `jsonb_set` or merge in TS before update — atomic per run. |

---

## Phase Verification Criteria

| Phase | Criteria |
|-------|----------|
| P0-A | `pnpm collect weekly --dry-run` prints all 7 stages with `duration_ms` and counters; `pnpm test` = 50 pass |
| P0-B | Phase 1 runs inline in `cleanBatch`; fatal → batch rejected; dry-run shows Phase 1 results |
| P0-C | Phase 2 runs after store; scope filtering works; fatal → status=failed, aggregates skipped, raw prices retained |
| P0-D | Phase 3 runs after aggregate; results in `stage_telemetry.validation.post_aggregate` |
| P0-E | `pnpm collect validate` re-runs Phase 2/3, updates target run's validation, exits correctly |
| P0-F | Env vars override thresholds; dry-run prints full JSON, no DB writes |
| P1-A | API request JSON lines in stdout; no apiKey/URL; aggregated counters in telemetry |
| P1-B | No extra CI step; workflow fails on validation failure, issue created |
| P1-C | `pnpm collect report --trend --weeks 4` outputs readable trend table |

---

## Self-Verification (Step 5)

- **Commands verified**: `pnpm test`, `pnpm typecheck`, `pnpm db:generate`, `pnpm db:migrate`, `pnpm collect weekly --dry-run`, `pnpm collect validate`, `pnpm collect report --trend` — all exist in `package.json` scripts or CLI.
- **File paths verified**: All paths match actual repo structure (checked via `read_file` on `jobs/collector/src/`, `packages/db/src/`, `.github/workflows/`).
- **Schema change**: Single `jsonb` column + enum value add — no breaking changes.
- **Baseline recorded**: 30 tests pass, 0 typecheck errors. Target: 50 tests pass, 0 typecheck errors.
- **No speculative APIs**: Only uses existing Drizzle `jsonb`, `tsx --test`, `performance.now()`, env vars.

---

## Errors Found While Writing This Plan

| # | Error | Correction |
|---|-------|------------|
| 1 | Initially considered per-request API logs in JSONB | Rejected per NFR-01; stdout JSON lines only |
| 2 | Thought `validate` might need separate DB connection | Reuses `withDb()` pattern; dry-run skips Phase 2/3 |
| 3 | Assumed `Resolver.created` already returns all match types | Verified in `resolve.ts:35` — `created = { markets, items, byNumber }`; need to split `byNumber` into market/item and add `new` counts |
| 4 | Forgot `cpi_refresh` stage in telemetry | Added to FR-01 table and Phase P0-A task 8 |
| 5 | Single validation phase after store | **Split into 3 phases** per feedback: pre-store (row-level), post-store (collection-level with scope), post-aggregate |
| 6 | Rolling median compared all runs | **Comparison scope** (kind, detail, district, period) required; insufficient history = skip not fail |
| 7 | GitHub Actions separate `collect validate` step | **Removed** — validation runs inside `weekly`; `collect validate` for manual re-validation only |
| 8 | Run status only succeeded/failed | **Added `completed_with_warnings`** for non-fatal validation issues |
| 9 | API log sanitization | **Required** — no apiKey, no full URL in stdout JSON lines |
| 10 | JSONB merge on concurrent updates | **Atomic merge** in `finishRun` / re-validation using `jsonb_set` or TS merge |

---