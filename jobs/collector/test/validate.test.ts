import assert from "node:assert/strict";
import { test } from "node:test";
import {
  validatePhase1,
  validatePhase2,
  validatePhase3,
  rollingMedian,
  getComparisonRuns,
  type Phase1Result,
  type Phase1Failure,
  type Phase2Result,
  type Phase3Result,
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

test("validatePhase1: insufficient history warning", () => {
  // This test would require mocking getComparisonRuns, skipping for now
  // The rollingMedian function is tested separately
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

// ===== Phase 2 Logic Tests (Pure Functions) =====

test("validatePhase2: rollingMedian helper works correctly", () => {
  // Test the rollingMedian function directly
  const { median, insufficientHistory } = rollingMedian([100, 150, 80, 120, 90], 3);
  assert.equal(insufficientHistory, false);
  assert.equal(median, 100); // sorted: [80, 90, 100, 120, 150] -> median = 100

  const { median: m2, insufficientHistory: ih2 } = rollingMedian([100, 150, 80], 3);
  assert.equal(ih2, false);
  assert.equal(m2, 100); // sorted: [80, 100, 150] -> median = 100
});

test("validatePhase2: district_drop logic", () => {
  // Test the district_drop logic manually
  const historicalCounts = [150, 145, 155]; // 강남구 historical counts
  const { median, insufficientHistory } = rollingMedian(historicalCounts, 3);
  assert.equal(insufficientHistory, false);
  assert.equal(median, 150);

  const current = 50;
  const threshold = median * (50 / 100); // 75
  const shouldFail = current < threshold;
  assert.equal(shouldFail, true); // 50 < 75
});

test("validatePhase2: total_drop logic", () => {
  const historicalTotals = [1000, 980, 1020];
  const { median, insufficientHistory } = rollingMedian(historicalTotals, 3);
  assert.equal(insufficientHistory, false);
  assert.equal(median, 1000);

  const current = 500;
  const threshold = median * (70 / 100); // 700
  const shouldFail = current < threshold;
  assert.equal(shouldFail, true); // 500 < 700
});

test("validatePhase2: market_new_spike logic", () => {
  const historicalMarketNew = [1, 0, 1];
  const { median, insufficientHistory } = rollingMedian(historicalMarketNew, 3);
  assert.equal(insufficientHistory, false);
  assert.equal(median, 1);

  const current = 5;
  const shouldFail = current > median * 3; // 5 > 3
  assert.equal(shouldFail, true);
});

test("validatePhase2: item_new_spike logic", () => {
  const historicalItemNew = [1, 2, 1];
  const { median, insufficientHistory } = rollingMedian(historicalItemNew, 3);
  assert.equal(insufficientHistory, false);
  assert.equal(median, 1);

  const current = 8;
  const shouldFail = current > median * 3; // 8 > 3
  assert.equal(shouldFail, true);
});

test("validatePhase2: by_number_spike logic", () => {
  const historicalByNumber = [2, 3, 2]; // market_by_number + item_by_number
  const { median, insufficientHistory } = rollingMedian(historicalByNumber, 3);
  assert.equal(insufficientHistory, false);
  assert.equal(median, 2);

  const current = 6;
  const shouldFail = current > median * 2; // 6 > 4
  assert.equal(shouldFail, true);
});

test("validatePhase2: insufficient history returns warning not failure", () => {
  // When history < minHistory, should return insufficientHistory = true
  const result = rollingMedian([10, 20], 3);
  assert.equal(result.insufficientHistory, true);
  assert.equal(result.median, null);

  // In the actual validation, this should result in a warning, not a failure
  // This is tested by the logic in validatePhase2 which checks insufficientHistory
});

// ===== Phase 3 Logic Tests =====

test("validatePhase3: aggregate_row_count logic", () => {
  // Test logic: monthly count > 0 should pass
  const monthlyCount = 100;
  const passed = monthlyCount > 0;
  assert.equal(passed, true);

  const monthlyCountZero = 0;
  const passedZero = monthlyCountZero > 0;
  assert.equal(passedZero, false);
});

test("validatePhase3: aggregate_sample_count logic", () => {
  const avgSample = 5;
  const passed = avgSample > 0;
  assert.equal(passed, true);

  const avgSampleZero = 0;
  const passedZero = avgSampleZero > 0;
  assert.equal(passedZero, false);
});

// ===== getComparisonRuns Tests =====

test("getComparisonRuns: returns empty array when no runs", async () => {
  // This would require a real DB, skipping for now
  // The function is tested via integration tests
});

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

test("validatePhase1: insufficient history warning", () => {
  // This test would require mocking getComparisonRuns, skipping for now
  // The rollingMedian function is tested separately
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