import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { lastMonthOf, type StatRow } from "../model/compute";
import { USUAL_MONTHS, WINDOW_DAYS, YEAR_DAYS } from "@/shared/lib/rules";
import { getBasis } from "../api/basis";
import { days, rows } from "../api/db";

/**
 * Weighted averages (by sample count) for the current and previous window and the same
 * window a year ago (feature-proposals 3-2), plus the usual price: the mean of the last
 * USUAL_MONTHS monthly averages (3-1). One row per (item, district, type) matching `filter`.
 */
export async function recentStats(filter: SQL): Promise<StatRow[]> {
  const basis = await getBasis();
  const { week } = basis;
  const lastMonth = lastMonthOf(basis);
  const cur = days(WINDOW_DAYS);
  const prev = days(WINDOW_DAYS * 2);
  const year = days(YEAR_DAYS);
  const yearFrom = days(YEAR_DAYS + WINDOW_DAYS);
  const usualInterval = sql.raw(`interval '${USUAL_MONTHS} months'`);
  return rows<StatRow>(sql`
    with w as (
      select item_id, district_id, market_type_id,
        sum(avg_price * sample_count) filter (where week > ${week}::date - ${cur})
          / nullif(sum(sample_count) filter (where week > ${week}::date - ${cur}), 0) as cur,
        coalesce(sum(sample_count) filter (where week > ${week}::date - ${cur}), 0) as cur_n,
        sum(avg_price * sample_count) filter (where week > ${week}::date - ${prev} and week <= ${week}::date - ${cur})
          / nullif(sum(sample_count) filter (where week > ${week}::date - ${prev} and week <= ${week}::date - ${cur}), 0) as prev,
        coalesce(sum(sample_count) filter (where week > ${week}::date - ${prev} and week <= ${week}::date - ${cur}), 0) as prev_n,
        sum(avg_price * sample_count) filter (where week <= ${week}::date - ${year})
          / nullif(sum(sample_count) filter (where week <= ${week}::date - ${year}), 0) as yoy
      from agg_weekly_prices
      where ((week > ${week}::date - ${prev} and week <= ${week}::date)
          or (week > ${week}::date - ${yearFrom} and week <= ${week}::date - ${year}))
        and ${filter}
      group by item_id, district_id, market_type_id
    ), m as (
      select item_id, district_id, market_type_id, avg(avg_price) as usual, count(*) as usual_n
      from agg_monthly_prices
      where month > ${lastMonth}::date - ${usualInterval} and month <= ${lastMonth}::date and ${filter}
      group by item_id, district_id, market_type_id
    )
    select w.*, m.usual, m.usual_n
    from w
    left join m on m.item_id = w.item_id
      and m.district_id is not distinct from w.district_id
      and m.market_type_id is not distinct from w.market_type_id
    where w.cur_n > 0 or w.prev_n > 0`);
}