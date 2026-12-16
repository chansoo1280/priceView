import type { PoolDb } from "@priceview/db";
import { sql } from "drizzle-orm";
import type { CleanBatch } from "./pipeline.ts";
import type { CleanRow, RejectReason } from "./clean/clean.ts";
import type { RawRow } from "./sources/fields.ts";

/** Result of Phase 1 (pre-store) validation */
export interface Phase1Result {
  checksRun: number;
  checksPassed: number;
  checksFailed: number;
  durationMs: number;
  failures: Phase1Failure[];
}

export interface Phase1Failure {
  check: string;
  reason: RejectReason;
  count: number;
  sample?: RawRow;
}

/**
 * Phase 1 (pre-store) validation: row-level checks during cleaning.
 * Runs inside cleanBatch, fails individual batches if fatal.
 */
export function validatePhase1(batch: CleanBatch): Phase1Result {
  const startTime = Date.now();
  const failures: Phase1Failure[] = [];
  let checksRun = 0;
  let checksPassed = 0;
  let checksFailed = 0;

  // 1. Required fields check (already done in cleanRow, but verify none slipped through)
  checksRun++;
  const missingRequired = batch.rows.filter(
    (r: CleanRow) => !r.marketNo || !r.marketName || !r.itemNo || !r.itemName || !r.surveyDate || r.price === null
  );
  if (missingRequired.length > 0) {
    checksFailed++;
    failures.push({
      check: "required_fields",
      reason: "missing_market",
      count: missingRequired.length,
      sample: missingRequired[0] as unknown as RawRow,
    });
  } else {
    checksPassed++;
  }

  // 2. Valid date check
  checksRun++;
  const invalidDate = batch.rows.filter((r: CleanRow) => !r.surveyDate || !/^\d{4}-\d{2}-\d{2}$/.test(r.surveyDate));
  if (invalidDate.length > 0) {
    checksFailed++;
    failures.push({
      check: "valid_date",
      reason: "bad_date",
      count: invalidDate.length,
      sample: invalidDate[0] as unknown as RawRow,
    });
  } else {
    checksPassed++;
  }

  // 3. Valid price check
  checksRun++;
  const invalidPrice = batch.rows.filter((r: CleanRow) => r.price === null || r.price <= 0 || !Number.isFinite(r.price));
  if (invalidPrice.length > 0) {
    checksFailed++;
    failures.push({
      check: "valid_price",
      reason: "bad_price",
      count: invalidPrice.length,
      sample: invalidPrice[0] as unknown as RawRow,
    });
  } else {
    checksPassed++;
  }

  // 4. Duplicate conflict check (same market, item, date with different prices)
  checksRun++;
  const byKey = new Map<string, CleanRow[]>();
  for (const row of batch.rows) {
    const key = `${row.marketNo}|${row.itemNo}|${row.surveyDate}`;
    const arr = byKey.get(key) ?? [];
    arr.push(row);
    byKey.set(key, arr);
  }
  let conflictCount = 0;
  for (const rows of byKey.values()) {
    if (rows.length > 1) {
      const prices = new Set(rows.map((r) => r.price));
      if (prices.size > 1) conflictCount += rows.length - 1;
    }
  }
  if (conflictCount > 0) {
    checksFailed++;
    failures.push({
      check: "duplicate_conflict",
      reason: "bad_price",
      count: conflictCount,
    });
  } else {
    checksPassed++;
  }

  return {
    checksRun,
    checksPassed,
    checksFailed,
    durationMs: Date.now() - startTime,
    failures,
  };
}

/**
 * Every validation threshold lives here (spec §13 C4: constants, no env overrides).
 *
 * Only BLOCKING_CHECKS stop a collection (spec §13 C1/C3): the run is marked failed and
 * aggregation, pruning and the site revalidate are skipped. Every other check only warns:
 * the run is marked completed_with_warnings and the collection carries on.
 */
export const VALIDATION = {
  /** total_drop (blocking): rows stored below this share of the rolling median. */
  totalDropMinRatio: 0.7,
  /** district_drop (warning): one district's rows below this share of its rolling median. */
  districtDropMinRatio: 0.5,
  /** stale_latest_survey (warning): newest survey date older than this many days (KST). */
  staleSurveyDays: 21,
  /** reject_ratio_spike (warning): rejected rows above this share of rows read. */
  rejectRatioMax: 0.05,
  /** market_new_spike / item_new_spike (warning): new markets or items above this × median. */
  newSpikeFactor: 3,
  /** by_number_spike (warning): number-only matches above this × median (name drift). */
  byNumberSpikeFactor: 2,
  /** Past collections compared against, newest first. */
  historyRuns: 12,
  /** Fewer comparable past collections than this → history checks are skipped. */
  minHistory: 3,
} as const;

export const BLOCKING_CHECKS: ReadonlySet<string> = new Set(["district_zero_rows", "total_drop"]);

/** What one collection (all batches of one `collect weekly` / `backfill-api` call) did. */
export interface CollectionSummary {
  /** Rows written, summed over all batches (import_runs.rows_upserted). */
  rowsStored: number;
  rowsRead: number;
  rowsRejected: number;
  /** Rows written per district, for every district that was requested (0 included). */
  districtRows: Record<string, number>;
  /** Resolver counts for the whole collection; null when unknown (old runs). */
  resolve: { marketNew: number; itemNew: number; byNumber: number } | null;
}

/** A past comparable collection, as read back from import_runs. */
export type HistoryEntry = CollectionSummary;

export interface Phase2Finding {
  check: string;
  district?: string;
  actual: number;
  expected: number;
}

export interface Phase2Result {
  /** false only when a blocking check failed. */
  passed: boolean;
  checksRun: number;
  durationMs: number;
  blocking: Phase2Finding[];
  warnings: Phase2Finding[];
  /** Checks that could not run, e.g. { check: "total_drop", reason: "insufficient_history" }. */
  skipped: { check: string; reason: string }[];
}

/**
 * Calculate rolling median with minimum history requirement.
 * Returns { median, insufficientHistory }.
 */
export function rollingMedian(values: number[], minHistory: number = VALIDATION.minHistory): { median: number | null; insufficientHistory: boolean } {
  if (values.length < minHistory) {
    return { median: null, insufficientHistory: true };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 0
    ? (sorted[mid - 1]! + sorted[mid]!) / 2
    : sorted[mid]!;
  return { median, insufficientHistory: false };
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export interface Phase2Input {
  current: CollectionSummary;
  /** Comparable past collections, newest first. Empty when nothing is comparable. */
  history: HistoryEntry[];
  /** max(prices.survey_date), YYYY-MM-DD, or null when the table is empty. */
  latestSurvey: string | null;
  /** KST date of the collection, YYYY-MM-DD. */
  today: string;
}

/**
 * Phase 2 (post-store) validation: collection-level checks. Pure; the caller loads the
 * inputs (loadPhase2Input) and decides what to do with blocking findings.
 */
export function evaluatePhase2({ current, history, latestSurvey, today }: Phase2Input): Phase2Result {
  const startTime = Date.now();
  const blocking: Phase2Finding[] = [];
  const warnings: Phase2Finding[] = [];
  const skipped: { check: string; reason: string }[] = [];
  let checksRun = 0;
  const fail = (f: Phase2Finding) => (BLOCKING_CHECKS.has(f.check) ? blocking : warnings).push(f);
  const past = history.slice(0, VALIDATION.historyRuns);

  /** Compare `actual` with the median of `values`; `bad(actual, median)` decides a finding. */
  const vsMedian = (
    check: string,
    actual: number,
    values: number[],
    bad: (actual: number, median: number) => boolean,
    district?: string,
  ) => {
    const { median, insufficientHistory } = rollingMedian(values);
    if (insufficientHistory || median === null) {
      if (!skipped.some((s) => s.check === check)) skipped.push({ check, reason: "insufficient_history" });
      return;
    }
    checksRun++;
    if (bad(actual, median)) fail({ check, district, actual, expected: Math.round(median) });
  };

  // 1. district_zero_rows (blocking): a requested district stored nothing.
  checksRun++;
  for (const [district, count] of Object.entries(current.districtRows)) {
    if (count === 0) fail({ check: "district_zero_rows", district, actual: 0, expected: 1 });
  }

  // 2. total_drop (blocking): far fewer rows than usual.
  vsMedian(
    "total_drop",
    current.rowsStored,
    past.map((h) => h.rowsStored).filter((c) => c > 0),
    (a, m) => a < m * VALIDATION.totalDropMinRatio,
  );

  // 3. district_drop (warning): one district far below its usual count. Zero is check 1.
  for (const [district, count] of Object.entries(current.districtRows)) {
    if (count === 0) continue;
    vsMedian(
      "district_drop",
      count,
      past.map((h) => h.districtRows[district] ?? 0).filter((c) => c > 0),
      (a, m) => a < m * VALIDATION.districtDropMinRatio,
      district,
    );
  }

  // 4. stale_latest_survey (warning): the newest price is old.
  checksRun++;
  if (latestSurvey === null) {
    fail({ check: "stale_latest_survey", actual: -1, expected: VALIDATION.staleSurveyDays });
  } else {
    const age = daysBetween(latestSurvey, today);
    if (age > VALIDATION.staleSurveyDays) fail({ check: "stale_latest_survey", actual: age, expected: VALIDATION.staleSurveyDays });
  }

  // 5. reject_ratio_spike (warning).
  checksRun++;
  const rejectRatio = current.rowsRead > 0 ? current.rowsRejected / current.rowsRead : 0;
  if (rejectRatio > VALIDATION.rejectRatioMax) {
    fail({ check: "reject_ratio_spike", actual: Math.round(rejectRatio * 10_000) / 100, expected: VALIDATION.rejectRatioMax * 100 });
  }

  // 6-8. Mapping anomalies (warning), only when resolver counts are known on both sides.
  const pastResolve = past.flatMap((h) => (h.resolve ? [h.resolve] : []));
  const spikes = [
    ["market_new_spike", "marketNew", VALIDATION.newSpikeFactor],
    ["item_new_spike", "itemNew", VALIDATION.newSpikeFactor],
    ["by_number_spike", "byNumber", VALIDATION.byNumberSpikeFactor],
  ] as const;
  for (const [check, key, factor] of spikes) {
    if (!current.resolve) {
      skipped.push({ check, reason: "no_resolver_counts" });
      continue;
    }
    vsMedian(
      check,
      current.resolve[key],
      pastResolve.map((r) => r[key]).filter((c) => c > 0),
      (a, m) => a > m * factor,
    );
  }

  return {
    passed: blocking.length === 0,
    checksRun,
    durationMs: Date.now() - startTime,
    blocking,
    warnings,
    skipped,
  };
}

/** One API batch run of a collection, as stored in import_runs. */
interface RunRow {
  id: number;
  day: string;
  district: string;
  rows_read: number;
  rows_upserted: number;
  rows_rejected: number;
  resolve: { marketNew: number; itemNew: number; byNumber: number } | null;
}

/** Sum the batch runs of one collection into a summary. */
export function summarize(runs: RunRow[], districts?: readonly string[]): CollectionSummary {
  const districtRows: Record<string, number> = {};
  for (const d of districts ?? []) districtRows[d] = 0;
  let rowsStored = 0;
  let rowsRead = 0;
  let rowsRejected = 0;
  let resolve: CollectionSummary["resolve"] = null;
  for (const r of runs) {
    rowsStored += r.rows_upserted;
    rowsRead += r.rows_read;
    rowsRejected += r.rows_rejected;
    if (r.district) districtRows[r.district] = (districtRows[r.district] ?? 0) + r.rows_upserted;
    resolve ??= r.resolve;
  }
  return { rowsStored, rowsRead, rowsRejected, districtRows, resolve };
}

/**
 * Batch runs of API collections of `kind`, grouped into collections by KST start day
 * (one weekly collection a day), newest first. `beforeId` leaves out the collection being
 * checked and everything after it. Failed runs are not history.
 */
export async function loadHistory(db: PoolDb, kind: string, beforeId: number): Promise<HistoryEntry[]> {
  const { rows } = await db.execute(sql`
    select id, (started_at at time zone 'Asia/Seoul')::date::text as day,
      split_part(detail, ' ', 3) as district, rows_read, rows_upserted, rows_rejected,
      stage_telemetry->'resolve' as resolve
    from import_runs
    where kind = ${kind} and id < ${beforeId}
      and status in ('succeeded', 'completed_with_warnings')
      and started_at > now() - interval '1 year'
    order by id desc
  `);
  const byDay = new Map<string, RunRow[]>();
  for (const r of rows as unknown as RunRow[]) {
    const list = byDay.get(r.day) ?? byDay.set(r.day, []).get(r.day)!;
    list.push({ ...r, rows_read: Number(r.rows_read), rows_upserted: Number(r.rows_upserted), rows_rejected: Number(r.rows_rejected) });
  }
  return [...byDay.values()].slice(0, VALIDATION.historyRuns).map((runs) => summarize(runs));
}

/** max(prices.survey_date) as YYYY-MM-DD, or null. */
export async function latestSurveyDate(db: PoolDb): Promise<string | null> {
  const { rows } = await db.execute(sql`select max(survey_date)::text as d from prices`);
  return (rows[0]?.d as string | null) ?? null;
}

/** Phase 3 (post-aggregate) validation */
export interface Phase3Result {
  passed: boolean;
  checksRun: number;
  checksPassed: number;
  checksFailed: number;
  durationMs: number;
  failures: Array<{ check: string; actual: number; expected: number }>;
}

export async function validatePhase3(
  db: PoolDb,
  runId: number
): Promise<Phase3Result> {
  const startTime = Date.now();
  const failures: Array<{ check: string; actual: number; expected: number }> = [];
  let checksRun = 0;
  let checksPassed = 0;
  let checksFailed = 0;

  // 1. aggregate_row_count: Weekly/monthly aggregate rows > 0 for expected periods
  checksRun++;
  const monthlyCountResult = await db.execute(sql`SELECT count(*) as c FROM agg_monthly_prices`);
  const monthlyCount = Number(monthlyCountResult.rows[0]?.c ?? 0);
  if (monthlyCount > 0) {
    checksPassed++;
  } else {
    checksFailed++;
    failures.push({ check: "aggregate_row_count", actual: 0, expected: 1 });
  }

  // 2. aggregate_sample_count: Sample counts in aggregates match expectations
  checksRun++;
  const sampleCountResult = await db.execute(sql`
    SELECT avg(sample_count) as avg_sample FROM agg_monthly_prices
    WHERE month >= (SELECT max(month) FROM agg_monthly_prices) - interval '12 months'
  `);
  const avgSample = Number(sampleCountResult.rows[0]?.avg_sample ?? 0);
  if (avgSample > 0) {
    checksPassed++;
  } else {
    checksFailed++;
    failures.push({ check: "aggregate_sample_count", actual: avgSample, expected: 1 });
  }

  return {
    passed: checksFailed === 0,
    checksRun,
    checksPassed,
    checksFailed,
    durationMs: Date.now() - startTime,
    failures,
  };
}