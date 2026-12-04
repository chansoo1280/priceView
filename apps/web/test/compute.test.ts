import assert from "node:assert/strict";
import { test } from "node:test";
import { byMarket, cpiChange, EMPTY_STAT, lastMonthOf, monthSeries, pctOf, pickBasis, summarizeHome, toStat, type StatRow } from "../lib/compute";
import type { Stat } from "../lib/types";

const row = (over: Partial<StatRow>): StatRow => ({
  item_id: 1,
  district_id: null,
  market_type_id: null,
  cur: "1000",
  cur_n: "8",
  prev: "1000",
  prev_n: "8",
  yoy: null,
  usual: null,
  usual_n: null,
  ...over,
});

test("pickBasis skips a partly published latest week", () => {
  const counts = [
    { week: "2026-11-30", n: 30 }, // partial
    { week: "2026-11-23", n: 100 },
    { week: "2026-11-16", n: 98 },
    { week: "2026-11-09", n: 102 },
    { week: "2026-11-02", n: 99 },
    { week: "2026-10-26", n: 101 },
  ];
  assert.deepEqual(pickBasis(counts), { week: "2026-11-23", from: "2026-11-02", to: "2026-11-29" });
  assert.equal(pickBasis(counts.slice(1)).week, "2026-11-23");
  assert.equal(pickBasis([{ week: "2026-11-23", n: 5 }]).week, "2026-11-23");
  assert.throws(() => pickBasis([]));
});

test("lastMonthOf takes the month the window ends in", () => {
  assert.equal(lastMonthOf({ week: "2026-11-30", from: "2026-11-09", to: "2026-12-06" }), "2026-12-01");
});

test("toStat: change, one-decimal pct, usual needs 10 months, yoy", () => {
  const s = toStat(row({ cur: "1066.6", prev: "1000", usual: "1000", usual_n: "12", yoy: "800" }));
  assert.deepEqual(s, { price: 1067, change: 67, pct: 6.7, n: 8, prevN: 8, usualPct: 7, yoyPct: 33 });
  assert.equal(toStat(row({ usual: "1000", usual_n: "9" })).usualPct, null);
  assert.equal(toStat(row({ prev: null })).pct, null);
  assert.equal(toStat(row({ cur: null })), EMPTY_STAT);
  assert.equal(toStat(undefined), EMPTY_STAT);
  assert.equal(pctOf(100, 0), null);
});

test("byMarket maps type ids and fills missing types with EMPTY_STAT", () => {
  const marketKey = new Map([
    [1, "traditional" as const],
    [2, "mart" as const],
  ]);
  const out = byMarket([row({}), row({ market_type_id: 2, cur: "500" }), row({ market_type_id: 9 })], marketKey);
  assert.equal(out.all.price, 1000);
  assert.equal(out.mart.price, 500);
  assert.equal(out.traditional, EMPTY_STAT);
});

test("summarizeHome: 1% flat band, movers need samples and are capped at 3", () => {
  const stat = (pct: number | null, usualPct: number | null, n = 8): Stat => ({ ...EMPTY_STAT, price: 1000, pct, usualPct, n });
  const items = [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id, name: `i${id}`, groupSlug: "g" }));
  const byItem = new Map<number, Stat>([
    [1, stat(1, -20)],
    [2, stat(0.9, -10)],
    [3, stat(-1, -5)],
    [4, stat(-0.5, -3)],
    [5, stat(5, 30)],
    [6, stat(null, 0.5)],
    [7, stat(2, -40, 3)], // too few samples to be a mover
  ]);
  const home = summarizeHome(items, byItem);
  assert.equal(home.up, 3); // 1, 5, 7
  assert.equal(home.down, 1); // 3
  assert.deepEqual(home.cheap.map((m) => m.itemId), [1, 2, 3]);
  assert.deepEqual(home.pricey.map((m) => m.itemId), [5]);
});

test("monthSeries puts each month in its market line and leaves gaps as null", () => {
  const marketKey = new Map([[1, "traditional" as const]]);
  const months = ["2026-09-01", "2026-10-01", "2026-11-01"];
  const s = monthSeries(
    [
      { market_type_id: null, month: "2026-09-01", avg_price: "999.6" },
      { market_type_id: null, month: "2026-11-01", avg_price: "1100" },
      { market_type_id: 1, month: "2026-10-01", avg_price: "900" },
    ],
    months,
    marketKey,
  );
  assert.deepEqual(Object.keys(s), ["all", "traditional", "mart"]);
  assert.deepEqual(s.all.map((p) => p.price), [1000, null, 1100]);
  assert.deepEqual(s.traditional.map((p) => p.price), [null, 900, null]);
  assert.deepEqual(s.mart.map((p) => p.price), [null, null, null]);
});

test("cpiChange: year-on-year change of the latest month, one decimal", () => {
  // Seoul values from KOSIS DT_1J22003 (2026-12-04).
  const rows = [
    { month: "2025-10-01", index: 116.63 },
    { month: "2025-11-01", index: 116.33 },
    { month: "2026-10-01", index: 119.53 },
    { month: "2026-11-01", index: 119.22 },
  ];
  assert.deepEqual(cpiChange(rows, "2026-12-01"), { month: "2026-11-01", pct: 2.5 });
  // Latest month without its year-ago pair: no figure.
  assert.equal(cpiChange(rows.filter((r) => r.month !== "2025-11-01"), "2026-12-01"), null);
  // Too old to show (more than CPI_MAX_AGE_MONTHS before the current month).
  assert.equal(cpiChange(rows, "2027-03-01"), null);
  assert.deepEqual(cpiChange(rows, "2027-02-01"), { month: "2026-11-01", pct: 2.5 });
  assert.equal(cpiChange([], "2026-12-01"), null);
  assert.deepEqual(
    cpiChange([{ month: "2025-11-01", index: 100 }, { month: "2026-11-01", index: 99.96 }], "2026-12-01"),
    { month: "2026-11-01", pct: 0 },
  );
});
