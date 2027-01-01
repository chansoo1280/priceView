import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanRow } from "../src/clean/clean.ts";
import { decodeEntities, parsePrice } from "../src/clean/normalize.ts";

test("review 06a: malformed Unicode entity must not crash row normalization", () => {
  // An invalid numeric entity may be retained or rejected, but it must not turn
  // malformed input into a RangeError that aborts collection of other rows.
  assert.doesNotThrow(() => decodeEntities("&#1114112;"));
  assert.doesNotThrow(() => decodeEntities("&#x110000;"));
});

test("review 06b: cleanRow rejects prices that cannot fit prices.price (PostgreSQL integer)", () => {
  assert.equal(parsePrice("2147483647"), 2147483647); // maximum int4
  const row = cleanRow({
    marketNo: "7", marketName: "망원시장", itemNo: "21", itemName: "배추",
    surveyDate: "2026-12-20", price: "2147483648",
  }, new Date("2026-12-23T00:00:00Z"));
  assert.deepEqual(row, { ok: false, reason: "bad_price" });
});
