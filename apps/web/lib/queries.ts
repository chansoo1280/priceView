/**
 * Everything the pages read from Neon (docs/web-plan.md 2). Runs only while a page is
 * statically generated (build, or first visit after a revalidate), never per visitor.
 *
 * Price basis (web-plan 0-1, decided 2026-12-03): average of the last 4 complete weeks,
 * compared with the 4 weeks before, weighted by sample count.
 */
import "server-only";
import { cache } from "react";
import { createWebDb } from "@priceview/db";
import { sql, type SQL } from "drizzle-orm";
import { CATEGORIES, DISTRICTS, districtByName, type MarketKey } from "./districts";

const db = createWebDb();

async function rows<T>(query: SQL): Promise<T[]> {
  const result = await db.execute(query);
  return result.rows as T[];
}

// ---------------------------------------------------------------------------
// Basis week
// ---------------------------------------------------------------------------

export type Basis = {
  /** Monday of the latest complete week (W). */
  week: string;
  /** First day of the 4-week window (W - 21 days). */
  from: string;
  /** Last day of the 4-week window (W + 6 days). */
  to: string;
};

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Latest complete week: its row count is at least 80% of the median of the 4 weeks before
 * it. A week the source has only partly published yet is skipped until the next collection.
 */
export const getBasis = cache(async (): Promise<Basis> => {
  const counts = await rows<{ week: string; n: number }>(sql`
    select week::text as week, count(*)::int as n
    from agg_weekly_prices
    where week > (select max(week) from agg_weekly_prices) - 70
    group by week
    order by week desc`);
  if (counts.length === 0) throw new Error("agg_weekly_prices is empty");
  let week = counts[0]!.week;
  for (let i = 0; i < counts.length; i++) {
    const before = counts.slice(i + 1, i + 5).map((c) => c.n).sort((a, b) => a - b);
    if (before.length === 0) break;
    const median = before[Math.floor(before.length / 2)]!;
    if (counts[i]!.n >= median * 0.8) {
      week = counts[i]!.week;
      break;
    }
  }
  return { week, from: addDays(week, -21), to: addDays(week, 6) };
});

// ---------------------------------------------------------------------------
// Lookups
// ---------------------------------------------------------------------------

type Lookups = {
  districtId: Map<string, number>; // slug -> id
  districtSlug: Map<number, string>; // id -> slug
  marketKey: Map<number, MarketKey>; // id -> key
};

export const getLookups = cache(async (): Promise<Lookups> => {
  const [ds, ms] = await Promise.all([
    rows<{ id: number; name: string }>(sql`select id, name from districts`),
    rows<{ id: number; name: string }>(sql`select id, name from market_types`),
  ]);
  const districtId = new Map<string, number>();
  const districtSlug = new Map<number, string>();
  for (const d of ds) {
    const known = districtByName(d.name);
    if (!known) continue;
    districtId.set(known.slug, d.id);
    districtSlug.set(d.id, known.slug);
  }
  const marketKey = new Map<number, MarketKey>();
  for (const m of ms) {
    if (m.name === "전통시장") marketKey.set(m.id, "traditional");
    else if (m.name === "대형마트") marketKey.set(m.id, "mart");
  }
  return { districtId, districtSlug, marketKey };
});

// ---------------------------------------------------------------------------
// Catalog: groups and the items that currently have prices
// ---------------------------------------------------------------------------

export type CatalogItem = { id: number; name: string; groupSlug: string };
export type CatalogGroup = {
  slug: string;
  name: string;
  category: string;
  icon: string;
  items: CatalogItem[];
};
export type Category = { key: string; name: string; groups: CatalogGroup[] };

const ETC = { slug: "etc", name: "기타", category: "etc", icon: "/icons/groups/etc.svg" };

/** Groups with at least one item that has a Seoul-wide price in the current window. */
export const getCatalog = cache(async (): Promise<{ groups: CatalogGroup[]; categories: Category[] }> => {
  const basis = await getBasis();
  const list = await rows<{
    id: number;
    name: string;
    slug: string | null;
    group_name: string | null;
    category: string | null;
    icon: string | null;
  }>(sql`
    select i.id, i.name, g.slug, g.name as group_name, g.category, g.icon
    from items i
    left join item_groups g on g.id = i.group_id
    where not i.hidden
      and exists (
        select 1 from agg_weekly_prices a
        where a.item_id = i.id and a.district_id is null and a.market_type_id is null
          and a.week > ${basis.week}::date - 28 and a.week <= ${basis.week}::date)
    order by g.sort_order nulls last, i.name`);

  const groups = new Map<string, CatalogGroup>();
  for (const r of list) {
    const g = r.slug
      ? { slug: r.slug, name: r.group_name!, category: r.category!, icon: r.icon! }
      : ETC;
    let group = groups.get(g.slug);
    if (!group) {
      group = { ...g, items: [] };
      groups.set(g.slug, group);
    }
    group.items.push({ id: r.id, name: r.name, groupSlug: g.slug });
  }
  const all = [...groups.values()];
  const categories: Category[] = [...CATEGORIES, { key: "etc", name: "기타" }]
    .map((c) => ({ key: c.key, name: c.name, groups: all.filter((g) => g.category === c.key) }))
    .filter((c) => c.groups.length > 0);
  return { groups: all, categories };
});

export async function getGroup(slug: string): Promise<CatalogGroup | undefined> {
  const { groups } = await getCatalog();
  return groups.find((g) => g.slug === slug);
}

// ---------------------------------------------------------------------------
// 4-week prices
// ---------------------------------------------------------------------------

export type Stat = {
  /** 4-week average, won. null = not surveyed in the window. */
  price: number | null;
  /** Difference from the previous 4 weeks, won. */
  change: number | null;
  /** Difference in %, one decimal. */
  pct: number | null;
  /** Samples in the current / previous window. */
  n: number;
  prevN: number;
  /** % vs the usual price (mean of the last 12 monthly averages), whole number. */
  usualPct: number | null;
  /** % vs the same 4 weeks a year ago, whole number. */
  yoyPct: number | null;
};

type StatRow = {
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

const EMPTY: Stat = { price: null, change: null, pct: null, n: 0, prevN: 0, usualPct: null, yoyPct: null };

/** The usual price needs at least this many of the 12 months (seasonal items drop out). */
const USUAL_MIN_MONTHS = 10;

function pctOf(cur: number, base: number | null): number | null {
  return base === null || base === 0 ? null : Math.round(((cur - base) / base) * 100);
}

function toStat(r: StatRow | undefined): Stat {
  if (!r || r.cur === null) return EMPTY;
  const cur = Number(r.cur);
  const prev = r.prev === null ? null : Number(r.prev);
  const change = prev === null ? null : cur - prev;
  return {
    price: Math.round(cur),
    change: change === null ? null : Math.round(change),
    pct: change === null || prev === 0 ? null : Math.round((change / prev!) * 1000) / 10,
    n: Number(r.cur_n),
    prevN: Number(r.prev_n),
    usualPct: Number(r.usual_n ?? 0) >= USUAL_MIN_MONTHS ? pctOf(cur, Number(r.usual)) : null,
    yoyPct: pctOf(cur, r.yoy === null ? null : Number(r.yoy)),
  };
}

/**
 * Weighted averages for the current and previous 4 weeks and the same 4 weeks a year ago
 * (feature-proposals 3-2), plus the usual price: the mean of the last 12 monthly averages
 * (3-1). One row per (item, district, type).
 */
async function recentStats(filter: SQL): Promise<StatRow[]> {
  const { week, to } = await getBasis();
  const lastMonth = `${to.slice(0, 7)}-01`;
  return rows<StatRow>(sql`
    with w as (
      select item_id, district_id, market_type_id,
        sum(avg_price * sample_count) filter (where week > ${week}::date - 28)
          / nullif(sum(sample_count) filter (where week > ${week}::date - 28), 0) as cur,
        coalesce(sum(sample_count) filter (where week > ${week}::date - 28), 0) as cur_n,
        sum(avg_price * sample_count) filter (where week > ${week}::date - 56 and week <= ${week}::date - 28)
          / nullif(sum(sample_count) filter (where week > ${week}::date - 56 and week <= ${week}::date - 28), 0) as prev,
        coalesce(sum(sample_count) filter (where week > ${week}::date - 56 and week <= ${week}::date - 28), 0) as prev_n,
        sum(avg_price * sample_count) filter (where week <= ${week}::date - 364)
          / nullif(sum(sample_count) filter (where week <= ${week}::date - 364), 0) as yoy
      from agg_weekly_prices
      where ((week > ${week}::date - 56 and week <= ${week}::date)
          or (week > ${week}::date - 392 and week <= ${week}::date - 364))
        and ${filter}
      group by item_id, district_id, market_type_id
    ), m as (
      select item_id, district_id, market_type_id, avg(avg_price) as usual, count(*) as usual_n
      from agg_monthly_prices
      where month > ${lastMonth}::date - interval '12 months' and month <= ${lastMonth}::date and ${filter}
      group by item_id, district_id, market_type_id
    )
    select w.*, m.usual, m.usual_n
    from w
    left join m on m.item_id = w.item_id
      and m.district_id is not distinct from w.district_id
      and m.market_type_id is not distinct from w.market_type_id
    where w.cur_n > 0 or w.prev_n > 0`);
}

function districtFilter(districtId: number | null): SQL {
  return districtId === null ? sql`district_id is null` : sql`district_id = ${districtId}`;
}

export type ByMarket = Record<MarketKey, Stat>;

function byMarket(list: StatRow[], marketKey: Map<number, MarketKey>): ByMarket {
  const out: ByMarket = { all: EMPTY, traditional: EMPTY, mart: EMPTY };
  for (const r of list) {
    const key = r.market_type_id === null ? "all" : marketKey.get(r.market_type_id);
    if (key) out[key] = toStat(r);
  }
  return out;
}

async function resolveDistrict(slug: string): Promise<number | null> {
  if (slug === "seoul") return null;
  const { districtId } = await getLookups();
  const id = districtId.get(slug);
  if (id === undefined) throw new Error(`unknown district ${slug}`);
  return id;
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------

export type Mover = { itemId: number; name: string; groupSlug: string; stat: Stat };
/** cheap/pricey: furthest below/above the usual price (feature-proposals 3-5). */
export type HomeData = { up: number; down: number; cheap: Mover[]; pricey: Mover[] };

/** Movers need at least this many samples in each window, so one odd market can't lead. */
const MOVER_MIN_SAMPLES = 4;

export async function getHome(gu: string): Promise<HomeData> {
  const [districtId, { groups }] = await Promise.all([resolveDistrict(gu), getCatalog()]);
  const list = await recentStats(sql`${districtFilter(districtId)} and market_type_id is null`);
  const byItem = new Map(list.map((r) => [r.item_id, toStat(r)]));
  const items = groups.flatMap((g) => g.items);

  let up = 0;
  let down = 0;
  const movers: Mover[] = [];
  for (const item of items) {
    const stat = byItem.get(item.id);
    if (!stat) continue;
    if (stat.pct !== null && stat.pct >= 1) up++;
    else if (stat.pct !== null && stat.pct <= -1) down++;
    if (stat.n >= MOVER_MIN_SAMPLES && stat.usualPct !== null && Math.abs(stat.usualPct) >= 1) {
      movers.push({ itemId: item.id, name: item.name, groupSlug: item.groupSlug, stat });
    }
  }
  movers.sort((a, b) => a.stat.usualPct! - b.stat.usualPct!);
  return {
    up,
    down,
    cheap: movers.filter((m) => m.stat.usualPct! < 0).slice(0, 3),
    pricey: movers.filter((m) => m.stat.usualPct! > 0).reverse().slice(0, 3),
  };
}

// ---------------------------------------------------------------------------
// Group detail
// ---------------------------------------------------------------------------

export type MonthPoint = { month: string; price: number | null };
export type ItemDetail = {
  id: number;
  name: string;
  stats: ByMarket;
  months: Record<MarketKey, MonthPoint[]>;
  /** Seoul-wide line for the same months; only on district pages. */
  seoulMonths: Record<MarketKey, MonthPoint[]> | null;
};

/** Months in the trend chart (feature-proposals 3-3). */
export const CHART_MONTHS = 12;
export type GroupDetail = { group: CatalogGroup; items: ItemDetail[]; partialMonth: string | null };

function monthsBack(lastMonth: string, count: number): string[] {
  const [y, m] = lastMonth.split("-").map(Number) as [number, number];
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** First day of the current month in KST. Months from here on are still being collected. */
function currentMonthKst(): string {
  const now = new Date(Date.now() + 9 * 3600 * 1000);
  return `${now.toISOString().slice(0, 7)}-01`;
}

export async function getGroupDetail(gu: string, slug: string): Promise<GroupDetail | undefined> {
  const group = await getGroup(slug);
  if (!group) return undefined;
  const [districtId, { marketKey }, basis] = await Promise.all([
    resolveDistrict(gu),
    getLookups(),
    getBasis(),
  ]);
  const ids = group.items.map((i) => i.id);
  const idList = sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
  const lastMonth = `${basis.to.slice(0, 7)}-01`;
  const months = monthsBack(lastMonth, CHART_MONTHS);
  const withSeoul =
    districtId === null ? sql`district_id is null` : sql`(district_id = ${districtId} or district_id is null)`;

  const [stats, monthly] = await Promise.all([
    recentStats(sql`${districtFilter(districtId)} and item_id in (${idList})`),
    rows<{
      item_id: number;
      district_id: number | null;
      market_type_id: number | null;
      month: string;
      avg_price: string;
    }>(sql`
      select item_id, district_id, market_type_id, month::text as month, avg_price
      from agg_monthly_prices
      where ${withSeoul} and item_id in (${idList})
        and month >= ${months[0]!}::date and month <= ${lastMonth}::date`),
  ]);

  const items: ItemDetail[] = group.items.map((item) => {
    const own = monthly.filter((r) => r.item_id === item.id && r.district_id === districtId);
    const seoul = monthly.filter((r) => r.item_id === item.id && r.district_id === null);
    const series = (key: MarketKey, from = own): MonthPoint[] =>
      months.map((month) => {
        const hit = from.find(
          (r) =>
            r.month === month &&
            (key === "all" ? r.market_type_id === null : marketKey.get(r.market_type_id ?? -1) === key),
        );
        return { month, price: hit ? Math.round(Number(hit.avg_price)) : null };
      });
    return {
      id: item.id,
      name: item.name,
      stats: byMarket(
        stats.filter((r) => r.item_id === item.id),
        marketKey,
      ),
      months: { all: series("all"), traditional: series("traditional"), mart: series("mart") },
      seoulMonths:
        districtId === null
          ? null
          : {
              all: series("all", seoul),
              traditional: series("traditional", seoul),
              mart: series("mart", seoul),
            },
    };
  });
  const current = currentMonthKst();
  return { group, items, partialMonth: lastMonth >= current ? lastMonth : null };
}

// ---------------------------------------------------------------------------
// Prices by district for one item
// ---------------------------------------------------------------------------

export type DistrictRow = { slug: string; name: string; stats: ByMarket };
export type ItemByDistricts = { item: CatalogItem; rows: DistrictRow[] };

export async function getItemByDistricts(itemId: number): Promise<ItemByDistricts | undefined> {
  const { groups } = await getCatalog();
  const item = groups.flatMap((g) => g.items).find((i) => i.id === itemId);
  if (!item) return undefined;
  const [{ marketKey, districtSlug }, stats] = await Promise.all([
    getLookups(),
    recentStats(sql`item_id = ${itemId}`),
  ]);
  const result: DistrictRow[] = DISTRICTS.map((d) => {
    const own = stats.filter((r) =>
      d.slug === "seoul" ? r.district_id === null : r.district_id !== null && districtSlug.get(r.district_id) === d.slug,
    );
    return { slug: d.slug, name: d.name, stats: byMarket(own, marketKey) };
  });
  return { item, rows: result };
}
