import { sql } from "drizzle-orm";
import type { PoolDb } from "@priceview/db";

/** Read-only summary after a load: counts, outliers, items/markets that need a manual look. */
export async function printLoadReport(db: PoolDb) {
  const q = async (s: ReturnType<typeof sql>) => (await db.execute(s)).rows;
  console.log("== counts");
  console.table(
    await q(sql`select
      (select count(*) from prices) as prices,
      (select count(*) from prices where flag = 'outlier') as outliers,
      (select count(*) from rejected_rows) as rejected,
      (select count(*) from markets) as markets,
      (select count(*) from items) as items,
      (select count(*) from agg_monthly_prices) as agg_monthly,
      (select count(*) from agg_weekly_prices) as agg_weekly,
      (select min(survey_date) || '..' || max(survey_date) from prices) as date_range`),
  );
  console.log("== rejected by reason");
  console.table(await q(sql`select reason, count(*) as n from rejected_rows group by 1 order by 2 desc`));
  console.log("== outlier examples (price vs item median that month)");
  console.table(
    await q(sql`
      with med as (
        select item_id, date_trunc('month', survey_date) m, percentile_cont(0.5) within group (order by price) med
        from prices group by 1, 2)
      select i.name as item, mk.name as market, p.survey_date, p.price, round(med.med) as median, p.remark
      from prices p join items i on i.id = p.item_id join markets mk on mk.id = p.market_id
      join med on med.item_id = p.item_id and med.m = date_trunc('month', p.survey_date)
      where p.flag = 'outlier' order by abs(ln(p.price / med.med)) desc limit 20`),
  );
  console.log("== items needing review (matched by number with another name)");
  console.table(
    await q(sql`select i.id, i.name, string_agg(a.source_no || ':' || a.source_name || ' (' || a.match || ')', ' / ') as aliases
      from items i join item_aliases a on a.item_id = i.id where i.needs_review group by 1, 2 order by 1`),
  );
  console.log('== items without a group (shown under "기타"; add a pattern in packages/db/src/seed/itemGroups.ts)');
  console.table(
    await q(sql`select i.id, i.name, count(p.*) as rows, max(p.survey_date) as last_seen
      from items i left join prices p on p.item_id = i.id
      where i.group_id is null and not i.hidden group by 1, 2 order by 1`),
  );
  console.log("== markets needing review");
  console.table(
    await q(sql`select m.id, m.name, string_agg(a.source_no || ':' || a.source_name || ' (' || a.match || ')', ' / ') as aliases
      from markets m join market_aliases a on a.market_id = m.id where m.needs_review group by 1, 2 order by 1`),
  );
  console.log("== import runs");
  console.table(
    await q(sql`select id, kind, status, rows_read, rows_upserted, rows_duplicate, rows_rejected, left(coalesce(error, ''), 80) as error
      from import_runs order by id desc limit 10`),
  );
}

/** Seoul-wide monthly averages for a few items, to compare with sftc.seoul.go.kr. */
export async function printItemMonth(db: PoolDb, month: string, names: string[]) {
  const rows = (
    await db.execute(sql`
      select i.name, mt.name as market_type, a.avg_price, a.min_price, a.max_price, a.sample_count
      from agg_monthly_prices a join items i on i.id = a.item_id
      left join market_types mt on mt.id = a.market_type_id
      where a.month = ${`${month}-01`}::date and a.district_id is null
        and i.name in (${sql.join(names.map((n) => sql`${n}`), sql`, `)}) order by i.name, mt.name nulls first`)
  ).rows;
  console.table(rows);
}

/** Print performance and quality trends from import_runs telemetry. */
export async function printTrendReport(db: PoolDb, weeks: number) {
  const runs = await db.execute(sql`
    SELECT id, kind, detail, status, rows_read, rows_upserted, rows_rejected, started_at, finished_at, stage_telemetry
    FROM import_runs
    WHERE status IN ('succeeded', 'completed_with_warnings')
      AND stage_telemetry IS NOT NULL
      AND started_at >= now() - interval '${weeks} weeks'
    ORDER BY started_at DESC
  `);

  if (runs.rows.length === 0) {
    console.log("No telemetry data available for the specified period.");
    return;
  }

  console.log(`=== Collector Trend Report (last ${weeks} weeks) ===`);
  console.log(`Runs analyzed: ${runs.rows.length}\n`);

  // Stage duration trends
  console.log("=== Stage Duration Trends (ms) ===");
  const stageNames = ["clean", "resolve", "store", "aggregate", "prune", "cpi_refresh", "api_fetch"] as const;
  const stageData: Record<string, number[]> = {};
  for (const stage of stageNames) {
    stageData[stage] = [];
  }

  for (const run of runs.rows) {
    const telemetry = run.stage_telemetry as Record<string, unknown> | null;
    if (!telemetry) continue;
    for (const stage of stageNames) {
      const stageTelemetry = telemetry[stage] as Record<string, unknown> | undefined;
      if (stageTelemetry?.duration_ms !== undefined) {
        (stageData[stage] ??= []).push(Number(stageTelemetry.duration_ms));
      }
    }
  }

  console.log("Stage".padEnd(15) + "Count".padEnd(8) + "Avg".padEnd(10) + "Median".padEnd(10) + "Min".padEnd(8) + "Max".padEnd(8) + "Trend");
  for (const stage of stageNames) {
    const values = stageData[stage] ?? [];
    if (values.length === 0) continue;
    const sorted = [...values].sort((a, b) => a - b);
    const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
    const median = sorted[Math.floor(sorted.length / 2)];
    const min = Math.min(...values);
    const max = Math.max(...values);
    // Simple sparkline trend
    const recent = values.slice(0, Math.min(8, values.length));
    const older = values.slice(-Math.min(8, values.length));
    const recentAvg = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0;
    const olderAvg = older.length ? older.reduce((a, b) => a + b, 0) / older.length : 0;
    const trend = recentAvg > olderAvg * 1.1 ? "📈" : recentAvg < olderAvg * 0.9 ? "📉" : "→";
    console.log(
      stage.padEnd(15) +
      String(values.length).padEnd(8) +
      String(avg).padEnd(10) +
      String(median).padEnd(10) +
      String(min).padEnd(8) +
      String(max).padEnd(8) +
      ` ${trend}`
    );
  }

  // Row count trends
  console.log("\n=== Row Count Trends ===");
  const rowCounts = runs.rows.map((r: any) => r.rows_upserted).filter((n: any) => n > 0);
  if (rowCounts.length > 0) {
    const avgRows = Math.round(rowCounts.reduce((a: number, b: number) => a + b, 0) / rowCounts.length);
    console.log(`Total rows upserted: avg=${avgRows}, min=${Math.min(...rowCounts)}, max=${Math.max(...rowCounts)}`);
  }

  // Reject ratio trends
  console.log("\n=== Reject Ratio Trends ===");
  const rejectRatios = runs.rows
    .map((r: any) => r.rows_read > 0 ? (r.rows_rejected / r.rows_read) * 100 : 0)
    .filter((n: number) => n > 0);
  if (rejectRatios.length > 0) {
    const avgReject = rejectRatios.reduce((a: number, b: number) => a + b, 0) / rejectRatios.length;
    console.log(`Reject ratio: avg=${avgReject.toFixed(2)}%, max=${Math.max(...rejectRatios).toFixed(2)}%`);
  }

  // Validation failures summary
  console.log("\n=== Validation Summary ===");
  let totalPhase2Fails = 0;
  let totalPhase3Fails = 0;
  for (const run of runs.rows) {
    const telemetry = run.stage_telemetry as Record<string, unknown> | null;
    if (!telemetry) continue;
    const phase2 = (telemetry.validate as any)?.post_store;
    const phase3 = (telemetry.validate as any)?.post_aggregate;
    if (phase2?.failures?.length) totalPhase2Fails += phase2.failures.length;
    if (phase3?.failures?.length) totalPhase3Fails += phase3.failures.length;
  }
  console.log(`Phase 2 (post-store) failures: ${totalPhase2Fails}`);
  console.log(`Phase 3 (post-aggregate) failures: ${totalPhase3Fails}`);

  // Mapping anomalies
  console.log("\n=== Mapping Anomalies ===");
  let marketNewTotal = 0;
  let itemNewTotal = 0;
  let byNumberTotal = 0;
  for (const run of runs.rows) {
    const telemetry = run.stage_telemetry as Record<string, unknown> | null;
    if (!telemetry) continue;
    const resolve = telemetry.resolve as Record<string, unknown> | undefined;
    if (resolve) {
      marketNewTotal += Number(resolve.market_new ?? 0);
      itemNewTotal += Number(resolve.item_new ?? 0);
      byNumberTotal += Number(resolve.market_by_number ?? 0) + Number(resolve.item_by_number ?? 0);
    }
  }
  console.log(`Total market_new: ${marketNewTotal}`);
  console.log(`Total item_new: ${itemNewTotal}`);
  console.log(`Total by_number: ${byNumberTotal}`);
}
