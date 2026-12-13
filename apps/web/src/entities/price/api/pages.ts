/** What each screen needs, assembled from the data layer and model/compute. */
import "server-only";
import { sql } from "drizzle-orm";
import { kstMonthStart, monthsBack } from "@priceview/shared/dates";
import { byMarket, lastMonthOf, monthSeries, summarizeHome, toStat, type MonthRow } from "../model/compute";
import { DISTRICTS, SEOUL } from "@priceview/shared/districts";
import { CHART_MONTHS } from "../config/rules";
import type { DistrictRow, GroupDetail, HomeData, ItemByDistricts, ItemDetail } from "../model/types";
import { getBasis } from "./basis";
import { getCatalog, getGroup, getLookups, resolveDistrict } from "./catalog";
import { districtFilter, idList, rows } from "@/shared/api";
import { recentStats } from "./stats";

/** Home: up/down counts and cheap/pricey items for a district (or 서울 전체). */
export async function getHome(gu: string): Promise<HomeData> {
  const [districtId, { groups }] = await Promise.all([resolveDistrict(gu), getCatalog()]);
  const list = await recentStats(sql`${districtFilter(districtId)} and market_type_id is null`);
  const byItem = new Map(list.map((r) => [r.item_id, toStat(r)]));
  return summarizeHome(
    groups.flatMap((g) => g.items),
    byItem,
  );
}

/** Group screen: each item's stats per market type and its monthly chart lines. */
export async function getGroupDetail(gu: string, slug: string): Promise<GroupDetail | undefined> {
  const group = await getGroup(slug);
  if (!group) return undefined;
  const [districtId, { marketKey }, basis] = await Promise.all([resolveDistrict(gu), getLookups(), getBasis()]);
  const ids = idList(group.items.map((i) => i.id));
  const lastMonth = lastMonthOf(basis);
  const months = monthsBack(lastMonth, CHART_MONTHS);
  const withSeoul =
    districtId === null ? sql`district_id is null` : sql`(district_id = ${districtId} or district_id is null)`;

  const [stats, monthly] = await Promise.all([
    recentStats(sql`${districtFilter(districtId)} and item_id in (${ids})`),
    rows<MonthRow & { item_id: number; district_id: number | null }>(sql`
      select item_id, district_id, market_type_id, month::text as month, avg_price
      from agg_monthly_prices
      where ${withSeoul} and item_id in (${ids})
        and month >= ${months[0]!}::date and month <= ${lastMonth}::date`),
  ]);

  const items: ItemDetail[] = group.items.map((item) => {
    const mine = monthly.filter((r) => r.item_id === item.id);
    return {
      id: item.id,
      name: item.name,
      stats: byMarket(
        stats.filter((r) => r.item_id === item.id),
        marketKey,
      ),
      months: monthSeries(
        mine.filter((r) => r.district_id === districtId),
        months,
        marketKey,
      ),
      seoulMonths:
        districtId === null
          ? null
          : monthSeries(
              mine.filter((r) => r.district_id === null),
              months,
              marketKey,
            ),
    };
  });
  // Months from the current one (KST) on are still being collected.
  const current = kstMonthStart();
  return { group, items, partialMonth: lastMonth >= current ? lastMonth : null };
}

/** One item in 서울 전체 and all 25 districts. */
export async function getItemByDistricts(itemId: number): Promise<ItemByDistricts | undefined> {
  const { groups } = await getCatalog();
  const item = groups.flatMap((g) => g.items).find((i) => i.id === itemId);
  if (!item) return undefined;
  const [{ marketKey, districtSlug }, stats] = await Promise.all([getLookups(), recentStats(sql`item_id = ${itemId}`)]);
  const result: DistrictRow[] = DISTRICTS.map((d) => {
    const own = stats.filter((r) =>
      d.slug === SEOUL ? r.district_id === null : r.district_id !== null && districtSlug.get(r.district_id) === d.slug,
    );
    return { slug: d.slug, name: d.name, stats: byMarket(own, marketKey) };
  });
  return { item, rows: result };
}