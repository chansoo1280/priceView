import type { RawRow } from "../sources/fields.ts";
import { normNo, normText, normUnit, parseDate, parsePrice, parseYearMonth } from "./normalize.ts";

/** A row that passed cleaning. Names are normalized; ids are still source keys. */
export interface CleanRow {
  sn: string | null;
  marketNo: string;
  marketName: string;
  marketTypeCode: string | null;
  marketTypeName: string | null;
  districtCode: string | null;
  districtName: string | null;
  itemNo: string;
  itemName: string;
  unit: string;
  price: number;
  surveyDate: string;
  remark: string | null;
  /** Survey date's month differs from the source's YM column (kept, only counted). */
  monthMismatch: boolean;
}

export type RejectReason =
  | "missing_market"
  | "missing_item"
  | "missing_date"
  | "bad_date"
  | "missing_price"
  | "bad_price";

export type CleanResult = { ok: true; row: CleanRow } | { ok: false; reason: RejectReason };

const orNull = (s: string) => (s === "" ? null : s);

export function cleanRow(raw: RawRow, today = new Date()): CleanResult {
  const marketNo = normNo(raw.marketNo);
  const marketName = normText(raw.marketName);
  if (!marketNo || !marketName) return { ok: false, reason: "missing_market" };

  const itemNo = normNo(raw.itemNo);
  const itemName = normText(raw.itemName);
  if (!itemNo || !itemName) return { ok: false, reason: "missing_item" };

  if (!normText(raw.surveyDate)) return { ok: false, reason: "missing_date" };
  const surveyDate = parseDate(raw.surveyDate, today);
  if (!surveyDate) return { ok: false, reason: "bad_date" };

  if (!normText(raw.price)) return { ok: false, reason: "missing_price" };
  const price = parsePrice(raw.price);
  if (price === null) return { ok: false, reason: "bad_price" };

  const ym = parseYearMonth(raw.yearMonth);
  return {
    ok: true,
    row: {
      sn: orNull(normText(raw.sn)),
      marketNo,
      marketName,
      marketTypeCode: orNull(normNo(raw.marketTypeCode)),
      marketTypeName: orNull(normText(raw.marketTypeName)),
      districtCode: orNull(normNo(raw.districtCode)),
      districtName: orNull(normText(raw.districtName)),
      itemNo,
      itemName,
      unit: normUnit(raw.unit),
      price,
      surveyDate,
      remark: orNull(normText(raw.remark)),
      monthMismatch: ym !== null && ym !== surveyDate.slice(0, 7),
    },
  };
}

export const sourceKey = (r: CleanRow) =>
  [r.marketNo, r.marketName, r.itemNo, r.itemName, r.unit, r.surveyDate].join("\u0001");

/**
 * Drop exact repeats of the same (market, item, date). The source repeats rows
 * (deep paging, re-loaded weeks). Later rows win; a higher numeric SN wins over a lower one.
 * `conflicts` counts repeats whose price differed.
 */
export function dedupe(rows: CleanRow[]) {
  const byKey = new Map<string, CleanRow>();
  let duplicates = 0;
  let conflicts = 0;
  for (const r of rows) {
    const key = sourceKey(r);
    const prev = byKey.get(key);
    if (prev) {
      duplicates++;
      if (prev.price !== r.price) conflicts++;
      const prevSn = Number(prev.sn);
      const sn = Number(r.sn);
      if (Number.isFinite(prevSn) && Number.isFinite(sn) && prevSn > sn) continue;
    }
    byKey.set(key, r);
  }
  return { rows: [...byKey.values()], duplicates, conflicts };
}
