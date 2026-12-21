import assert from "node:assert/strict";
import { test } from "node:test";
import { formatChange, formatPrice, formatWon, monthLabel, shortDate } from "./format";

test("prices stay in won in both languages (spec 007 FR-08)", () => {
  assert.equal(formatWon(1234.4), "1,234");
  assert.equal(formatPrice(1200, "ko"), "1,200원");
  assert.equal(formatPrice(1200, "en"), "₩1,200");
  assert.equal(formatChange(1200, "ko"), "+1,200원");
  assert.equal(formatChange(-300, "en"), "-₩300");
  assert.equal(formatChange(0, "en"), "₩0");
  assert.equal(formatPrice(1200, "ja"), "1,200ウォン");
  assert.equal(formatChange(-300, "ja"), "-300ウォン");
});

test("dates", () => {
  assert.equal(shortDate("2026-11-02", "ko"), "11/2");
  assert.equal(shortDate("2026-11-02", "en"), "Nov 2");
  assert.equal(monthLabel("2026-06-01", "ko"), "6월");
  assert.equal(monthLabel("2026-06-01", "en"), "Jun");
  assert.equal(shortDate("2026-11-02", "ja"), "11/2");
  assert.equal(monthLabel("2026-06-01", "ja"), "6月");
});
