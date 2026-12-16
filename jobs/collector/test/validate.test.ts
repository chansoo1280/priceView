import assert from "node:assert/strict";
import { test } from "node:test";
import {
  validatePhase1,
  rollingMedian,
  evaluatePhase2,
  summarize,
  daysBetween,
  VALIDATION,
  BLOCKING_CHECKS,
  type CollectionSummary,
  type Phase2Input,
} from "../src/validate.ts";
import type { CleanBatch } from "../src/pipeline.ts";
import type { CleanRow, RejectReason } from "../src/clean/clean.ts";
import type { RawRow } from "../src/sources/fields.ts";

function createMockBatch(overrides: Partial<CleanBatch> = {}): CleanBatch {
  const now = new Date().toISOString().split("T")[0] ?? new Date().toISOString().slice(0, 10);
  const baseRows: CleanRow[] = [
    { sn: "1", marketNo: "1", marketName: "시장1", marketTypeCode: "1", marketTypeName: "전통시장", districtCode: "11", districtName: "종로구", itemNo: "1", itemName: "배추", unit: "1포기", price: 3000, surveyDate: now, remark: null, monthMismatch: false },
    { sn: "2", marketNo: "2", marketName: "시장2", marketTypeCode: "2", marketTypeName: "대형마트", districtCode: "11", districtName: "종로구", itemNo: "2", itemName: "무", unit: "1개", price: 2000, surveyDate: now, remark: null, monthMismatch: false },
  ];
  return {
    rows: baseRows,
    rejected: [],
    report: {
      detail: "test",
      rowsRead: 2,
      rowsKept: 2,
      duplicates: 0,
      duplicateConflicts: 0,
      monthMismatch: 0,
      marketNamesFilled: 0,
      rejected: {},
      rejectedSamples: {},
      dateRange: [now, now],
      markets: 2,
      items: 2,
      districts: 1,
      districtRows: { "종로구": 2 },
      ...overrides.report,
    },
    ...overrides,
  };
}

function createMockRawRow(overrides: Partial<RawRow> = {}): RawRow {
  return {
    sn: "1",
    marketNo: "1",
    marketName: "시장1",
    marketTypeCode: "1",
    marketTypeName: "전통시장",
    districtCode: "11",
    districtName: "종로구",
    itemNo: "1",
    itemName: "배추",
    unit: "1포기",
    price: "3000",
    yearMonth: "2026-11",
    surveyDate: "2026-11-15",
    remark: undefined,
    ...overrides,
  };
}

// ===== Phase 1 Tests =====

test("validatePhase1: passes for clean batch", () => {
  const batch = createMockBatch();
  const result = validatePhase1(batch);

  assert.equal(result.checksRun, 4);
  assert.equal(result.checksPassed, 4);
  assert.equal(result.checksFailed, 0);
  assert.ok(result.durationMs >= 0);
  assert.equal(result.failures.length, 0);
});

test("validatePhase1: fails on missing required fields", () => {
  const batch = createMockBatch({
    rows: [
      { sn: "1", marketNo: "", marketName: "시장1", marketTypeCode: "1", marketTypeName: "전통시장", districtCode: "11", districtName: "종로구", itemNo: "1", itemName: "배추", unit: "1포기", price: 3000, surveyDate: "2026-11-15", remark: null, monthMismatch: false },
    ],
    rejected: [],
    report: { detail: "test", rowsRead: 1, rowsKept: 1, duplicates: 0, duplicateConflicts: 0, monthMismatch: 0, marketNamesFilled: 0, rejected: {}, rejectedSamples: {}, dateRange: null, markets: 1, items: 1, districts: 1, districtRows: { "종로구": 1 } },
  });
  const result = validatePhase1(batch);

  assert.equal(result.checksRun, 4);
  assert.ok(result.checksFailed > 0);
  assert.ok(result.failures.some((f) => f.check === "required_fields"));
});

test("validatePhase1: fails on invalid date", () => {
  const batch = createMockBatch({
    rows: [
      { sn: "1", marketNo: "1", marketName: "시장1", marketTypeCode: "1", marketTypeName: "전통시장", districtCode: "11", districtName: "종로구", itemNo: "1", itemName: "배추", unit: "1포기", price: 3000, surveyDate: "invalid-date", remark: null, monthMismatch: false },
    ],
    rejected: [],
    report: { detail: "test", rowsRead: 1, rowsKept: 1, duplicates: 0, duplicateConflicts: 0, monthMismatch: 0, marketNamesFilled: 0, rejected: {}, rejectedSamples: {}, dateRange: null, markets: 1, items: 1, districts: 1, districtRows: { "종로구": 1 } },
  });
  const result = validatePhase1(batch);

  assert.ok(result.failures.some((f) => f.check === "valid_date"));
});

test("validatePhase1: fails on invalid price", () => {
  const batch = createMockBatch({
    rows: [
      { sn: "1", marketNo: "1", marketName: "시장1", marketTypeCode: "1", marketTypeName: "전통시장", districtCode: "11", districtName: "종로구", itemNo: "1", itemName: "배추", unit: "1포기", price: -100, surveyDate: "2026-11-15", remark: null, monthMismatch: false },
    ],
    rejected: [],
    report: { detail: "test", rowsRead: 1, rowsKept: 1, duplicates: 0, duplicateConflicts: 0, monthMismatch: 0, marketNamesFilled: 0, rejected: {}, rejectedSamples: {}, dateRange: null, markets: 1, items: 1, districts: 1, districtRows: { "종로구": 1 } },
  });
  const result = validatePhase1(batch);

  assert.ok(result.failures.some((f) => f.check === "valid_price"));
});

test("validatePhase1: detects duplicate conflicts", () => {
  const now = new Date().toISOString().split("T")[0] ?? new Date().toISOString().slice(0, 10);
  const batch = createMockBatch({
    rows: [
      { sn: "1", marketNo: "1", marketName: "시장1", marketTypeCode: "1", marketTypeName: "전통시장", districtCode: "11", districtName: "종로구", itemNo: "1", itemName: "배추", unit: "1포기", price: 3000, surveyDate: now, remark: null, monthMismatch: false },
      { sn: "2", marketNo: "1", marketName: "시장1", marketTypeCode: "1", marketTypeName: "전통시장", districtCode: "11", districtName: "종로구", itemNo: "1", itemName: "배추", unit: "1포기", price: 3500, surveyDate: now, remark: null, monthMismatch: false },
    ],
    rejected: [],
    report: { detail: "test", rowsRead: 2, rowsKept: 2, duplicates: 0, duplicateConflicts: 0, monthMismatch: 0, marketNamesFilled: 0, rejected: {}, rejectedSamples: {}, dateRange: [now, now], markets: 1, items: 1, districts: 1, districtRows: { "종로구": 2 } },
  });
  const result = validatePhase1(batch);

  assert.ok(result.failures.some((f) => f.check === "duplicate_conflict"));
  assert.ok(result.checksFailed > 0);
});

// ===== rollingMedian Tests =====

test("rollingMedian: odd count returns middle value", () => {
  const result = rollingMedian([10, 20, 30, 40, 50]);
  assert.equal(result.median, 30);
  assert.equal(result.insufficientHistory, false);
});

test("rollingMedian: even count returns average of middle two", () => {
  const result = rollingMedian([10, 20, 30, 40]);
  assert.equal(result.median, 25);
  assert.equal(result.insufficientHistory, false);
});

test("rollingMedian: single value with minHistory=1", () => {
  const result = rollingMedian([42], 1);
  assert.equal(result.median, 42);
  assert.equal(result.insufficientHistory, false);
});

test("rollingMedian: insufficient history", () => {
  const result = rollingMedian([10, 20], 3);
  assert.equal(result.median, null);
  assert.equal(result.insufficientHistory, true);
});

test("rollingMedian: empty array", () => {
  const result = rollingMedian([], 3);
  assert.equal(result.median, null);
  assert.equal(result.insufficientHistory, true);
});

test("rollingMedian: custom minHistory", () => {
  const result = rollingMedian([1, 2, 3], 2);
  assert.equal(result.median, 2);
  assert.equal(result.insufficientHistory, false);
});

// ===== Phase 2 (post-store) =====

function summary(overrides: Partial<CollectionSummary> = {}): CollectionSummary {
  return {
    rowsStored: 1000,
    rowsRead: 1000,
    rowsRejected: 0,
    districtRows: { 강남구: 500, 종로구: 500 },
    resolve: { marketNew: 1, itemNew: 1, byNumber: 1 },
    ...overrides,
  };
}

function input(overrides: Partial<Phase2Input> = {}): Phase2Input {
  return {
    current: summary(),
    history: [summary(), summary(), summary()],
    latestSurvey: "2026-12-10",
    today: "2026-12-16",
    ...overrides,
  };
}

const checks = (fs: { check: string }[]) => fs.map((f) => f.check);

test("thresholds follow the 2026-12-12 decisions", () => {
  assert.equal(VALIDATION.staleSurveyDays, 21);
  assert.equal(VALIDATION.totalDropMinRatio, 0.7);
  assert.equal(VALIDATION.districtDropMinRatio, 0.5);
  assert.equal(VALIDATION.rejectRatioMax, 0.05);
  assert.deepEqual([...BLOCKING_CHECKS].sort(), ["district_zero_rows", "total_drop"]);
});

test("evaluatePhase2: normal collection passes with no findings", () => {
  const r = evaluatePhase2(input());
  assert.equal(r.passed, true);
  assert.deepEqual(r.blocking, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.skipped, []);
});

test("evaluatePhase2: a district with 0 rows blocks", () => {
  const r = evaluatePhase2(input({ current: summary({ districtRows: { 강남구: 1000, 종로구: 0 } }) }));
  assert.equal(r.passed, false);
  assert.deepEqual(r.blocking, [{ check: "district_zero_rows", district: "종로구", actual: 0, expected: 1 }]);
});

test("evaluatePhase2: district_zero_rows blocks even without history", () => {
  const r = evaluatePhase2(input({ history: [], current: summary({ districtRows: { 강남구: 0 } }) }));
  assert.equal(r.passed, false);
  assert.deepEqual(checks(r.blocking), ["district_zero_rows"]);
});

test("evaluatePhase2: total below 70% of the median blocks, at 70% it passes", () => {
  const low = evaluatePhase2(input({ current: summary({ rowsStored: 699, districtRows: { 강남구: 350, 종로구: 349 } }) }));
  assert.equal(low.passed, false);
  assert.deepEqual(low.blocking, [{ check: "total_drop", district: undefined, actual: 699, expected: 1000 }]);
  const edge = evaluatePhase2(input({ current: summary({ rowsStored: 700, districtRows: { 강남구: 350, 종로구: 350 } }) }));
  assert.equal(edge.passed, true);
});

test("evaluatePhase2: one district below 50% only warns", () => {
  const r = evaluatePhase2(input({ current: summary({ rowsStored: 1000, districtRows: { 강남구: 800, 종로구: 200 } }) }));
  assert.equal(r.passed, true);
  assert.deepEqual(r.warnings, [{ check: "district_drop", district: "종로구", actual: 200, expected: 500 }]);
});

test("evaluatePhase2: newest survey older than 21 days only warns", () => {
  assert.deepEqual(evaluatePhase2(input({ latestSurvey: "2026-11-25" })).warnings, []); // 21 days
  const r = evaluatePhase2(input({ latestSurvey: "2026-11-24" })); // 22 days
  assert.equal(r.passed, true);
  assert.deepEqual(r.warnings, [{ check: "stale_latest_survey", actual: 22, expected: 21 }]);
});

test("evaluatePhase2: reject ratio above 5% only warns", () => {
  assert.deepEqual(evaluatePhase2(input({ current: summary({ rowsRead: 1000, rowsRejected: 50 }) })).warnings, []);
  const r = evaluatePhase2(input({ current: summary({ rowsRead: 1000, rowsRejected: 51 }) }));
  assert.equal(r.passed, true);
  assert.deepEqual(checks(r.warnings), ["reject_ratio_spike"]);
  assert.equal(r.warnings[0]!.actual, 5.1);
});

test("evaluatePhase2: mapping spikes only warn", () => {
  const r = evaluatePhase2(input({ current: summary({ resolve: { marketNew: 4, itemNew: 3, byNumber: 3 } }) }));
  assert.equal(r.passed, true);
  assert.deepEqual(checks(r.warnings), ["market_new_spike", "by_number_spike"]);
});

test("evaluatePhase2: fewer than 3 past collections skips history checks", () => {
  const r = evaluatePhase2(input({ history: [summary(), summary()], current: summary({ rowsStored: 10, districtRows: { 강남구: 5, 종로구: 5 } }) }));
  assert.equal(r.passed, true);
  assert.deepEqual(r.warnings, []);
  assert.ok(r.skipped.some((s) => s.check === "total_drop" && s.reason === "insufficient_history"));
  assert.ok(r.skipped.some((s) => s.check === "district_drop"));
  assert.equal(r.skipped.filter((s) => s.check === "district_drop").length, 1);
});

test("evaluatePhase2: past collections without resolver counts skip spike checks", () => {
  const old = summary({ resolve: null });
  const r = evaluatePhase2(input({ history: [old, old, old], current: summary({ resolve: { marketNew: 50, itemNew: 50, byNumber: 50 } }) }));
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.skipped.map((s) => s.check), ["market_new_spike", "item_new_spike", "by_number_spike"]);
});

test("evaluatePhase2: only the newest 12 past collections count", () => {
  const history = [...Array(12).fill(summary()), ...Array(20).fill(summary({ rowsStored: 100_000 }))];
  const r = evaluatePhase2(input({ history, current: summary({ rowsStored: 800, districtRows: { 강남구: 400, 종로구: 400 } }) }));
  assert.equal(r.passed, true);
});

test("summarize: sums batches per district and keeps requested districts with 0", () => {
  const run = (district: string, stored: number) => ({ id: 1, day: "2026-12-16", district, rows_read: stored + 1, rows_upserted: stored, rows_rejected: 1, resolve: null });
  const s = summarize([run("강남구", 10), run("강남구", 5), run("종로구", 3)], ["강남구", "종로구", "중구"]);
  assert.deepEqual(s.districtRows, { 강남구: 15, 종로구: 3, 중구: 0 });
  assert.equal(s.rowsStored, 18);
  assert.equal(s.rowsRead, 21);
  assert.equal(s.rowsRejected, 3);
});

test("daysBetween counts calendar days", () => {
  assert.equal(daysBetween("2026-11-25", "2026-12-16"), 21);
  assert.equal(daysBetween("2026-12-16", "2026-12-16"), 0);
});
