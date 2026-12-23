import assert from "node:assert/strict";
import test from "node:test";
import type { DistrictRow, Stat } from "@/entities/price";
import { districtComparison, priceAxis } from "./comparison";

const stat = (price: number | null): Stat => ({ price, change: null, pct: null, n: 0, prevN: 0, usualPct: null, yoyPct: null });
const row = (slug: string, all: number | null, mart: number | null): DistrictRow => ({
  slug, name: slug, stats: { all: stat(all), mart: stat(mart), traditional: stat(null) },
});

test("a shared zero-based integer won scale covers all positive prices", () => {
  assert.deepEqual(priceAxis([0, 4475, 4694]), { max: 6000, ticks: [0, 2000, 4000, 6000] });
  for (const n of [1, 2, 3, 10, 607, 10000, 7000000]) {
    const axis = priceAxis([n])!;
    assert.ok(axis.max >= n);
    assert.equal(axis.ticks[0], 0);
    assert.equal(axis.ticks.at(-1), axis.max);
    assert.ok(axis.ticks.every(Number.isInteger));
    assert.ok(axis.ticks.length <= 4);
  }
  assert.equal(priceAxis([]), null);
  assert.equal(priceAxis([0]), null);
});

test("selected market sorts all surveyed rows, including zero, before missing rows; Seoul is not a district", () => {
  const rows = [row("a", null, 100), row("b", 200, 50), row("c", 0, null), row("seoul", 9999, 70)];
  const data = districtComparison(rows, "all", "b");
  assert.deepEqual(data.districts.map(r => r.slug), ["c", "b", "a"]);
  assert.equal(data.homeRow, rows[1]);
  assert.equal(data.seoul, rows[3]);
  assert.equal(data.axis?.max, 200);
  assert.deepEqual(districtComparison(rows, "mart", "").districts.map(r => r.slug), ["b", "a", "c"]);
  for (const home of ["seoul", "", "missing"]) assert.equal(districtComparison(rows, "all", home).homeRow, undefined);
  assert.equal(districtComparison(rows, "traditional", "").axis, null);
  assert.deepEqual(rows.map(r => r.slug), ["a", "b", "c", "seoul"]);
});
