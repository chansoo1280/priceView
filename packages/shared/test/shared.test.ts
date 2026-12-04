import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, addMonths, kstMonthStart, kstToday, monthRange, monthsBack } from "../src/dates.ts";
import { DISTRICT_NAMES, districtByName, marketKeyByName } from "../src/districts.ts";

test("kstToday and kstMonthStart use Korea time", () => {
  const utc = Date.parse("2026-11-30T16:00:00Z"); // 2026-12-01 01:00 KST
  assert.equal(kstToday(utc), "2026-12-01");
  assert.equal(kstMonthStart(utc), "2026-12-01");
});

test("addDays crosses months and years", () => {
  assert.equal(addDays("2026-12-29", 6), "2027-01-04");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("addMonths and monthsBack", () => {
  assert.equal(addMonths("2026-12-03", -15), "2025-09-01");
  assert.equal(addMonths("2026-01-01", 1), "2026-02-01");
  assert.deepEqual(monthsBack("2026-02-01", 3), ["2025-12-01", "2026-01-01", "2026-02-01"]);
});

test("monthRange crosses years", () => {
  assert.deepEqual(monthRange("2025-11", "2026-02"), ["2025-11", "2025-12", "2026-01", "2026-02"]);
});

test("districts and market types", () => {
  assert.equal(DISTRICT_NAMES.length, 25);
  assert.ok(!DISTRICT_NAMES.includes("서울 전체"));
  assert.equal(districtByName("마포구")?.slug, "mapo");
  assert.equal(marketKeyByName("전통시장"), "traditional");
  assert.equal(marketKeyByName("대형마트"), "mart");
  assert.equal(marketKeyByName("전체"), undefined);
});
