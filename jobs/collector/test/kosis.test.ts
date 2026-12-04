import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCpi } from "../src/sources/kosis.ts";

test("parseCpi reads KOSIS rows (as returned on 2026-12-04), oldest first", () => {
  const body = [
    { C1: "T11", C1_NM: "서울특별시", ITM_ID: "T", PRD_DE: "202611", DT: "119.22", TBL_ID: "DT_1J22003" },
    { C1: "T11", C1_NM: "서울특별시", ITM_ID: "T", PRD_DE: "202610", DT: "119.53", TBL_ID: "DT_1J22003" },
    { C1: "T11", PRD_DE: "202609", DT: "-" },
  ];
  assert.deepEqual(parseCpi(body, "서울특별시"), [
    { region: "서울특별시", month: "2026-10-01", index: 119.53 },
    { region: "서울특별시", month: "2026-11-01", index: 119.22 },
  ]);
});

test("parseCpi throws on a KOSIS error object", () => {
  assert.throws(() => parseCpi({ err: "21", errMsg: "잘못된 요청 변수를 호출하였습니다." }, "서울특별시"), /KOSIS error 21/);
});
