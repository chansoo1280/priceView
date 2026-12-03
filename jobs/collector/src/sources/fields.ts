/**
 * One raw row from any source, mapped onto common field names.
 * Every value is the untouched source string (or undefined); cleaning happens later.
 */
export interface RawRow {
  sn?: string;
  marketNo?: string;
  marketName?: string;
  marketTypeCode?: string;
  marketTypeName?: string;
  districtCode?: string;
  districtName?: string;
  itemNo?: string;
  itemName?: string;
  unit?: string;
  price?: string;
  yearMonth?: string;
  surveyDate?: string;
  remark?: string;
}

export type RawField = keyof RawRow;

/**
 * Known names for each field. The API was renamed (2025-), the yearly CSVs and the
 * AI dataset (OA-23055) still use older names, and CSV headers may be Korean.
 * Matching ignores case, spaces and punctuation (see headerKey).
 * If a CSV fails with "unmapped required field", add its header here.
 */
export const FIELD_ALIASES: Record<RawField, string[]> = {
  sn: ["SN", "P_SEQ", "일련번호"],
  marketNo: ["MRKT_MART_NO", "M_SEQ", "시장/마트 번호", "시장마트번호"],
  marketName: ["MRKT_MART_NM", "M_NAME", "시장/마트 이름", "시장마트이름", "시장/마트명"],
  marketTypeCode: ["MRKT_TYPE_SE_CD", "M_TYPE_CODE", "시장유형 구분 코드", "시장유형구분(시장/마트)코드"],
  marketTypeName: ["MRKT_TYPE_SE_NM", "M_TYPE_NAME", "시장유형 구분 이름", "시장유형구분(시장/마트)이름"],
  districtCode: ["SGG_CD", "M_GU_CODE", "자치구 코드", "자치구코드"],
  districtName: ["SGG_NM", "M_GU_NAME", "자치구 이름", "자치구이름", "자치구명"],
  itemNo: ["ITEM_NO", "A_SEQ", "품목 번호", "품목번호"],
  itemName: ["ITEM_NAME", "A_NAME", "품목 이름", "품목이름", "품목명"],
  unit: ["UNIT", "A_UNIT", "실판매규격", "단위"],
  price: ["PRC", "A_PRICE", "가격(원)", "가격"],
  yearMonth: ["YM", "P_YEAR_MONTH", "년도-월", "년월"],
  surveyDate: ["CHCK_YMD", "P_DATE", "점검일자", "조사일자"],
  remark: ["RMRK", "ADD_COL", "비고"],
};

/** Without these a row cannot be keyed; a source that lacks a column for one is unusable. */
export const REQUIRED_FIELDS: RawField[] = ["marketNo", "marketName", "itemNo", "itemName", "price", "surveyDate"];

export function headerKey(header: string): string {
  return header
    .normalize("NFKC")
    .replace(/^﻿/, "")
    .toLowerCase()
    .replace(/[\s_\-/().]/g, "");
}

const LOOKUP = new Map<string, RawField>();
for (const [field, names] of Object.entries(FIELD_ALIASES) as [RawField, string[]][]) {
  for (const name of names) LOOKUP.set(headerKey(name), field);
}

/** Map source column names to RawRow fields. Unknown columns are returned separately. */
export function mapHeaders(headers: string[]) {
  const mapping = new Map<string, RawField>();
  const unknown: string[] = [];
  for (const h of headers) {
    const field = LOOKUP.get(headerKey(h));
    if (field && ![...mapping.values()].includes(field)) mapping.set(h, field);
    else unknown.push(h);
  }
  const mapped = new Set(mapping.values());
  const missingRequired = REQUIRED_FIELDS.filter((f) => !mapped.has(f));
  return { mapping, unknown, missingRequired };
}

export function toRawRow(record: Record<string, unknown>, mapping: Map<string, RawField>): RawRow {
  const row: RawRow = {};
  for (const [header, field] of mapping) {
    const v = record[header];
    if (v !== undefined && v !== null) row[field] = String(v);
  }
  return row;
}
