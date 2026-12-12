import type { PoolDb } from "@priceview/db";
import { cleanRow, dedupe, type CleanRow, type RejectReason } from "./clean/clean.ts";
import type { Resolver } from "./load/resolve.ts";
import { finishRun, saveRejected, startRun, upsertPrices, type ImportKind, type ResolvedRow } from "./load/store.ts";
import { normNo, normText } from "./clean/normalize.ts";
import type { RawRow } from "./sources/fields.ts";
import { markStage, endStage, addCounter, incrementCounter, getAllTelemetry, resetTelemetry, createTelemetryContext } from "./telemetry.ts";
import { validatePhase1, type Phase1Result } from "./validate.ts";

/**
 * Some rows carry the market number but an empty market name. Borrow the name that the
 * same number has in the same district elsewhere in the batch (only when that is unambiguous).
 */
export function fillMarketNames(raws: RawRow[]): { rows: RawRow[]; filled: number } {
  const names = new Map<string, Set<string>>();
  for (const r of raws) {
    const name = normText(r.marketName);
    if (!name) continue;
    const key = `${normNo(r.marketNo)}|${normText(r.districtName)}`;
    (names.get(key) ?? names.set(key, new Set()).get(key)!).add(name);
  }
  let filled = 0;
  const rows = raws.map((r) => {
    if (normText(r.marketName)) return r;
    const set = names.get(`${normNo(r.marketNo)}|${normText(r.districtName)}`);
    if (!set || set.size !== 1) return r;
    filled++;
    return { ...r, marketName: [...set][0] };
  });
  return { rows, filled };
}

export interface Report {
  detail: string;
  rowsRead: number;
  rowsKept: number;
  duplicates: number;
  duplicateConflicts: number;
  monthMismatch: number;
  marketNamesFilled: number;
  rejected: Partial<Record<RejectReason, number>>;
  rejectedSamples: Partial<Record<RejectReason, RawRow[]>>;
  dateRange: [string, string] | null;
  markets: number;
  items: number;
  districts: number;
  districtRows: Record<string, number>;
  upserted?: number;
  /** Phase 1 (pre-store) validation result */
  phase1?: Phase1Result;
}

export interface CleanBatch {
  rows: CleanRow[];
  rejected: { reason: RejectReason; raw: RawRow }[];
  report: Report;
}

/** Clean and de-duplicate one batch. Pure; does not touch the DB. */
export function cleanBatch(detail: string, input: RawRow[], keep?: (r: CleanRow) => boolean): CleanBatch {
  const telemetryCtx = createTelemetryContext();

  telemetryCtx.markStage("clean", { rows_input: input.length });
  const { rows: raws, filled } = fillMarketNames(input);
  telemetryCtx.addCounter("market_names_filled", filled);

  const ok: CleanRow[] = [];
  const rejected: { reason: RejectReason; raw: RawRow }[] = [];
  const counts: Partial<Record<RejectReason, number>> = {};
  const samples: Partial<Record<RejectReason, RawRow[]>> = {};

  for (const raw of raws) {
    const res = cleanRow(raw);
    if (res.ok) {
      if (!keep || keep(res.row)) ok.push(res.row);
      continue;
    }
    rejected.push({ reason: res.reason, raw });
    counts[res.reason] = (counts[res.reason] ?? 0) + 1;
    const s = (samples[res.reason] ??= []);
    if (s.length < 3) s.push(raw);
  }

  telemetryCtx.addCounter("rows_input", raws.length);
  telemetryCtx.addCounter("rejected", rejected.length);

  const { rows, duplicates, conflicts } = dedupe(ok);
  telemetryCtx.addCounter("rows_kept", rows.length);
  telemetryCtx.addCounter("duplicates_removed", duplicates);
  telemetryCtx.addCounter("conflicts_resolved", conflicts);

  // Phase 1 validation (pre-store)
  const phase1 = validatePhase1({ rows, rejected, report: { detail, rowsRead: raws.length, rowsKept: rows.length, duplicates, duplicateConflicts: conflicts, monthMismatch: 0, marketNamesFilled: filled, rejected: {}, rejectedSamples: {}, dateRange: null, markets: 0, items: 0, districts: 0, districtRows: {} } });
  telemetryCtx.addCounter("phase1_checks_run", phase1.checksRun);
  telemetryCtx.addCounter("phase1_checks_passed", phase1.checksPassed);
  telemetryCtx.addCounter("phase1_checks_failed", phase1.checksFailed);

  // Collect district-level row counts for Phase 2 validation
  const districtRows: Record<string, number> = {};
  for (const row of rows) {
    const district = row.districtName ?? "unknown";
    districtRows[district] = (districtRows[district] || 0) + 1;
  }
  telemetryCtx.addCounter("district_rows_count", Object.keys(districtRows).length);

  const dates = rows.map((r) => r.surveyDate).sort();
  telemetryCtx.endStage();

  return {
    rows,
    rejected,
    report: {
      detail,
      rowsRead: raws.length,
      rowsKept: rows.length,
      duplicates,
      duplicateConflicts: conflicts,
      monthMismatch: rows.filter((r) => r.monthMismatch).length,
      marketNamesFilled: filled,
      rejected: counts,
      rejectedSamples: samples,
      dateRange: dates.length ? [dates[0]!, dates.at(-1)!] : null,
      markets: new Set(rows.map((r) => `${r.marketNo}|${r.marketName}`)).size,
      items: new Set(rows.map((r) => `${r.itemNo}|${r.itemName}`)).size,
      districts: new Set(rows.map((r) => r.districtName)).size,
      districtRows,
      phase1,
    },
  };
}

/** Write one cleaned batch: resolve ids, upsert prices, store rejects, record the run. */
export async function storeBatch(
  db: PoolDb,
  resolver: Resolver,
  kind: ImportKind,
  source: "api" | "csv",
  batch: CleanBatch,
) {
  const runId = await startRun(db, kind, batch.report.detail);
  try {
    const resolved: ResolvedRow[] = [];
    for (const row of batch.rows) {
      resolved.push({ marketId: await resolver.market(row), itemId: await resolver.item(row), row });
    }
    // Two source keys can resolve to the same canonical (market, item, date): keep the last.
    const unique = new Map(resolved.map((r) => [`${r.marketId}|${r.itemId}|${r.row.surveyDate}`, r]));
    const storeTelemetry = await upsertPrices(db, runId, source, [...unique.values()]);
    const upserted = storeTelemetry.inserted;
    await saveRejected(db, runId, batch.rejected);
    await finishRun(db, runId, {
      rowsRead: batch.report.rowsRead,
      rowsUpserted: upserted,
      rowsDuplicate: batch.report.duplicates + (resolved.length - unique.size),
      rowsRejected: batch.rejected.length,
    });
    batch.report.upserted = upserted;
  } catch (err) {
    await finishRun(db, runId, {
      rowsRead: batch.report.rowsRead,
      rowsUpserted: 0,
      rowsDuplicate: 0,
      rowsRejected: 0,
      error: String(err),
    });
    throw err;
  }
}

/** Month span (YYYY-MM) covered by a set of reports, for re-aggregation. */
export function monthSpan(reports: Report[]): [string, string] | null {
  const ranges = reports.flatMap((r) => (r.dateRange ? r.dateRange : []));
  if (ranges.length === 0) return null;
  ranges.sort();
  return [ranges[0]!.slice(0, 7), ranges.at(-1)!.slice(0, 7)];
}