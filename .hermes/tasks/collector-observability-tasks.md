# Collector Observability — Tasks Breakdown

**Spec**: `docs/specs/collector-observability/specification.md`
**Plan**: `docs/plans/2026-12-12_143000-collector-observability.md`
**Branch**: `feature/collector-observability-impl` (to be created from develop)

---

## Task Format

Each task: `T-XXX: [Phase] Description` — 2-5 min, single responsibility, testable.

**Acceptance Criteria (AC)** reference spec FR/NFR numbers.

---

## Phase P0-A: Telemetry Infrastructure (9 tasks)

### T-001: Add stageTelemetry column + completed_with_warnings enum
- **File**: `packages/db/src/schema.ts`
- **Action**: Add `stageTelemetry: jsonb("stage_telemetry")` to `importRuns`; extend `importStatus` enum with `completed_with_warnings`
- **AC**: `pnpm db:generate` creates migration with both changes
- **Depends on**: None

### T-002: Run migration
- **Command**: `pnpm db:migrate`
- **Verify**: `psql -c "\d import_runs"` shows `stage_telemetry jsonb` + updated enum
- **AC**: Column exists, enum has 3 values
- **Depends on**: T-001

### T-003: Create telemetry.ts helper
- **File**: `jobs/collector/src/telemetry.ts` (new)
- **Action**: Define `StageTelemetry` type, `createTelemetry()`, `markStage()`, `endStage()`, `mergeTelemetry()`
- **AC**: `pnpm typecheck` passes; exports all functions
- **Depends on**: T-002

### T-004: Unit test telemetry.ts
- **File**: `jobs/collector/test/telemetry.test.ts` (new)
- **Action**: Test stage timing, counter accumulation, JSONB merge
- **AC**: `pnpm test` → new tests pass
- **Depends on**: T-003

### T-005: Wrap cleanBatch with telemetry + Phase 1 hook
- **File**: `jobs/collector/src/pipeline.ts`
- **Action**: Add telemetry around `cleanBatch`; call `validatePhase1` inline; return telemetry in `CleanBatch`
- **AC**: Dry-run prints `clean` stage JSON + Phase 1 results
- **Depends on**: T-003

### T-006: Wrap Resolver with telemetry
- **File**: `jobs/collector/src/load/resolve.ts`
- **Action**: Wrap `Resolver.load()` and `market()`/`item()` calls; split `created.byNumber` into market/item; add `new` counts
- **AC**: `created` counters (market_exact/by_number/new, item_exact/by_number/new) appear in telemetry
- **Depends on**: T-003

### T-007: Wrap storeBatch with telemetry
- **File**: `jobs/collector/src/load/store.ts`
- **Action**: Wrap `storeBatch`; return `inserted`, `updated`, `duplicates_on_upsert`, `rejected_rows_stored`
- **AC**: Counts recorded in telemetry
- **Depends on**: T-003

### T-008: Wrap aggregate/prune/cpi_refresh with telemetry
- **File**: `jobs/collector/src/aggregate.ts`
- **Action**: Wrap `flagOutliers`, `recomputeAggregates`, `pruneRawPrices`, `pruneAggregates`, `refreshCpi`
- **AC**: Outlier/aggregate/prune/CPI counters recorded
- **Depends on**: T-003

### T-009: Wire root telemetry in cli.ts
- **File**: `jobs/collector/src/cli.ts`
- **Action**: Create root telemetry in `withDb`; pass through all stages; call `finishRun` with merged telemetry
- **AC**: `pnpm collect weekly --dry-run` prints all 7 stages with durations/counters
- **Depends on**: T-005, T-006, T-007, T-008

---

## Phase P0-B: Phase 1 (Pre-Store) Validation (4 tasks)

### T-010: Create validate.ts with Phase 1
- **File**: `jobs/collector/src/validate.ts` (new)
- **Action**: Export `validatePhase1(batch: CleanBatch): Phase1Result` — row-level checks
- **AC**: `pnpm typecheck` passes
- **Depends on**: T-003

### T-011: Implement 4 Phase 1 checks
- **File**: `jobs/collector/src/validate.ts`
- **Checks**: `required_fields`, `valid_date`, `valid_price`, `duplicate_conflict`
- **AC**: Each check unit test passes/fails correctly
- **Depends on**: T-010

### T-012: Integrate Phase 1 into pipeline.ts
- **File**: `jobs/collector/src/pipeline.ts`
- **Action**: Call `validatePhase1` in `cleanBatch`; fatal → reject batch; non-fatal → continue; include results in telemetry
- **AC**: Dry-run shows Phase 1 results in telemetry
- **Depends on**: T-005, T-010

### T-013: Unit test Phase 1 validation
- **File**: `jobs/collector/test/validate.test.ts` (new)
- **Action**: Test each check + integration flow
- **AC**: `pnpm test` → Phase 1 tests pass
- **Depends on**: T-011

---

## Phase P0-C: Phase 2 (Post-Store) Validation with Scope (6 tasks)

### T-014: Implement getComparisonRuns with scope filtering
- **File**: `jobs/collector/src/validate.ts`
- **Action**: `getComparisonRuns(db, run)` — filter by `kind`, `detail`, `district`, `period`; exact `detail` string match
- **AC**: Unit test: scope filtering works correctly
- **Depends on**: T-002 (schema)

### T-015: Implement rolling median helper
- **File**: `jobs/collector/src/validate.ts`
- **Action**: `rollingMedian(values, minHistory=3)` — returns `{ median, insufficientHistory }`
- **AC**: Unit test: median calc + insufficient history handling
- **Depends on**: T-014

### T-016: Implement 8 Phase 2 checks
- **File**: `jobs/collector/src/validate.ts`
- **Checks**: `district_zero_rows`, `district_drop`, `total_drop`, `stale_latest_survey`, `reject_ratio_spike`, `market_new_spike`, `item_new_spike`, `by_number_spike`
- **AC**: Each check unit test with mocked history
- **Depends on**: T-015

### T-017: Add validatePhase2 function
- **File**: `jobs/collector/src/validate.ts`
- **Action**: `validatePhase2(db, runId, telemetry)` — runs all checks, returns `{ passed, failures, warnings, checksRun }`
- **AC**: Unit test: full Phase 2 flow
- **Depends on**: T-016

### T-018: Wire Phase 2 into cli.ts finish()
- **File**: `jobs/collector/src/cli.ts`
- **Action**: After `storeBatch`, before `aggregate`; call `validatePhase2`; on fatal → set status=failed, skip aggregate/prune
- **AC**: Dry-run prints Phase 2; non-dry-run fatal → status=failed, aggregates skipped, raw prices retained
- **Depends on**: T-009, T-017

### T-019: Unit test Phase 2 integration
- **File**: `jobs/collector/test/validate.test.ts`
- **Action**: Test scope filtering, fatal/non-fatal paths, status updates
- **AC**: `pnpm test` → Phase 2 tests pass
- **Depends on**: T-018

---

## Phase P0-D: Phase 3 (Post-Aggregate) Validation (3 tasks)

### T-020: Implement validatePhase3
- **File**: `jobs/collector/src/validate.ts`
- **Action**: `validatePhase3(db, runId)` — `aggregate_row_count`, `aggregate_sample_count`
- **AC**: Unit test passes
- **Depends on**: T-008

### T-021: Wire Phase 3 after recomputeAggregates
- **File**: `jobs/collector/src/cli.ts`
- **Action**: Call `validatePhase3` after `recomputeAggregates`; include in telemetry
- **AC**: Dry-run shows Phase 3 results
- **Depends on**: T-020

### T-022: Update finishRun to write all 3 validation phases
- **File**: `jobs/collector/src/load/store.ts` + `cli.ts`
- **Action**: `stage_telemetry.validation` contains `pre_store`, `post_store`, `post_aggregate`
- **AC**: JSONB has all 3 phases
- **Depends on**: T-021

---

## Phase P0-E: CLI validate Command + Run Status (4 tasks)

### T-023: Add validate CLI command
- **File**: `jobs/collector/src/cli.ts`
- **Action**: Flags: `--run-id`, `--from`, `--to`, `--phase`; reads `import_runs`, re-runs Phase 2/3
- **AC**: `pnpm collect validate --help` shows usage
- **Depends on**: T-017, T-020

### T-024: Implement re-validation logic
- **File**: `jobs/collector/src/cli.ts`
- **Action**: Re-run Phase 2/3 with same scope; print failures JSON; exit code 0/1
- **AC**: `pnpm collect validate` on healthy run exits 0
- **Depends on**: T-023

### T-025: Update target run's validation on re-validation
- **File**: `jobs/collector/src/load/store.ts` + `cli.ts`
- **Action**: `UPDATE import_runs SET stage_telemetry = jsonb_set(...)` merge validation results
- **AC**: `stage_telemetry.validation` updated with re-check results
- **Depends on**: T-024

### T-026: Verify import_runs.status enum
- **File**: `packages/db/src/schema.ts` + migration
- **Action**: Ensure `completed_with_warnings` value exists in `importStatus` enum
- **AC**: Migration adds enum value; `pnpm db:migrate` succeeds
- **Depends on**: T-001

---

## Phase P0-F: Config & Dry-run (2 tasks)

### T-027: Env-configurable thresholds
- **File**: `jobs/collector/src/cli.ts` + `validate.ts`
- **Vars**: `VALIDATE_DISTRICT_DROP_PCT`, `VALIDATE_STALE_DAYS`, `VALIDATE_REJECT_RATIO_PCT`, `VALIDATE_HISTORY_RUNS`, `VALIDATE_MIN_HISTORY`
- **AC**: `VALIDATE_DISTRICT_DROP_PCT=30 pnpm collect validate` uses 30%
- **Depends on**: T-017

### T-028: Dry-run prints full telemetry (no DB write)
- **File**: `jobs/collector/src/cli.ts`
- **Action**: `withDb(null, null)` path prints all stages + 3 validation phases to console
- **AC**: `pnpm collect weekly --dry-run` exits 0, prints full JSON
- **Depends on**: T-009, T-012, T-018, T-021

---

## Phase P1-A: API Request Logging (3 tasks)

### T-029: Structured JSON logs in fetchJson (sanitized)
- **File**: `jobs/collector/src/sources/api.ts`
- **Action**: Per-request log: `stage`, `district`, `ym`, `page`, `http_status`, `latency_ms`, `attempt`, `rows_returned`, `total_count`; **no apiKey, no full URL**
- **AC**: `pnpm collect weekly --dry-run 2>&1 | grep '"stage":"api_fetch"'` shows lines
- **Depends on**: None

### T-030: Retry logging with retry_reason
- **File**: `jobs/collector/src/sources/api.ts`
- **Action**: On `attempt > 1`, include `retry_reason` (timeout/5xx/network)
- **AC**: Simulated timeout logs `attempt: 2, retry_reason: "timeout"`
- **Depends on**: T-029

### T-031: Aggregate counters to stage_telemetry.api_fetch
- **File**: `jobs/collector/src/sources/api.ts`
- **Action**: Count `requests_total`, `retries_total`, `rows_fetched`, `http_errors`, `districts_processed` per run
- **AC**: Dry-run telemetry shows api_fetch counters
- **Depends on**: T-029

---

## Phase P1-B: GitHub Actions (1 task)

### T-032: Verify CI has no separate validate step
- **File**: `.github/workflows/collect-weekly.yml`
- **Action**: Confirm `pnpm collect weekly` runs validation internally; failure → issue logic triggers
- **AC**: Workflow YAML valid; manual test: inject validation failure → issue created
- **Depends on**: T-018

---

## Phase P1-C: Trend Report (2 tasks)

### T-033: Add printTrendReport in report.ts
- **File**: `jobs/collector/src/report.ts`
- **Action**: `printTrendReport(db, weeks)` — stage duration trends, row count trends, reject ratio, mapping anomaly frequency
- **AC**: `pnpm collect report --trend --weeks 4` renders table
- **Depends on**: T-002

### T-034: Wire --trend flag in cli.ts
- **File**: `jobs/collector/src/cli.ts`
- **Action**: Parse `--trend` + `--weeks`; call `printTrendReport`
- **AC**: Help shows new flag; command works
- **Depends on**: T-033

---

## Summary

| Phase | Tasks | Est. Time |
|-------|-------|-----------|
| P0-A | 9 | ~30 min |
| P0-B | 4 | ~15 min |
| P0-C | 6 | ~25 min |
| P0-D | 3 | ~12 min |
| P0-E | 4 | ~15 min |
| P0-F | 2 | ~8 min |
| P1-A | 3 | ~12 min |
| P1-B | 1 | ~5 min |
| P1-C | 2 | ~8 min |
| **Total** | **34** | **~130 min** |

---

## Dependency Graph (Critical Path)

```
T-001 → T-002 → T-003 → T-004
                    ↓
         T-005/T-006/T-007/T-008 → T-009
                    ↓
         T-010 → T-011 → T-012 → T-013
                    ↓
         T-014 → T-015 → T-016 → T-017 → T-018 → T-019
                    ↓
         T-020 → T-021 → T-022
                    ↓
         T-023 → T-024 → T-025
                    ↓
         T-026 (parallel with T-001)
                    ↓
         T-027 → T-028
                    ↓
         T-029 → T-030 → T-031
                    ↓
         T-032 (verify only)
                    ↓
         T-033 → T-034
```

---

## Verification Checkpoints

| Checkpoint | Command | Expected |
|------------|---------|----------|
| P0-A done | `pnpm collect weekly --dry-run` | 7 stages printed |
| P0-B done | `pnpm test` | Phase 1 tests pass |
| P0-C done | `pnpm collect weekly --dry-run` | Phase 2 printed |
| P0-D done | `pnpm collect weekly --dry-run` | Phase 3 printed |
| P0-E done | `pnpm collect validate` | Exits 0 on healthy DB |
| P0-F done | `pnpm collect weekly --dry-run` | Full JSON, no DB write |
| P1-A done | `pnpm collect weekly --dry-run` | API fetch JSON lines in stdout |
| P1-C done | `pnpm collect report --trend --weeks 4` | Trend table rendered |
| **Final** | `pnpm test` `pnpm typecheck` | 50+ tests pass, 0 errors |