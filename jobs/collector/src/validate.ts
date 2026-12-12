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

/** Result of Phase 2 (post-store) validation */
export interface Phase2Result {
  passed: boolean;
  checksRun: number;
  checksPassed: number;
  checksFailed: number;
  durationMs: number;
  failures: Phase2Failure[];
  warnings: Phase2Warning[];
}

export interface Phase2Failure {
  check: string;
  district?: string;
  actual: number;
  expected: number;
  threshold?: number;
  thresholdPct?: number;
  type?: string;
}

export interface Phase2Warning {
  check: string;
  reason: string;
}

/** Comparison scope for finding similar historical runs */
export interface ComparisonScope {
  kind: string;
  detail: string;
  district?: string;
  period: [string, string];
}

export interface ComparisonRun {
  runId: number;
  telemetry: Record<string, unknown>;
  detail: string;
  rowsKept: number;
  rowsRead: number;
  districts: Record<string, number>;
}

/**
 * Get comparison runs for rolling median calculation.
 * Filters by kind, detail, district, period for fair comparison.
 */
export async function getComparisonRuns(
  db: PoolDb,
  scope: ComparisonScope,
  minHistory = 3,
  maxHistory = 12
): Promise<ComparisonRun[]> {
  const { rows } = await db.execute(sql`
    SELECT id, stage_telemetry, detail, rows_read, rows_upserted, status
    FROM import_runs
    WHERE kind = ${scope.kind}
      AND detail = ${scope.detail}
      ${scope.district ? sql`AND detail LIKE ${`%${scope.district}%`}` : sql``}
      AND status = 'succeeded'
      AND stage_telemetry IS NOT NULL
    ORDER BY started_at DESC
    LIMIT ${maxHistory}
  `);

  const runs: ComparisonRun[] = [];
  for (const row of rows as Array<{ id: number; stage_telemetry: Record<string, unknown> | null; detail: string; rows_read: number; rows_upserted: number; status: string }>) {
    const telemetry = row.stage_telemetry;
    if (!telemetry) continue;

    // Extract district-level rowsKept from clean phase telemetry
    const cleanTelemetry = telemetry.clean as Record<string, unknown> | undefined;
    const districts = (cleanTelemetry?.district_rows as Record<string, number>) ?? {};

    runs.push({
      runId: row.id,
      telemetry,
      detail: row.detail,
      rowsRead: row.rows_read,
      rowsKept: row.rows_upserted,
      districts,
    });
  }

  return runs;
}

/**
 * Calculate rolling median with minimum history requirement.
 * Returns { median, insufficientHistory }.
 */
export function rollingMedian(values: number[], minHistory = 3): { median: number | null; insufficientHistory: boolean } {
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

export interface ValidatePhase2Options {
  districtDropPct?: number;
  totalDropPct?: number;
  staleDays?: number;
  rejectRatioPct?: number;
  historyRuns?: number;
  minHistory?: number;
}

/**
 * Phase 2 (post-store) validation: collection-level checks.
 * Runs after storeBatch, before aggregate. Fails entire collection if fatal.
 */
export async function validatePhase2(
  db: PoolDb,
  runId: number,
  telemetry: Record<string, unknown>,
  options: ValidatePhase2Options = {}
): Promise<Phase2Result> {
  const startTime = Date.now();
  const failures: Phase2Failure[] = [];
  const warnings: Phase2Warning[] = [];
  let checksRun = 0;
  let checksPassed = 0;
  let checksFailed = 0;

  const districtDropPct = options.districtDropPct ?? 50;
  const totalDropPct = options.totalDropPct ?? 70;
  const staleDays = options.staleDays ?? 14;
  const rejectRatioPct = options.rejectRatioPct ?? 5;
  const historyRuns = options.historyRuns ?? 12;
  const minHistory = options.minHistory ?? 3;

  const cleanTelemetry = telemetry.clean as Record<string, unknown>;
  const storeTelemetry = telemetry.store as Record<string, unknown>;
  const currentRowsKept = (cleanTelemetry.rows_kept as number) ?? 0;
  const currentRowsRead = (cleanTelemetry.rows_input as number) ?? 0;
  const currentRejected = (cleanTelemetry.rejected as Record<string, number>) ?? {};

  // Build scope from current run
  // We need to extract kind and detail from the telemetry or runId
  // For now, use a simplified scope - in production this would come from the run record
  const scope: ComparisonScope = {
    kind: "api_weekly", // default, should be determined from run
    detail: "unknown", // should be determined from run
    period: ["2026-01", "2026-12"], // placeholder
  };

  const comparisonRuns = await getComparisonRuns(db, scope, historyRuns, minHistory);

  // 1. district_zero_rows: Any district with 0 kept rows
  checksRun++;
  const districtRows = cleanTelemetry?.district_rows as Record<string, number> ?? {};
  for (const [district, count] of Object.entries(districtRows)) {
    if (count === 0) {
      checksFailed++;
      failures.push({
        check: "district_zero_rows",
        district,
        actual: 0,
        expected: 1,
      });
    } else {
      checksPassed++;
    }
  }

  // 2. district_drop: District row count dropped vs rolling median
  checksRun++;
  if (comparisonRuns.length >= minHistory) {
    for (const district of Object.keys(districtRows)) {
      const historicalCounts = comparisonRuns
        .map(r => r.telemetry.clean as Record<string, unknown> ?? {})
        .map(t => (t.district_rows as Record<string, number> ?? {})[district] ?? 0)
        .filter(c => c > 0);
      const { median, insufficientHistory } = rollingMedian(historicalCounts, minHistory);
      if (!insufficientHistory && median !== null) {
        const current = districtRows[district] ?? 0;
        const threshold = median * (districtDropPct / 100);
        if (current < threshold) {
          checksFailed++;
          failures.push({
            check: "district_drop",
            district,
            actual: current,
            expected: Math.round(median),
            thresholdPct: districtDropPct,
          });
        } else {
          checksPassed++;
        }
      } else {
        warnings.push({ check: "district_drop", reason: "insufficient_history" });
      }
    }
  } else {
    warnings.push({ check: "district_drop", reason: "insufficient_history" });
  }

  // 3. total_drop: Total kept rows dropped vs rolling median
  checksRun++;
  if (comparisonRuns.length >= minHistory) {
    const historicalTotals = comparisonRuns.map(r => r.rowsKept).filter(c => c > 0);
    const { median, insufficientHistory } = rollingMedian(historicalTotals, minHistory);
    if (!insufficientHistory && median !== null) {
      const threshold = median * (totalDropPct / 100);
      if (currentRowsKept < threshold) {
        checksFailed++;
        failures.push({
          check: "total_drop",
          actual: currentRowsKept,
          expected: Math.round(median),
          thresholdPct: totalDropPct,
        });
      } else {
        checksPassed++;
      }
    } else {
      warnings.push({ check: "total_drop", reason: "insufficient_history" });
    }
  } else {
    warnings.push({ check: "total_drop", reason: "insufficient_history" });
  }

  // 4. stale_latest_survey: Max survey_date in prices older than threshold
  checksRun++;
  const latestSurveyResult = await db.execute(sql`SELECT max(survey_date) as max_date FROM prices`);
  const latestSurvey = latestSurveyResult.rows[0]?.max_date as string | null;
  if (latestSurvey) {
    const latest = new Date(latestSurvey);
    const today = new Date();
    const diffDays = Math.floor((today.getTime() - latest.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays > staleDays) {
      checksFailed++;
      failures.push({
        check: "stale_latest_survey",
        actual: diffDays,
        expected: staleDays,
        threshold: staleDays,
      });
    } else {
      checksPassed++;
    }
  } else {
    checksFailed++;
    failures.push({ check: "stale_latest_survey", actual: -1, expected: 0 });
  }

  // 5. reject_ratio_spike: Rejected rows / rows_read exceeds threshold
  checksRun++;
  const totalRejected = Object.values(currentRejected).reduce((sum, v) => sum + (v as number), 0);
  const rejectRatio = currentRowsRead > 0 ? (totalRejected / currentRowsRead) * 100 : 0;
  if (rejectRatio > rejectRatioPct) {
    checksFailed++;
    failures.push({
      check: "reject_ratio_spike",
      actual: Math.round(rejectRatio * 100) / 100,
      expected: rejectRatioPct,
      threshold: rejectRatioPct,
    });
  } else {
    checksPassed++;
  }

  // 6. market_new_spike: market_new > 3x rolling median
  checksRun++;
  const resolveTelemetry = telemetry.resolve as Record<string, unknown> | undefined;
  const marketNew = resolveTelemetry?.market_new as number ?? 0;
  if (comparisonRuns.length >= minHistory) {
    const historicalMarketNew = comparisonRuns
      .map(r => (r.telemetry.resolve as Record<string, unknown> ?? {}).market_new as number ?? 0)
      .filter(c => c > 0);
    const { median, insufficientHistory } = rollingMedian(historicalMarketNew, minHistory);
    if (!insufficientHistory && median !== null && median > 0) {
      if (marketNew > median * 3) {
        checksFailed++;
        failures.push({
          check: "market_new_spike",
          actual: marketNew,
          expected: Math.round(median),
          threshold: 3,
          type: "mapping_anomaly",
        });
      } else {
        checksPassed++;
      }
    } else {
      warnings.push({ check: "market_new_spike", reason: "insufficient_history" });
    }
  } else {
    warnings.push({ check: "market_new_spike", reason: "insufficient_history" });
  }

  // 7. item_new_spike: item_new > 3x rolling median
  checksRun++;
  const itemNew = resolveTelemetry?.item_new as number ?? 0;
  if (comparisonRuns.length >= minHistory) {
    const historicalItemNew = comparisonRuns
      .map(r => (r.telemetry.resolve as Record<string, unknown> ?? {}).item_new as number ?? 0)
      .filter(c => c > 0);
    const { median, insufficientHistory } = rollingMedian(historicalItemNew, minHistory);
    if (!insufficientHistory && median !== null && median > 0) {
      if (itemNew > median * 3) {
        checksFailed++;
        failures.push({
          check: "item_new_spike",
          actual: itemNew,
          expected: Math.round(median),
          threshold: 3,
          type: "mapping_anomaly",
        });
      } else {
        checksPassed++;
      }
    } else {
      warnings.push({ check: "item_new_spike", reason: "insufficient_history" });
    }
  } else {
    warnings.push({ check: "item_new_spike", reason: "insufficient_history" });
  }

  // 8. by_number_spike: by_number > 2x rolling median (name drift indicator)
  checksRun++;
  const marketByNumber = resolveTelemetry?.market_by_number as number ?? 0;
  const itemByNumber = resolveTelemetry?.item_by_number as number ?? 0;
  const totalByNumber = marketByNumber + itemByNumber;
  if (comparisonRuns.length >= minHistory) {
    const historicalByNumber = comparisonRuns
      .map(r => {
        const rt = r.telemetry.resolve as Record<string, unknown> ?? {};
        return (rt.market_by_number as number ?? 0) + (rt.item_by_number as number ?? 0);
      })
      .filter(c => c > 0);
    const { median, insufficientHistory } = rollingMedian(historicalByNumber, minHistory);
    if (!insufficientHistory && median !== null && median > 0) {
      if (totalByNumber > median * 2) {
        checksFailed++;
        failures.push({
          check: "by_number_spike",
          actual: totalByNumber,
          expected: Math.round(median),
          threshold: 2,
          type: "mapping_anomaly",
        });
      } else {
        checksPassed++;
      }
    } else {
      warnings.push({ check: "by_number_spike", reason: "insufficient_history" });
    }
  } else {
    warnings.push({ check: "by_number_spike", reason: "insufficient_history" });
  }

  return {
    passed: checksFailed === 0,
    checksRun,
    checksPassed,
    checksFailed,
    durationMs: Date.now() - startTime,
    failures,
    warnings,
  };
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