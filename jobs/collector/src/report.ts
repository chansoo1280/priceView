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
  console.log("== items without an English or Japanese name (those screens show the Korean name; specs 007 FR-07, 008)");
  console.table(await untranslatedItems(db));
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

/**
 * Items on the screens (not hidden, collected in the last 8 weeks) missing an English or Japanese
 * name (docs/specs/007-english-support FR-07, spec 008). `missing` lists the languages, e.g.
 * "en,ja". `pnpm collect untranslated` prints them for the weekly workflow, which opens an issue
 * when the list is not empty.
 */
export async function untranslatedItems(db: PoolDb): Promise<{ id: number; name: string; missing: string }[]> {
  const res = await db.execute(sql`
    select i.id, i.name,
      concat_ws(',', case when i.name_en is null then 'en' end, case when i.name_ja is null then 'ja' end) as missing
    from items i
    where (i.name_en is null or i.name_ja is null) and not i.hidden
      and exists (select 1 from agg_weekly_prices a where a.item_id = i.id and a.week > current_date - 56)
    order by i.id`);
  return res.rows as { id: number; name: string; missing: string }[];
}
