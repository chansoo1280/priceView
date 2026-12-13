/**
 * Shapes the pages pass to components. Plain types only, so client components can import
 * them without pulling in server code.
 */
import type { MarketKey } from "@/shared/lib/districts";

export type Basis = {
  /** Monday of the latest complete week (W). */
  week: string;
  /** First day of the window (W - 21 days for 4 weeks). */
  from: string;
  /** Last day of the window (W + 6 days). */
  to: string;
};

export type CatalogItem = { id: number; name: string; groupSlug: string };
export type CatalogGroup = {
  slug: string;
  name: string;
  category: string;
  icon: string;
  items: CatalogItem[];
};
export type Category = { key: string; name: string; groups: CatalogGroup[] };

export type Stat = {
  /** Window average, won. null = not surveyed in the window. */
  price: number | null;
  /** Difference from the previous window, won. */
  change: number | null;
  /** Difference in %, one decimal. */
  pct: number | null;
  /** Samples in the current / previous window. */
  n: number;
  prevN: number;
  /** % vs the usual price (mean of the recent monthly averages), whole number. */
  usualPct: number | null;
  /** % vs the same window a year ago, whole number. */
  yoyPct: number | null;
};

export type ByMarket = Record<MarketKey, Stat>;

export type Mover = { itemId: number; name: string; groupSlug: string; stat: Stat };
/** cheap/pricey: furthest below/above the usual price (feature-proposals 3-5). */
/** 서울 소비자물가 전년 동월 대비 (KOSIS). `month` = YYYY-MM-01, `pct` one decimal. */
export type CpiChange = { month: string; pct: number };

export type HomeData = { up: number; down: number; cheap: Mover[]; pricey: Mover[] };

export type MonthPoint = { month: string; price: number | null };
export type ItemDetail = {
  id: number;
  name: string;
  stats: ByMarket;
  months: Record<MarketKey, MonthPoint[]>;
  /** Seoul-wide line for the same months; only on district pages. */
  seoulMonths: Record<MarketKey, MonthPoint[]> | null;
};
export type GroupDetail = { group: CatalogGroup; items: ItemDetail[]; partialMonth: string | null };

export type DistrictRow = { slug: string; name: string; stats: ByMarket };
export type ItemByDistricts = { item: CatalogItem; rows: DistrictRow[] };

// Internal types (used by API layer)
export type StatRow = {
  item_id: number;
  district_id: number | null;
  market_type_id: number | null;
  cur: string | null;
  cur_n: string;
  prev: string | null;
  prev_n: string;
  yoy: string | null;
  usual: string | null;
  usual_n: string | null;
};

export type MonthRow = { market_type_id: number | null; month: string; avg_price: string };