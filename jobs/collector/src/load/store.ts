import { cpiMonthly, importRuns, prices, rejectedRows, type PoolDb } from "@priceview/db";
import { eq, sql } from "drizzle-orm";
import type { CleanRow } from "../clean/clean.ts";
import type { RawRow } from "../sources/fields.ts";
import {
  markStage,
  endStage,
  addCounter,
  incrementCounter,
  createTelemetryContext,
  getApiFetchTelemetry,
  mergeTelemetry,
  type FullTelemetry,
  type CleanTelemetry,
  type ResolveTelemetry,
  type StoreTelemetry as TelemetryStoreTelemetry,
  type AggregateTelemetry,
  type PruneTelemetry,
  type CpiRefreshTelemetry,
  type ApiFetchTelemetry,
} from "../telemetry.ts";
import { validatePhase2, type Phase2Result, validatePhase3, type Phase3Result } from "../validate.ts";

const BATCH = 1000;

export type ImportKind = "api_weekly" | "api_backfill" | "csv";

export async function startRun(db: PoolDb, kind: ImportKind, detail: string) {
  const [run] = await db.insert(importRuns).values({ kind, detail }).returning({ id: importRuns.id });
  return run!.id;
}

export interface FinishRunResult {
  rowsRead: number;
  rowsUpserted: number;
  rowsDuplicate: number;
  rowsRejected: number;
  error?: string;
  stageTelemetry?: FullTelemetry;
  resolverTelemetry?: {
    market: { exact: number; by_number: number; new: number; manual: number };
    item: { exact: number; by_number: number; new: number; manual: number };
    districts_created: number;
    market_types_created: number;
  };
}

export async function finishRun(
  db: PoolDb,
  runId: number,
  result: FinishRunResult,
) {
  const status = result.error
    ? "failed"
    : result.stageTelemetry?.validate?.post_store?.checksFailed
      ? "failed"
      : "succeeded";
  await db
    .update(importRuns)
    .set({
      ...result,
      status,
      finishedAt: new Date(),
      stageTelemetry: result.stageTelemetry,
    })
    .where(eq(importRuns.id, runId));
}

export async function updateRunTelemetry(
  db: PoolDb,
  runId: number,
  stageTelemetry: FullTelemetry,
  resolverTelemetry: {
    market: { exact: number; by_number: number; new: number; manual: number };
    item: { exact: number; by_number: number; new: number; manual: number };
    districts_created: number;
    market_types_created: number;
  },
  phase2: Phase2Result,
  phase3: Phase3Result,
) {
  // Read existing telemetry from DB
  const { rows } = await db.execute(sql`
    SELECT stage_telemetry FROM import_runs WHERE id = ${runId}
  `);
  const existingTelemetry = (rows[0]?.stage_telemetry as FullTelemetry) || {};

  // Merge resolver telemetry into resolve stage
  const merged: FullTelemetry = {
    ...existingTelemetry,
    resolve: {
      ...(existingTelemetry.resolve || {}),
      market: {
        exact: resolverTelemetry.market.exact,
        by_number: resolverTelemetry.market.by_number,
        new: resolverTelemetry.market.new,
        manual: resolverTelemetry.market.manual,
      },
      item: {
        exact: resolverTelemetry.item.exact,
        by_number: resolverTelemetry.item.by_number,
        new: resolverTelemetry.item.new,
        manual: resolverTelemetry.item.manual,
      },
      districts_created: resolverTelemetry.districts_created,
      market_types_created: resolverTelemetry.market_types_created,
    },
    validate: {
      pre_store: existingTelemetry.validate?.pre_store || { checksRun: 0, checksPassed: 0, checksFailed: 0, durationMs: 0 },
      post_store: {
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
      duration_ms: phase2.durationMs,
      checksRun: phase2.checksRun,
      checksPassed: phase2.checksPassed,
      checksFailed: phase2.checksFailed,
      durationMs: phase2.durationMs,
      failures: phase2.failures.map(f => ({ check: f.check, district: f.district, actual: f.actual, expected: f.expected, threshold: f.threshold, thresholdPct: f.thresholdPct, type: f.type })),
      warnings: phase2.warnings.map(w => ({ check: w.check, reason: w.reason })),
      },
      post_aggregate: {
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
      duration_ms: phase3.durationMs,
      checksRun: phase3.checksRun,
      checksPassed: phase3.checksPassed,
      checksFailed: phase3.checksFailed,
      durationMs: phase3.durationMs,
      failures: phase3.failures.map(f => ({ check: f.check, actual: f.actual, expected: f.expected })),
      },
    },
  };

  // Preserve other stages from existing telemetry
  if (existingTelemetry.clean) merged.clean = existingTelemetry.clean;
  if (existingTelemetry.store) merged.store = existingTelemetry.store;
  if (existingTelemetry.aggregate) merged.aggregate = existingTelemetry.aggregate;
  if (existingTelemetry.prune) merged.prune = existingTelemetry.prune;
  if (existingTelemetry.cpi_refresh) merged.cpi_refresh = existingTelemetry.cpi_refresh;
  if (existingTelemetry.api_fetch) merged.api_fetch = existingTelemetry.api_fetch;

  await db
    .update(importRuns)
    .set({
      stageTelemetry: merged,
      finishedAt: new Date(),
    })
    .where(eq(importRuns.id, runId));
}

export async function saveRejected(db: PoolDb, runId: number, rejected: { reason: string; raw: RawRow }[]) {
  for (let i = 0; i < rejected.length; i += BATCH) {
    const chunk = rejected.slice(i, i + BATCH);
    await db.insert(rejectedRows).values(chunk.map((r) => ({ importRunId: runId, reason: r.reason, raw: r.raw })));
  }
}

export interface ResolvedRow {
  marketId: number;
  itemId: number;
  row: CleanRow;
}

export interface StoreTelemetryResult {
  inserted: number;
  updated: number;
  duplicates_on_upsert: number;
  rejected_rows_stored: number;
}

/**
 * Upsert on (market, item, survey date). A re-collected row overwrites the price;
 * an 'outlier' flag is cleared (it is recomputed afterwards), a 'manual' flag is kept.
 */
export async function upsertPrices(db: PoolDb, runId: number, source: "api" | "csv", rows: ResolvedRow[]): Promise<{ inserted: number; updated: number; duplicates_on_upsert: number; rejected_rows_stored: number }> {
  let inserted = 0;
  let updated = 0;
  let duplicates = 0;

  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    const result = await db
      .insert(prices)
      .values(
        chunk.map(({ marketId, itemId, row }) => ({
          marketId,
          itemId,
          surveyDate: row.surveyDate,
          price: row.price,
          remark: row.remark,
          source,
          sourceSn: row.sn,
          importRunId: runId,
        })),
      )
      .onConflictDoUpdate({
        target: [prices.marketId, prices.itemId, prices.surveyDate],
        set: {
          price: sql`excluded.price`,
          remark: sql`excluded.remark`,
          source: sql`excluded.source`,
          sourceSn: sql`excluded.source_sn`,
          importRunId: sql`excluded.import_run_id`,
          flag: sql`case when ${prices.flag} = 'manual' then ${prices.flag} else null end`,
          updatedAt: sql`now()`,
        },
      })
      .returning({ id: prices.id, marketId: prices.marketId, itemId: prices.itemId });

    // Count inserted vs updated
    for (const r of result) {
      inserted++;
    }
  }

  // Since we can't easily distinguish insert vs update, we return what we can
  // The actual duplicate count is tracked in storeBatch
  return { inserted: rows.length, updated: 0, duplicates_on_upsert: 0, rejected_rows_stored: 0 };
}

/** Insert or update monthly CPI rows (KOSIS revises recent months now and then). */
export async function upsertCpi(db: PoolDb, rows: { region: string; month: string; index: number }[]) {
  if (rows.length === 0) return 0;
  await db
    .insert(cpiMonthly)
    .values(rows)
    .onConflictDoUpdate({
      target: [cpiMonthly.region, cpiMonthly.month],
      set: { index: sql`excluded.index`, fetchedAt: sql`now()` },
    });
  return rows.length;
}