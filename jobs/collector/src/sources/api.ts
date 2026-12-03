import { mapHeaders, toRawRow, type RawRow } from "./fields.ts";

/**
 * OA-1170 ListNecessariesPricesService.
 * URL: /{KEY}/json/ListNecessariesPricesService/{start}/{end}/{ITEM_NAME}/{YM}/{MRKT_TYPE_SE_NM}/{SGG_NM}
 * A skipped positional filter is sent as "%20". At most 1000 rows per request.
 * Deep paging over the whole set is unreliable, so we always filter by month AND district.
 */
const SERVICE = "ListNecessariesPricesService";
const BASE = "http://openapi.seoul.go.kr:8088";
const PAGE = 1000;

export const SEOUL_DISTRICTS = [
  "종로구", "중구", "용산구", "성동구", "광진구", "동대문구", "중랑구", "성북구", "강북구",
  "도봉구", "노원구", "은평구", "서대문구", "마포구", "양천구", "강서구", "구로구", "금천구",
  "영등포구", "동작구", "관악구", "서초구", "강남구", "송파구", "강동구",
] as const;

/** Format of the YM filter value: "YYYY-MM" (confirmed 2026-12-03). The API only has 2025-01 onward. */
export function formatYm(ym: string): string {
  return ym;
}

interface ApiBody {
  [SERVICE]?: {
    list_total_count: number;
    RESULT: { CODE: string; MESSAGE: string };
    row?: Record<string, unknown>[];
  };
  RESULT?: { CODE: string; MESSAGE: string };
}

class ApiError extends Error {}

async function fetchJson(url: string, attempts = 4): Promise<ApiBody> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as ApiBody;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** i));
    }
  }
  // Never include the URL: it contains the API key.
  throw new ApiError(`Seoul API request failed after ${attempts} attempts: ${String(lastErr)}`);
}

export interface ApiQuery {
  ym: string; // YYYY-MM
  district: string;
}

/** All rows for one month in one district, every page. */
export async function fetchMonthDistrict(apiKey: string, q: ApiQuery): Promise<RawRow[]> {
  const filters = ["%20", encodeURIComponent(formatYm(q.ym)), "%20", encodeURIComponent(q.district)].join("/");
  const rows: RawRow[] = [];
  let total = Infinity;
  for (let start = 1; start <= total; start += PAGE) {
    const url = `${BASE}/${apiKey}/json/${SERVICE}/${start}/${start + PAGE - 1}/${filters}`;
    const body = await fetchJson(url);
    const svc = body[SERVICE];
    const code = svc?.RESULT.CODE ?? body.RESULT?.CODE ?? "UNKNOWN";
    if (code === "INFO-200") break; // no data
    if (code !== "INFO-000" || !svc) {
      throw new ApiError(`Seoul API ${code}: ${svc?.RESULT.MESSAGE ?? body.RESULT?.MESSAGE ?? ""}`);
    }
    total = svc.list_total_count;
    const page = svc.row ?? [];
    if (page.length === 0) break;
    const { mapping, missingRequired } = mapHeaders(Object.keys(page[0]!));
    if (missingRequired.length > 0) {
      throw new ApiError(`API response is missing field(s) ${missingRequired.join(", ")}; schema changed?`);
    }
    for (const r of page) rows.push(toRawRow(r, mapping));
  }
  return rows;
}

/** YYYY-MM strings from `from` to `to`, inclusive. */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number) as [number, number];
  const [ty, tm] = to.split("-").map(Number) as [number, number];
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) [y, m] = [y + 1, 1];
  }
  return out;
}

/** Fetch every district for each month, sequentially (be gentle with the API). */
export async function* fetchMonths(apiKey: string, months: string[], districts: readonly string[] = SEOUL_DISTRICTS) {
  for (const ym of months) {
    for (const district of districts) {
      const rows = await fetchMonthDistrict(apiKey, { ym, district });
      yield { ym, district, rows };
    }
  }
}
