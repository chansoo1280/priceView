import { DISTRICT_NAMES } from "@priceview/shared/districts";
import { mapHeaders, toRawRow, type RawRow } from "./fields.ts";
import { incrementApiFetchCounter } from "../telemetry.ts";

/**
 * OA-1170 ListNecessariesPricesService.
 * URL: /{KEY}/json/ListNecessariesPricesService/{start}/{end}/{ITEM_NAME}/{YM}/{MRKT_TYPE_SE_NM}/{SGG_NM}
 * A skipped positional filter is sent as "%20". At most 1000 rows per request.
 * Deep paging over the whole set is unreliable, so we always filter by month AND district.
 */
const SERVICE = "ListNecessariesPricesService";
const BASE = "http://openapi.seoul.go.kr:8088";
const PAGE = 1000;

/** The 25 districts as the API spells them (shared with the web's district list). */
export const SEOUL_DISTRICTS = DISTRICT_NAMES;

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

interface FetchJsonOptions {
  district: string;
  ym: string;
  page: number;
  attempt: number;
  retryReason?: string;
}

/**
 * Sanitize URL for logging - remove API key and sensitive params
 */
function sanitizeUrl(url: string): string {
  // Remove API key from URL
  return url.replace(/\/[^/]{20,}\/json\//, "/[API_KEY]/json/");
}

/**
 * Log a structured JSON line for API request
 */
function logApiRequest(opts: FetchJsonOptions) {
  const logEntry = {
    stage: "api_fetch",
    district: opts.district,
    ym: opts.ym,
    page: opts.page,
    http_status: opts.attempt === 1 ? undefined : undefined, // will be set by caller
    latency_ms: undefined, // will be set by caller
    attempt: opts.attempt,
    retry_reason: opts.retryReason,
    rows_returned: undefined, // will be set by caller
    total_count: undefined, // will be set by caller
  };
  console.log(JSON.stringify(logEntry));
}

/**
 * Fetch JSON with retry logic and structured logging
 */
async function fetchJson(url: string, district: string, ym: string, page: number, attempts = 4): Promise<ApiBody> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    const attempt = i + 1;
    const startTime = Date.now();
    let retryReason: string | undefined;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      const latencyMs = Date.now() - startTime;
      if (!res.ok) {
        retryReason = `HTTP ${res.status}`;
        throw new Error(`HTTP ${res.status}`);
      }
      const body = (await res.json()) as ApiBody;
      
      // Log successful request
      incrementApiFetchCounter("requests_total");
      logApiRequest({
        district,
        ym,
        page,
        attempt,
        retryReason: undefined,
      });
      
      return body;
    } catch (err) {
      lastErr = err;
      const latencyMs = Date.now() - startTime;
      retryReason = err instanceof Error 
        ? (err.message.startsWith("HTTP") ? "http_error" : 
           err.name === "TimeoutError" || err.message.includes("timeout") ? "timeout" : 
           "network_error")
        : "unknown";
      
      // Log retry attempt
      if (attempt < attempts) {
        incrementApiFetchCounter("retries_total");
        logApiRequest({
          district,
          ym,
          page,
          attempt,
          retryReason,
        });
      }
      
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
    const page = Math.floor((start - 1) / PAGE) + 1;
    const url = `${BASE}/${apiKey}/json/${SERVICE}/${start}/${start + PAGE - 1}/${filters}`;
    const body = await fetchJson(url, q.district, q.ym, page);
    const svc = body[SERVICE];
    const code = svc?.RESULT.CODE ?? body.RESULT?.CODE ?? "UNKNOWN";
    if (code === "INFO-200") break; // no data
    if (code !== "INFO-000" || !svc) {
      throw new ApiError(`Seoul API ${code}: ${svc?.RESULT.MESSAGE ?? body.RESULT?.MESSAGE ?? ""}`);
    }
    total = svc.list_total_count;
    const pageRows = svc.row ?? [];
    if (pageRows.length === 0) break;
    const { mapping, missingRequired } = mapHeaders(Object.keys(pageRows[0]!));
    if (missingRequired.length > 0) {
      throw new ApiError(`API response is missing field(s) ${missingRequired.join(", ")}; schema changed?`);
    }
    for (const r of pageRows) rows.push(toRawRow(r, mapping));
  }
  return rows;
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