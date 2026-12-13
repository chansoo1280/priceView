/**
 * KOSIS OpenAPI (통계청): 시도별 소비자물가지수 (2020=100), monthly, 서울 총지수 only.
 * Feeds the one CPI line on the home screen. Env: KOSIS_API_KEY.
 *
 * statisticsParameterData returns a JSON array of rows (PRD_DE "YYYYMM", DT "117.45", C1_NM ...)
 * or, on failure, an object { err, errMsg }.
 */
const BASE = "https://kosis.kr/openapi/Param/statisticsParameterData.do";

/**
 * Table and codes, checked against the live API on 2026-12-04: DT_1J22003 소비자물가지수(2020=100)
 * has one classification level (시도별, T10 전국, T11 서울특별시) and one item, T 총지수.
 * There is no 전년동월비 item, so the change is computed from the index (web entities/price/model/compute.ts).
 * Sending objL2 makes KOSIS answer err 21.
 */
export const KOSIS_CPI = {
  orgId: "101",
  tblId: "DT_1J22003",
  itmId: "T",
  objL1: "T11",
  region: "서울특별시",
} as const;

/** Months fetched per run: 13 is enough for the year-on-year change; a few more cover revisions. */
export const KOSIS_MONTHS = 14;

export interface CpiRow {
  region: string;
  /** YYYY-MM-01 */
  month: string;
  index: number;
}

/** Rows from a statisticsParameterData answer. Throws on a KOSIS error object. Pure. */
export function parseCpi(body: unknown, region: string): CpiRow[] {
  if (!Array.isArray(body)) {
    const err = body as { err?: string; errMsg?: string } | null;
    throw new Error(`KOSIS error ${err?.err ?? "?"}: ${err?.errMsg ?? JSON.stringify(body).slice(0, 200)}`);
  }
  const out: CpiRow[] = [];
  for (const r of body as Record<string, unknown>[]) {
    const prd = String(r.PRD_DE ?? "");
    const value = Number(String(r.DT ?? "").replace(/,/g, ""));
    if (!/^\d{6}$/.test(prd) || !Number.isFinite(value) || value <= 0) continue;
    out.push({ region, month: `${prd.slice(0, 4)}-${prd.slice(4, 6)}-01`, index: value });
  }
  return out.sort((a, b) => a.month.localeCompare(b.month));
}

/** The last KOSIS_MONTHS months of 서울 총지수. The error never includes the URL (it holds the key). */
export async function fetchSeoulCpi(apiKey: string): Promise<CpiRow[]> {
  const q = new URLSearchParams({
    method: "getList",
    apiKey,
    orgId: KOSIS_CPI.orgId,
    tblId: KOSIS_CPI.tblId,
    itmId: KOSIS_CPI.itmId,
    objL1: KOSIS_CPI.objL1,
    prdSe: "M",
    newEstPrdCnt: String(KOSIS_MONTHS),
    format: "json",
    jsonVD: "Y",
  });
  let lastErr: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`${BASE}?${q}`, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parseCpi(await res.json(), KOSIS_CPI.region);
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
  throw new Error(`KOSIS request failed: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
}
