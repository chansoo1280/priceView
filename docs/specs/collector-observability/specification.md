# Collector Observability Specification

## 1. Overview

This specification defines enhanced observability for the priceView data collector (`jobs/collector`). The goal is to gain visibility into **execution performance**, **data quality**, and **mapping integrity** at each stage of the collection pipeline, enabling rapid root-cause analysis when issues occur.

**Current state**: Basic run summaries (`import_runs`), rejected rows (`rejected_rows`), and a read-only `report` command exist. GitHub Actions alerts on job failure only.

**Desired state**: Structured, queryable telemetry at every pipeline stage with automated quality gates that surface anomalies (missing districts, stale data, mapping explosions) as GitHub issues — not just job failures.

---

## 2. Terminology

| Term | Meaning |
|------|---------|
| **Pipeline Stage** | A logical phase: `clean`, `resolve`, `store`, `validate`, `aggregate`, `prune`, `cpi_refresh` |
| **Quality Gate** | An automated check that fails the workflow if a metric crosses a threshold |
| **Resolver Match Type** | `exact` (name match), `by_number` (same sourceNo, different name), `new` (no match → created), `manual` (human-curated) |
| **Dry-run** | `--dry-run` flag: fetch/clean/validate only, no DB writes |
| **Validation Phase** | Three tiers: `pre_store` (row-level), `post_store` (collection-level), `post_aggregate` (aggregate-level) |
| **Comparison Scope** | Historical runs filtered by `kind`, `detail`, `district`, `period` for fair rolling median comparison |

---

## 3. Functional Requirements

### 3.1 Stage-Level Timing & Counters (P0)

**FR-01** Each pipeline stage SHALL record:
- `started_at` (ISO 8601)
- `finished_at` (ISO 8601)
- `duration_ms` (integer)
- Stage-specific counters (see table below)

| Stage | Counters |
|-------|----------|
| `clean` | `rows_input`, `rows_kept`, `rejected_by_reason`, `duplicates_removed`, `conflicts_resolved`, `market_names_filled` |
| `resolve` | `market_exact`, `market_by_number`, `market_new`, `item_exact`, `item_by_number`, `item_new`, `districts_created`, `market_types_created` |
| `store` | `inserted`, `updated`, `duplicates_on_upsert`, `rejected_rows_stored` |
| `validate` | `phase` (`pre_store`/`post_store`/`post_aggregate`), `checks_run`, `checks_passed`, `checks_failed`, `duration_ms` |
| `aggregate` | `months_recomputed`, `outliers_flagged`, `weekly_rows`, `monthly_rows` |
| `prune` | `raw_deleted`, `weekly_deleted`, `monthly_deleted` |
| `cpi_refresh` | `months_fetched`, `upserted`, `latest_month` |

**FR-02** Stage telemetry SHALL be persisted to `import_runs` as a JSONB column `stage_telemetry` (structure defined in §5.1).

**FR-03** On dry-run, stage telemetry SHALL be printed to console (JSON) but not persisted.

---

### 3.2 Collection Quality Validation — Three-Phase (P0)

Validation runs in **three distinct phases** with different scopes and failure handling:

#### Phase 1: Pre-Store Validation (Row-Level)
**FR-04** Runs **before** `storeBatch()`. Validates individual rows during cleaning.
Fails the batch immediately if violated (no partial write).

| Check | Description | Threshold |
|-------|-------------|-----------|
| `required_fields` | All required fields present per `REQUIRED_FIELDS` | `missing == 0` |
| `valid_date` | `surveyDate` parses to valid date in expected range | `bad_date == 0` |
| `valid_price` | `price` parses to positive integer | `bad_price == 0` |
| `duplicate_conflict` | Same (market, item, date) with different prices | `conflicts == 0` (conflicts counted, not fatal) |

#### Phase 2: Post-Store Validation (Collection-Level)
**FR-05** Runs **after** `storeBatch()` completes, **before** `aggregate`. Reads `import_runs` history filtered by **comparison scope** (§3.2.3).

**Blocking** checks (`district_zero_rows`, `total_drop`) fail the collection: raw prices remain in DB (for debugging) and aggregates are **skipped**. All other checks are **warnings only** (recorded in telemetry, run status `completed_with_warnings`, aggregation proceeds). See §13 C1.

| Check | Description | Threshold (configurable) |
|-------|-------------|--------------------------|
| `district_zero_rows` | Any district with 0 kept rows | `count == 0` |
| `district_drop` (warning) | District row count dropped vs. rolling median (same scope) | `< 50% of median` |
| `total_drop` | Total kept rows dropped vs. rolling median (same scope) | `< 70% of median` |
| `stale_latest_survey` (warning) | Max `survey_date` in `prices` older than threshold | `> 21 days` (KST) |
| `reject_ratio_spike` | Rejected rows / rows_read exceeds threshold | `> 5%` (configurable) |
| `market_new_spike` | `market_new` > 3× rolling median (same scope) | `> 3× median` |
| `item_new_spike` | `item_new` > 3× rolling median (same scope) | `> 3× median` |
| `by_number_spike` | `by_number` > 2× rolling median (same scope) | `> 2× median` |

#### Phase 3: Post-Aggregate Validation (Aggregate-Level)
**FR-06** Runs **after** `recomputeAggregates()`. Validates aggregate output sanity.

| Check | Description | Threshold |
|-------|-------------|-----------|
| `aggregate_row_count` | Weekly/monthly aggregate rows > 0 for expected periods | `count > 0` |
| `aggregate_sample_count` | Sample counts in aggregates match expectations | `> 0` |

#### 3.2.1 Comparison Scope for Rolling Medians
**FR-07** Historical runs for rolling median MUST be filtered by all of:
- `kind` (e.g., `api_weekly`, `api_backfill`, `csv`)
- `detail` (e.g., month range, district list, file name)
- `district` (for district-level checks: single district; for total: aggregated)
- `period` (survey month/week range)

Only runs with **identical scope** are comparable. If fewer than `MIN_HISTORY_RUNS` (default 3) matching runs exist, check is **skipped** with status `insufficient_history` (not a failure).

#### 3.2.2 Failure Handling & Run Status
**FR-08** `import_runs.status` SHALL have these values:
- `succeeded` — all phases passed
- `completed_with_warnings` — collection succeeded, validation had non-fatal warnings (e.g., `insufficient_history`)
- `failed` — collection error OR fatal validation failure (Phase 1/2)

**FR-09** On Phase 2 (post-store) **blocking** failure (`district_zero_rows`, `total_drop` only):
- Raw prices already written are **retained** (do not delete)
- `aggregate` and `prune` stages are **skipped**
- `stage_telemetry.validation` records `passed: false`, `failures: [...]`
- Workflow exits non-zero; GitHub Actions "주간 수집 실패" issue triggers

**FR-10** On Phase 1 (pre-store) failure:
- Batch is rejected; no DB write for that batch
- Collection continues with remaining batches
- If all batches fail → run status `failed`

---

### 3.3 Resolver Mapping Monitoring (P0)

**FR-11** Resolver match-type counters (`exact`, `by_number`, `new`, `manual` for markets & items) SHALL be included in `stage_telemetry.resolve`.

**FR-12** Mapping anomaly checks (`market_new_spike`, `item_new_spike`, `by_number_spike`) run in **Phase 2 validation** using comparison scope (§3.2.1).

---

### 3.4 API Request Observability (P1)

**FR-13** `api.ts` SHALL emit structured JSON logs per request to **stdout** (JSON lines):
```json
{
  "stage": "api_fetch",
  "district": "종로구",
  "ym": "2026-11",
  "page": 1,
  "http_status": 200,
  "latency_ms": 842,
  "attempt": 1,
  "rows_returned": 1000,
  "total_count": 3421
}
```

**FR-14** API logs SHALL **not** be stored in `stage_telemetry` (NFR-01). Only aggregated counters (`requests_total`, `retries_total`, `rows_fetched`, `http_errors`, `districts_processed`) go to DB.

**FR-15** Sensitive fields (`apiKey`, full URL) MUST NOT appear in logs. Log sanitization in `fetchJson()`.

**FR-16** Retry events (`attempt > 1`) SHALL include `retry_reason` (timeout, 5xx, network error).

---

### 3.5 GitHub Actions Quality Gate (P1)

**FR-17** `collect-weekly.yml` relies on **built-in validation** in `weekly` command (Phase 1+2 run inside collection). No separate `collect validate` step in CI.

**FR-18** If collection exits non-zero (validation failure or error), existing "주간 수집 실패" issue logic triggers.

**FR-19** `collect validate` CLI command exists for **manual/ad-hoc re-validation** of past runs (reads `import_runs`, re-runs Phase 2/3 checks). Not used in CI.

---

### 3.6 Historical Performance Trend (P1 — deferred, §13 C4)

**FR-20** `collect report --trend [--weeks N]` SHALL output:
- Stage duration trends (sparkline-style ASCII or table)
- Row count trends (total, per-district)
- Reject ratio trend
- Mapping anomaly frequency

**FR-21** Data source: `import_runs.stage_telemetry` (last N runs).

---

## 4. Non-Functional Requirements

| ID | Requirement |
|----|-------------|
| NFR-01 | Stage telemetry JSONB size ≤ 64 KB per run. Per-request API logs stdout only. |
| NFR-02 | Validation must complete in < 30 seconds on current data volume. |
| NFR-03 | Single migration file (`0005`): add `stage_telemetry jsonb` column and `completed_with_warnings` status value. |
| NFR-04 | Dry-run prints telemetry + validation to console; no DB writes. |
| NFR-05 | All new code covered by Vitest unit tests (≥ 80% lines). |
| NFR-06 | `finishRun()` and validation JSONB update use atomic merge (no overwrite race). |

---

## 5. Data Model Changes

### 5.1 `import_runs` table — add column

```sql
ALTER TABLE import_runs ADD COLUMN stage_telemetry jsonb;
```

### 5.2 `stage_telemetry` Structure

```json
{
  "clean": {
    "started_at": "2026-11-15T19:00:00.000Z",
    "finished_at": "2026-11-15T19:00:05.000Z",
    "duration_ms": 4500,
    "rows_input": 42341,
    "rows_kept": 40120,
    "rejected": { "bad_price": 12, "missing_date": 5, "bad_date": 3, "missing_market": 8, "missing_item": 4, "missing_price": 2 },
    "duplicates_removed": 1200,
    "conflicts_resolved": 15,
    "market_names_filled": 45
  },
  "resolve": {
    "started_at": "...",
    "finished_at": "...",
    "duration_ms": 12000,
    "market": { "exact": 180, "by_number": 2, "new": 1, "manual": 0 },
    "item": { "exact": 210, "by_number": 5, "new": 12, "manual": 0 },
    "districts_created": 0,
    "market_types_created": 0
  },
  "store": {
    "started_at": "...",
    "finished_at": "...",
    "duration_ms": 8500,
    "inserted": 2000,
    "updated": 38120,
    "duplicates_on_upsert": 2120,
    "rejected_rows_stored": 34
  },
  "validate": {
    "pre_store": { "checks_run": 4, "checks_passed": 4, "checks_failed": 0, "duration_ms": 120 },
    "post_store": {
      "checks_run": 8,
      "checks_passed": 7,
      "checks_failed": 1,
      "duration_ms": 2500,
      "failures": [
        { "check": "district_drop", "district": "강남구", "actual": 200, "median": 500, "threshold_pct": 50 }
      ]
    },
    "post_aggregate": { "checks_run": 2, "checks_passed": 2, "checks_failed": 0, "duration_ms": 150 }
  },
  "aggregate": { ... },
  "prune": { ... },
  "cpi_refresh": { ... }
}
```

### 5.3 Drizzle Schema Update

```typescript
// packages/db/src/schema.ts
export const importRuns = pgTable("import_runs", {
  // ... existing columns
  stageTelemetry: jsonb("stage_telemetry"),
});
```

Migration: `pnpm db:generate` → `pnpm db:migrate`.

---

## 6. CLI Changes

### 6.1 Built-in Validation (Inside `weekly`/`backfill-api`/`import-csv`)

No new flags. Validation runs automatically as part of collection:
- Phase 1: inside `cleanBatch` / before `storeBatch`
- Phase 2: after `storeBatch`, before `aggregate`
- Phase 3: after `recomputeAggregates`

### 6.2 New Command: `collect validate` (Manual Re-validation)

```bash
pnpm collect validate                    # validate last completed run (Phase 2+3)
pnpm collect validate --run-id 42        # validate specific run
pnpm collect validate --from 2026-10 --to 2026-11  # validate runs in range
pnpm collect validate --phase post_store # run only specific phase
```

**Behavior:**
- Reads `import_runs` (with `stage_telemetry`)
- Computes rolling medians from matching runs (same scope)
- Runs Phase 2 (+ Phase 3 if aggregates exist) checks
- Exit code 0 = all passed; 1 = validation failed (prints failures JSON)
- `--json` flag: machine-readable output
- **Updates** `stage_telemetry.validation` on target run(s) so history is queryable

### 6.3 Enhanced `collect report`

```bash
pnpm collect report --trend --weeks 12   # performance & quality trends
```

---

## 7. GitHub Actions Changes

### 7.1 `collect-weekly.yml` — No Additional Step

The existing collection step (`pnpm collect weekly`) already runs validation internally. Workflow fails on non-zero exit; issue logic triggers. **No separate `collect validate` step.**

---

## 8. Implementation Plan (Phased)

| Phase | Scope | Files Touched |
|-------|-------|---------------|
| **P0-A** | Stage telemetry infrastructure (timer helper, JSONB column, 7 stages) | `cli.ts`, `pipeline.ts`, `store.ts`, `aggregate.ts`, `schema.ts`, migration |
| **P0-B** | Phase 1 (pre-store) validation | `pipeline.ts` (integrate), `validate.ts` (new) |
| **P0-C** | Phase 2 (post-store) validation with comparison scope | `validate.ts`, `cli.ts` (wire in `finish()`) |
| **P0-D** | Phase 3 (post-aggregate) validation | `aggregate.ts`, `validate.ts` |
| **P0-E** | `collect validate` CLI command + run status enum update | `cli.ts`, `schema.ts` (status enum) |
| **P1-A** | API request structured logging (stdout, sanitized) | `api.ts` |
| ~~P1-B~~ | `report --trend` command — **deferred** (§13 C4) | `report.ts`, `cli.ts` |

---

## 9. Testing Requirements

### 9.1 Unit Tests (Vitest)

| Module | Test Cases |
|--------|------------|
| `validate.ts` | Each check passes/fails; rolling median with scope filtering; insufficient history; Phase 1/2/3 separation |
| `telemetry.ts` | Stage timing, counter accumulation, JSONB merge |
| `api.ts` | Structured log shape; retry logging; API key sanitization |
| `report.ts` | Trend output format; empty data handling |

### 9.2 Integration Tests

- `pnpm collect weekly --dry-run` → prints all 7 stages + 3 validation phases
- `pnpm collect validate` on seeded DB → known good run passes; injected bad run fails
- Validation failure → run status `failed`, aggregates skipped, raw prices retained

---

## 10. Out of Scope

- Separate monitoring dashboard / time-series DB (Grafana, Prometheus, etc.)
- Real-time alerting beyond GitHub Issues
- Per-row lineage tracking (beyond existing `rejected_rows` + `import_run_id`)
- Automatic rollback on validation failure (manual investigation required)
- Deletion of raw prices on validation failure

---

## 11. Open Questions

| # | Question | Recommendation |
|---|----------|----------------|
| 1 | `MIN_HISTORY_RUNS` default? | **3** — fewer runs → skip with `insufficient_history` |
| 2 | Validation thresholds configurable? | **Deferred (§13 C4); constants in code for now.** Originally proposed: env (`VALIDATE_DISTRICT_DROP_PCT=50`, `VALIDATE_STALE_DAYS=21`, `VALIDATE_REJECT_RATIO_PCT=5`, `VALIDATE_HISTORY_RUNS=12`, `VALIDATE_MIN_HISTORY=3`) |
| 3 | `validate` command writes back to `import_runs`? | **Yes** — update `stage_telemetry.validation` for queryable history |
| 4 | Run status enum migration? | **Yes** — add `completed_with_warnings` to `importStatus` enum via migration |
| 5 | Comparison scope for `detail` field? | Parse `--from/--to` months + district list from `detail` string; exact string match for simplicity |

---

## 12. Acceptance Criteria

1. `pnpm collect weekly --dry-run` prints all 7 stages + 3 validation phases with durations and counters.
2. `pnpm collect validate` on healthy run exits 0; on injected zero-row district exits 1 with failure details.
3. `import_runs.stage_telemetry` populated for all non-dry-run collections with all 3 validation phases.
4. Validation failure (Phase 2) → run status `failed`, aggregates skipped, raw prices retained, GitHub issue created.
5. `pnpm collect report --trend --weeks 8` renders readable trend table.
6. All new code passes `pnpm test` and `pnpm typecheck`.

---

## 13. Review Concerns (2026-12-12, 검토 의견 — 결정 대기)

각 항목은 사용자 결정 후 본문(§3~§12)에 반영하고 이 섹션에서 결론을 기록한다.

| # | 우려 | 내용 | 결정 |
|---|------|------|------|
| C1 | 오탐 시 집계 차단 | Phase 2 실패 시 aggregate/prune을 건너뛰고 `failed` 처리하면, 설·추석 연휴나 서울시 API 지연 같은 오탐이 사이트 갱신(revalidate)까지 막을 수 있다. 경고만 남기는 방식이 더 안전할 수 있다. | **치명 검사만 차단** (구별 0건 등 확실한 결손만 집계 차단, 나머지는 경고) — 2026-12-12 사용자 결정 |
| C2 | 이력 부족 | 비교 범위가 `kind`/`detail`/구/기간 모두 같아야 하고 최소 3회 이력이 필요하다. 주 1회 수집이라 몇 주간은 Phase 1만 실질적으로 작동한다. | 조치 없음, 주의 사항으로만 기록 (이력이 쌓일 때까지 Phase 1 중심) — 2026-12-12 |
| C3 | 연휴·지연 임계값 | `stale_latest_survey` 14일, `district_drop` 50%가 연휴 구간에 오탐일 수 있다. | **최신 조사일 14→21일, 구별 50% 급감은 경고만, 전체 30% 급감(70% 미만)·거절 5%·구별 0건 유지. 차단은 구별 0건과 전체 급감만** — 2026-12-12 사용자 결정 |
| C4 | 규모 대비 과잉 | `collect validate`, `report --trend`, 환경변수 임계값 5종은 주 1회 단일 API 규모에 비해 크다. P1/후순위로 미룰지. | **`collect validate`만 유지, `report --trend`와 환경변수 임계값은 미룸** — 2026-12-12 사용자 결정 |
| C5 | 스펙·계획 불일치 | NFR-03은 마이그레이션 1개, 계획서는 컬럼 추가 + `completed_with_warnings` 상태 추가로 2개. 구현(#57)은 `0005` 하나. 운영 DB 적용 여부 미확인. | **구현은 `0005` 한 파일(컬럼+상태 값)이라 NFR-03 문구를 "마이그레이션 파일 1개"로 정정. 운영 DB는 12/16 수집 전에 `pnpm db:migrate` 수동 적용** — 2026-12-12 사용자 결정 |
| C6 | 저장소 구조 | `.hermes/tasks/` 폴더가 #57에 포함됨. 저장소 구조에 맞는지 확인 필요. | **`docs/plans/`로 이동** — 2026-12-12 사용자 결정 |
