import type { PoolDb } from "@priceview/db";
import { addMonths } from "@priceview/shared/dates";
import { sql, type SQL } from "drizzle-orm";
import { markStage, endStage, addCounter, createTelemetryContext } from "./telemetry.ts";

/**
 * A price is an outlier when it is more than OUTLIER_RATIO times above or below the
 * median of the same item in the same month (all markets), given at least
 * OUTLIER_MIN_SAMPLES prices. Typical cause: a typo (3500 -> 35000) or a wrong unit.
 * Outliers stay in `prices` (flag = 'outlier') and are left out of aggregates.
 */
export const OUTLIER_RATIO = 5;
export const OUTLIER_MIN_SAMPLES = 5;
/** Weekly aggregates only from here: before 2025 the source holds one survey per month. */
export const WEEKLY_FROM = "2025-01-01";

/** Months are YYYY-MM, inclusive. */
export async function flagOutliers(db: PoolDb, fromMonth: string, toMonth: string) {
  const telemetryCtx = createTelemetryContext();
  telemetryCtx.markStage("aggregate", { operation: "flagOutliers", fromMonth, toMonth });

  const from = `${fromMonth}-01`;
  const to = sql`(${`${toMonth}-01`}::date + interval '1 month')`;
  const res = await db.execute(sql`
    with med as (
      select item_id, date_trunc('month', survey_date)::date as month,
             percentile_cont(0.5) within group (order by price) as median, count(*) as n
      from prices
      where survey_date >= ${from}::date and survey_date < ${to}
        and (flag is null or flag = 'outlier')
      group by 1, 2
    )
    update prices p
    set flag = case
          when m.n >= ${OUTLIER_MIN_SAMPLES}
           and (p.price > m.median * ${OUTLIER_RATIO} or p.price * ${OUTLIER_RATIO} < m.median)
          then 'outlier'::price_flag
          else null end
    from med m
    where p.item_id = m.item_id
      and date_trunc('month', p.survey_date)::date = m.month
      and (p.flag is null or p.flag = 'outlier')
      and p.survey_date >= ${from}::date and p.survey_date < ${to}
    returning p.flag
  `);
  const outliersFlagged = res.rows.filter((r) => r.flag === "outlier").length;
  addCounter("outliers_flagged", outliersFlagged);
  addCounter("months_recomputed", 0); // flagOutliers doesn't recompute months
  addCounter("weekly_rows", 0);
  addCounter("monthly_rows", 0);
  endStage();
  return outliersFlagged;
}

/**
 * Raw prices are kept for RETENTION_MONTHS whole months before the current (KST) month.
 * With today = 2026-12-03 the cutoff is 2025-09-01.
 */
export const RETENTION_MONTHS = 15;

/**
 * Aggregates are kept a bit longer than the screens read them (docs/refactoring-report.md P8),
 * so the Neon free tier (0.5 GB) never fills up. Deleted rows cannot be rebuilt once their
 * raw prices are gone, so keep a margin when lowering these.
 * - Weekly: the web reads back to the same 4 weeks a year ago (about 13 months). Keep 18.
 * - Monthly: the web reads the last 12 months (chart, usual price). Keep 36 for later screens.
 */
export const WEEKLY_AGG_RETENTION_MONTHS = 18;
export const MONTHLY_AGG_RETENTION_MONTHS = 36;

/** First day of the month `months` whole months before the current (KST) month. */
export function retentionStart(todayKst: string, months = RETENTION_MONTHS): string {
  return addMonths(todayKst, -months);
}

/** Delete weekly aggregates whose week starts before `weeklyFrom` and monthly ones before `monthlyFrom`. */
export async function pruneAggregates(db: PoolDb, weeklyFrom: string, monthlyFrom: string) {
  const telemetryCtx = createTelemetryContext();
  telemetryCtx.markStage("prune", { operation: "pruneAggregates" });

  const weekly = await db.execute(sql`delete from agg_weekly_prices where week < ${weeklyFrom}::date`);
  const monthly = await db.execute(sql`delete from agg_monthly_prices where month < ${monthlyFrom}::date`);

  addCounter("weekly_deleted", weekly.rowCount ?? 0);
  addCounter("monthly_deleted", monthly.rowCount ?? 0);
  addCounter("raw_deleted", 0);
  endStage();
  return { weekly: weekly.rowCount ?? 0, monthly: monthly.rowCount ?? 0 };
}

/** Delete raw prices older than the retention start. Aggregates are not touched. */
export async function pruneRawPrices(db: PoolDb, retainFrom: string) {
  const telemetryCtx = createTelemetryContext();
  telemetryCtx.markStage("prune", { operation: "pruneRawPrices" });

  const res = await db.execute(sql`delete from prices where survey_date < ${retainFrom}::date`);
  const deleted = res.rowCount ?? 0;
  addCounter("raw_deleted", deleted);
  addCounter("weekly_deleted", 0);
  addCounter("monthly_deleted", 0);
  endStage();
  return deleted;
}

/**
 * Rebuild monthly and weekly aggregates for the given month range in one transaction.
 * Only periods that still have raw prices are rebuilt, so months whose raw rows were
 * pruned keep their stored aggregates. A week cut in two by the retention start is
 * skipped once the older half has been pruned.
 */
export async function recomputeAggregates(db: PoolDb, fromMonth: string, toMonth: string, retainFrom: string) {
  const telemetryCtx = createTelemetryContext();
  telemetryCtx.markStage("aggregate", { operation: "recomputeAggregates", fromMonth, toMonth });

  const from = `${fromMonth}-01`;
  const to = sql`(${`${toMonth}-01`}::date + interval '1 month')`;
  // Whole weeks only: widen to the Monday on/before the start and the Sunday on/after the end.
  const weekFrom = sql`date_trunc('week', ${from > WEEKLY_FROM ? from : WEEKLY_FROM}::date)::date`;
  const weekTo = sql`(date_trunc('week', ${to} - interval '1 day') + interval '7 days')::date`;

  // Base set: unflagged prices of visible items, with each market's district and type.
  const base = (start: any, end: any) => sql`
    select p.item_id, p.survey_date, p.price, m.district_id, m.market_type_id
    from prices p
    join markets m on m.id = p.market_id
    join items i on i.id = p.item_id
    where p.flag is null and not i.hidden
      and p.survey_date >= ${start} and p.survey_date < ${end}`;

  // Every combination of "all" / per district / per market type.
  const sets = (period: string) => sql.raw(`grouping sets (
      (item_id, ${period}),
      (item_id, ${period}, district_id),
      (item_id, ${period}, market_type_id),
      (item_id, ${period}, district_id, market_type_id))
    -- a market without district/type would otherwise collide with the "all" row
    having not (grouping(district_id) = 0 and district_id is null)
       and not (grouping(market_type_id) = 0 and market_type_id is null)`);

  const monthTargets = sql`
    select distinct date_trunc('month', survey_date)::date from prices
    where survey_date >= ${from}::date and survey_date < ${to}`;
  const pruned = (
    await db.execute(sql`select not exists (select 1 from prices where survey_date < ${retainFrom}::date) as pruned`)
  ).rows[0]?.pruned === true;
  const weekTargets = sql`
    select distinct date_trunc('week', survey_date)::date as week from prices
    where survey_date >= ${weekFrom} and survey_date < ${weekTo}
      and not (${pruned} and date_trunc('week', survey_date) < ${retainFrom}::date)`;

  await db.transaction(async (tx) => {
    await tx.execute(sql`delete from agg_monthly_prices where month in (${monthTargets})`);
    await tx.execute(sql`
      insert into agg_monthly_prices
        (item_id, month, district_id, market_type_id, avg_price, min_price, max_price, sample_count)
      select item_id, month, district_id, market_type_id,
             round(avg(price), 2), min(price), max(price), count(*)
      from (select *, date_trunc('month', survey_date)::date as month from (${base(sql`${from}::date`, to)}) b) x
      group by ${sets("month")}`);

    await tx.execute(sql`delete from agg_weekly_prices where week in (${weekTargets})`);
    await tx.execute(sql`
      insert into agg_weekly_prices
        (item_id, week, district_id, market_type_id, avg_price, min_price, max_price, sample_count)
      select item_id, week, district_id, market_type_id,
             round(avg(price), 2), min(price), max(price), count(*)
      from (select *, date_trunc('week', survey_date)::date as week from (${base(weekFrom, weekTo)}) b) x
      where week in (${weekTargets})
      group by ${sets("week")}`);
  });

  // Count monthly rows
  const monthlyCount = (await db.execute(sql`select count(*) as c from agg_monthly_prices where month >= ${from}::date and month < ${to}`)).rows[0]?.c ?? 0;
  const weeklyCount = (await db.execute(sql`select count(*) as c from agg_weekly_prices where week >= ${weekFrom}::date and week < ${weekTo}`)).rows[0]?.c ?? 0;

  addCounter("months_recomputed", 1);
  addCounter("outliers_flagged", 0);
  addCounter("monthly_rows", Number(monthlyCount));
  addCounter("weekly_rows", Number(weeklyCount));
  endStage();
}