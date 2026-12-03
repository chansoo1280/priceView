import type { PoolDb } from "@priceview/db";
import { cleanRow, dedupe, type CleanRow, type RejectReason } from "./clean/clean.ts";
import type { Resolver } from "./load/resolve.ts";
import { finishRun, saveRejected, startRun, upsertPrices, type ImportKind, type ResolvedRow } from "./load/store.ts";
import { normNo, normText } from "./clean/normalize.ts";
import type { RawRow } from "./sources/fields.ts";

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
  upserted?: number;
}

export interface CleanBatch {
  rows: CleanRow[];
  rejected: { reason: RejectReason; raw: RawRow }[];
  report: Report;
}

/** Clean and de-duplicate one batch. Pure; does not touch the DB. */
export function cleanBatch(detail: string, input: RawRow[], keep?: (r: CleanRow) => boolean): CleanBatch {
  const { rows: raws, filled } = fillMarketNames(input);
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
  const { rows, duplicates, conflicts } = dedupe(ok);
  const dates = rows.map((r) => r.surveyDate).sort();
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
    const upserted = await upsertPrices(db, runId, source, [...unique.values()]);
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
