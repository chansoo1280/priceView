/**
 * Pure calculations behind the screens: no DB, no React, so they run in unit tests
 * (apps/web/test). The data layer (entities/price/api) fetches rows and hands them here.
 * The rule values live in ./rules.ts.
 */
import { addDays, addMonths } from "@priceview/shared/dates";
import { MARKET_TYPES, type MarketKey } from "@/shared/lib/districts";
import {
  COMPLETE_WEEK_LOOKBACK,
  COMPLETE_WEEK_RATIO,
  CPI_MAX_AGE_MONTHS,
  FLAT_PCT,
  MOVER_COUNT,
  MOVER_MIN_SAMPLES,
  USUAL_MIN_MONTHS,
  WINDOW_DAYS,
} from "@/shared/lib/rules";
import type { Basis, ByMarket, CatalogItem, CpiChange, HomeData, MonthPoint, Mover, Stat } from "../types";

export type { Stat } from "../types";

// ---------------------------------------------------------------------------
// Basis week
// ---------------------------------------------------------------------------

/**
 * Latest complete week from row counts per week (newest first): the first week whose count
 * is at least COMPLETE_WEEK_RATIO of the median of the COMPLETE_WEEK_LOOKBACK weeks before
 * it. A week the source has only partly published is skipped until the next collection.
 */
export function pickBasis(counts: { week: string; n: number }[]): Basis {
  if (counts.length === 0) throw new Error("agg_weekly_prices is empty");
  let week = counts[0]!.week;
  for (let i = 0; i < counts.length; i++) {
    const before = counts
      .slice(i + 1, i + 1 + COMPLETE_WEEK_LOOKBACK)
      .map((c) => c.n)
      .sort((a, b) => a - b);
    if (before.length === 0) break;
    const median = before[Math.floor(before.length / 2)]!;
    if (counts[i]!.n >= median * COMPLETE_WEEK_RATIO) {
      week = counts[i]!.week;
      break;
    }
  }
  return { week, from: addDays(week, 7 - WINDOW_DAYS), to: addDays(week, 6) };
}

/** First day of the month the window ends in: the last month of charts and the usual price. */
export function lastMonthOf(basis: Basis): string {
  return `${basis.to.slice(0, 7)}-01`;
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

/** One row of the stats query (numeric/bigint columns arrive as strings). */
export type StatRow = {
  item_id: number;
  district_id: number | null;
  market_type_id: number | null;
  cur: string | null;
  cur_n: string;
  prev: string | null;
  prev_n: string;
  yoy: string | null;
  usual: string | null;
  usual_n: string | null;
};

export const EMPTY_STAT: Stat = { price: null, change: null, pct: null, n: 0, prevN: 0, usualPct: null, yoyPct: null };

/** Whole-number % of `cur` vs `base`; null when there is no base. */
export function pctOf(cur: number, base: number | null): number | null {
  return base === null || base === 0 ? null : Math.round(((cur - base) / base) * 100);
}

export function toStat(r: StatRow | undefined): Stat {
  if (!r || r.cur === null) return EMPTY_STAT;
  const cur = Number(r.cur);
  const prev = r.prev === null ? null : Number(r.prev);
  const change = prev === null ? null : cur - prev;
  return {
    price: Math.round(cur),
    change: change === null ? null : Math.round(change),
    pct: change === null || prev === 0 ? null : Math.round((change / prev!) * 1000) / 10,
    n: Number(r.cur_n),
    prevN: Number(r.prev_n),
    usualPct: Number(r.usual_n ?? 0) >= USUAL_MIN_MONTHS ? pctOf(cur, Number(r.usual)) : null,
    yoyPct: pctOf(cur, r.yoy === null ? null : Number(r.yoy)),
  };
}

/** The market key of a row: NULL type = 전체, otherwise looked up by `market_types.id`. */
function rowMarket(marketTypeId: number | null, marketKey: Map<number, MarketKey>): MarketKey | undefined {
  return marketTypeId === null ? "all" : marketKey.get(marketTypeId);
}

/** Stats rows of one item and one scope, keyed by market type. Missing types are EMPTY_STAT. */
export function byMarket(list: StatRow[], marketKey: Map<number, MarketKey>): ByMarket {
  const out: ByMarket = { all: EMPTY_STAT, traditional: EMPTY_STAT, mart: EMPTY_STAT };
  for (const r of list) {
    const key = rowMarket(r.market_type_id, marketKey);
    if (key) out[key] = toStat(r);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------

/** 오른/내린 품목 counts and 지금 싼/비싼 품목, from each item's 전체 stat. */
export function summarizeHome(items: CatalogItem[], byItem: Map<number, Stat>): HomeData {
  let up = 0;
  let down = 0;
  const movers: Mover[] = [];
  for (const item of items) {
    const stat = byItem.get(item.id);
    if (!stat) continue;
    if (stat.pct !== null && stat.pct >= FLAT_PCT) up++;
    else if (stat.pct !== null && stat.pct <= -FLAT_PCT) down++;
    if (stat.n >= MOVER_MIN_SAMPLES && stat.usualPct !== null && Math.abs(stat.usualPct) >= FLAT_PCT) {
      movers.push({ itemId: item.id, name: item.name, groupSlug: item.groupSlug, stat });
    }
  }
  movers.sort((a, b) => a.stat.usualPct! - b.stat.usualPct!);
  return {
    up,
    down,
    cheap: movers.filter((m) => m.stat.usualPct! < 0).slice(0, MOVER_COUNT),
    pricey: movers.filter((m) => m.stat.usualPct! > 0).reverse().slice(0, MOVER_COUNT),
  };
}

// ---------------------------------------------------------------------------
// Monthly chart series
// ---------------------------------------------------------------------------

export type MonthRow = { market_type_id: number | null; month: string; avg_price: string };

/** One point per month (null where not surveyed) for each market type, from one item's monthly rows. */
export function monthSeries(
  rows: MonthRow[],
  months: string[],
  marketKey: Map<number, MarketKey>,
): Record<MarketKey, MonthPoint[]> {
  const price = new Map<string, number>();
  for (const r of rows) {
    const key = rowMarket(r.market_type_id, marketKey);
    if (key) price.set(`${key}|${r.month}`, Math.round(Number(r.avg_price)));
  }
  const series = (key: MarketKey) => months.map((month) => ({ month, price: price.get(`${key}|${month}`) ?? null }));
  return Object.fromEntries(MARKET_TYPES.map((m) => [m.key, series(m.key)])) as Record<MarketKey, MonthPoint[]>;
}

// ---------------------------------------------------------------------------
// Seoul consumer price index (home line)
// ---------------------------------------------------------------------------

/**
 * Year-on-year change of the latest month that has the same month a year earlier, rounded to
 * one decimal like 통계청's own releases. Null when there is no such pair, or when the latest
 * month is more than CPI_MAX_AGE_MONTHS before `currentMonth` (YYYY-MM-01, KST).
 */
export function cpiChange(rows: { month: string; index: number }[], currentMonth: string): CpiChange | null {
  const byMonth = new Map(rows.map((r) => [r.month, r.index]));
  const latest = [...byMonth.keys()].sort().at(-1);
  if (!latest || latest < addMonths(currentMonth, -CPI_MAX_AGE_MONTHS)) return null;
  const prev = byMonth.get(addMonths(latest, -12));
  if (!prev) return null;
  const pct = Math.round((byMonth.get(latest)! / prev - 1) * 1000) / 10;
  return { month: latest, pct: Object.is(pct, -0) ? 0 : pct };
}