import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanRow, dedupe, type CleanRow } from "../src/clean/clean.ts";
import { normNo, normText, normUnit, parseDate, parsePrice, parseYearMonth } from "../src/clean/normalize.ts";
import { mapHeaders } from "../src/sources/fields.ts";
import { decodeCsv } from "../src/sources/csv.ts";
import { monthRange } from "../src/sources/api.ts";

const today = new Date("2026-12-03T00:00:00Z");

test("normText unifies width, spaces and brackets", () => {
  assert.equal(normText("  배추　 (1포기) "), "배추(1포기)");
  assert.equal(normText("ＡＢＣ마트​"), "ABC마트");
  assert.equal(normText(undefined), "");
});

test("normNo and normUnit", () => {
  assert.equal(normNo("012"), "12");
  assert.equal(normNo("12.0"), "12");
  assert.equal(normNo("A12"), "A12");
  assert.equal(normUnit("1 KG"), "1kg");
  assert.equal(normUnit("1 포기"), "1포기");
});

test("parsePrice", () => {
  assert.equal(parsePrice("3,500"), 3500);
  assert.equal(parsePrice("3500원"), 3500);
  assert.equal(parsePrice("0"), null);
  assert.equal(parsePrice("-100"), null);
  assert.equal(parsePrice("abc"), null);
  assert.equal(parsePrice(""), null);
});

test("parseDate accepts common formats and rejects impossible dates", () => {
  assert.equal(parseDate("2025-11-25", today), "2025-11-25");
  assert.equal(parseDate("20251125", today), "2025-11-25");
  assert.equal(parseDate("2025.1.5", today), "2025-01-05");
  assert.equal(parseDate("2025-11-25 00:00:00", today), "2025-11-25");
  assert.equal(parseDate("2025-02-30", today), null);
  assert.equal(parseDate("2052-11-25", today), null);
  assert.equal(parseDate("1999-01-01", today), null);
});

test("parseYearMonth", () => {
  assert.equal(parseYearMonth("2025-11"), "2025-11");
  assert.equal(parseYearMonth("202511"), "2025-11");
  assert.equal(parseYearMonth("2025-13"), null);
});

const raw = {
  sn: "1",
  marketNo: "7",
  marketName: "망원시장",
  districtName: "마포구",
  marketTypeName: "전통시장",
  itemNo: "21",
  itemName: "배추",
  unit: "1 포기",
  price: "3,500",
  yearMonth: "2025-11",
  surveyDate: "2025-11-25",
};

test("cleanRow keeps a good row and reports reasons for bad ones", () => {
  const ok = cleanRow(raw, today);
  assert.ok(ok.ok);
  assert.equal(ok.row.price, 3500);
  assert.equal(ok.row.unit, "1포기");
  assert.equal(ok.row.monthMismatch, false);

  const cases: [Partial<typeof raw>, string][] = [
    [{ marketName: " " }, "missing_market"],
    [{ itemNo: "" }, "missing_item"],
    [{ surveyDate: "" }, "missing_date"],
    [{ surveyDate: "2025-13-01" }, "bad_date"],
    [{ price: "" }, "missing_price"],
    [{ price: "0" }, "bad_price"],
  ];
  for (const [patch, reason] of cases) {
    const res = cleanRow({ ...raw, ...patch }, today);
    assert.ok(!res.ok);
    assert.equal(res.reason, reason);
  }
  const mismatch = cleanRow({ ...raw, yearMonth: "2025-10" }, today);
  assert.ok(mismatch.ok && mismatch.row.monthMismatch);
});

test("dedupe keeps the row with the highest SN and counts conflicts", () => {
  const a = (cleanRow({ ...raw, sn: "5", price: "3000" }, today) as { row: CleanRow }).row;
  const b = (cleanRow({ ...raw, sn: "9", price: "3500" }, today) as { row: CleanRow }).row;
  const c = (cleanRow({ ...raw, sn: "2", price: "3500" }, today) as { row: CleanRow }).row;
  const res = dedupe([a, b, c]);
  assert.equal(res.rows.length, 1);
  assert.equal(res.rows[0]!.price, 3500);
  assert.equal(res.rows[0]!.sn, "9");
  assert.equal(res.duplicates, 2);
  assert.equal(res.conflicts, 1);
});

test("mapHeaders understands API, old and Korean column names", () => {
  for (const headers of [
    ["SN", "MRKT_MART_NO", "MRKT_MART_NM", "ITEM_NO", "ITEM_NAME", "UNIT", "PRC", "YM", "CHCK_YMD", "SGG_NM"],
    ["P_SEQ", "M_SEQ", "M_NAME", "A_SEQ", "A_NAME", "A_UNIT", "A_PRICE", "P_YEAR_MONTH", "P_DATE", "M_GU_NAME"],
    ["일련번호", "시장/마트 번호", "시장/마트 이름", "품목 번호", "품목 이름", "실판매규격", "가격(원)", "년도-월", "점검일자", "자치구 이름"],
  ]) {
    const { missingRequired, unknown } = mapHeaders(headers);
    assert.deepEqual(missingRequired, [], headers.join(","));
    assert.deepEqual(unknown, []);
  }
  assert.deepEqual(mapHeaders(["foo"]).missingRequired.length, 6);
});

test("decodeCsv detects UTF-8 BOM, UTF-8 and EUC-KR", () => {
  const text = "품목 이름\n배추\n";
  assert.equal(decodeCsv(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text)])).encoding, "utf-8-bom");
  assert.equal(decodeCsv(Buffer.from(text)).encoding, "utf-8");
  // "배추" in EUC-KR
  const euc = decodeCsv(Buffer.from([0xb9, 0xe8, 0xc3, 0xdf]));
  assert.equal(euc.encoding, "euc-kr");
  assert.equal(euc.text, "배추");
});

test("monthRange crosses years", () => {
  assert.deepEqual(monthRange("2025-11", "2026-02"), ["2025-11", "2025-12", "2026-01", "2026-02"]);
});

test("normText decodes (double-escaped) HTML entities", async () => {
  assert.equal(normText("마포&amp;middot;공덕시장"), "마포·공덕시장");
  assert.equal(normText("마포&middot;공덕시장"), "마포·공덕시장");
  assert.equal(normText("A&#38;B"), "A&B");
});

test("fillMarketNames borrows an unambiguous name for the same number and district", async () => {
  const { fillMarketNames } = await import("../src/pipeline.ts");
  const { rows, filled } = fillMarketNames([
    { marketNo: "31", marketName: "인왕시장", districtName: "서대문구" },
    { marketNo: "31", marketName: "", districtName: "서대문구" },
    { marketNo: "31", marketName: "", districtName: "중구" },
  ]);
  assert.equal(filled, 1);
  assert.equal(rows[1]!.marketName, "인왕시장");
  assert.equal(rows[2]!.marketName, "");
});

test("retentionStart keeps 15 whole months before the current month", async () => {
  const { retentionStart } = await import("../src/aggregate.ts");
  assert.equal(retentionStart("2026-12-03"), "2025-09-01");
  assert.equal(retentionStart("2026-03-31"), "2024-12-01");
});

test("aggregate retention keeps 18 weekly and 36 monthly whole months", async () => {
  const { retentionStart, WEEKLY_AGG_RETENTION_MONTHS, MONTHLY_AGG_RETENTION_MONTHS } = await import("../src/aggregate.ts");
  assert.equal(retentionStart("2026-12-03", WEEKLY_AGG_RETENTION_MONTHS), "2025-06-01");
  assert.equal(retentionStart("2026-12-03", MONTHLY_AGG_RETENTION_MONTHS), "2023-12-01");
});
