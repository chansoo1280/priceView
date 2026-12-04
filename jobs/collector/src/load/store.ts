import { cpiMonthly, importRuns, prices, rejectedRows, type PoolDb } from "@priceview/db";
import { eq, sql } from "drizzle-orm";
import type { CleanRow } from "../clean/clean.ts";
import type { RawRow } from "../sources/fields.ts";

const BATCH = 1000;

export type ImportKind = "api_weekly" | "api_backfill" | "csv";

export async function startRun(db: PoolDb, kind: ImportKind, detail: string) {
  const [run] = await db.insert(importRuns).values({ kind, detail }).returning({ id: importRuns.id });
  return run!.id;
}

export async function finishRun(
  db: PoolDb,
  runId: number,
  result: { rowsRead: number; rowsUpserted: number; rowsDuplicate: number; rowsRejected: number; error?: string },
) {
  await db
    .update(importRuns)
    .set({
      ...result,
      status: result.error ? "failed" : "succeeded",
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

/**
 * Upsert on (market, item, survey date). A re-collected row overwrites the price;
 * an 'outlier' flag is cleared (it is recomputed afterwards), a 'manual' flag is kept.
 */
export async function upsertPrices(db: PoolDb, runId: number, source: "api" | "csv", rows: ResolvedRow[]) {
  let written = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    await db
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
      });
    written += chunk.length;
  }
  return written;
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
