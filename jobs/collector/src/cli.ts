/**
 * priceView collector.
 *
 *   pnpm collect weekly                                   # last 4 weeks from the API (docs 1-4)
 *   pnpm collect backfill-api --from 2025-01 --to 2026-11 # API, month by month, per district
 *   pnpm collect import-csv data/2024.csv data/2023.csv   # yearly CSVs from the File service
 *   pnpm collect aggregate --from 2013-01 --to 2026-12    # only re-flag outliers + rebuild aggregates
 *   pnpm collect report                                   # read-only load summary (outliers, review lists)
 *   pnpm collect prune                                    # delete raw prices and aggregates past their retention
 *   pnpm collect cpi                                      # only refresh the Seoul CPI from KOSIS
 *
 * Raw prices are kept for 15 months (RETENTION_MONTHS), weekly aggregates for 18 and
 * monthly aggregates for 36 (aggregate.ts). Every data command rebuilds aggregates first
 * and prunes afterwards.
 *
 * Add --dry-run to any data command: fetch/read, clean and print a report, write nothing.
 * `weekly` also refreshes the Seoul consumer price index from KOSIS (home screen line); that
 * step only warns when it fails or KOSIS_API_KEY is unset, so it never fails the collection.
 *
 * Env: API_KEY (API commands), DATABASE_URL (unless --dry-run), KOSIS_API_KEY (CPI).
 * Read from the repo-root .env if present.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { config } from "dotenv";
import { createPoolDb, type PoolDb } from "@priceview/db";
import { assignItemGroups } from "@priceview/db/seed";
import {
  flagOutliers,
  MONTHLY_AGG_RETENTION_MONTHS,
  pruneAggregates,
  pruneRawPrices,
  recomputeAggregates,
  retentionStart,
  WEEKLY_AGG_RETENTION_MONTHS,
} from "./aggregate.ts";
import { Resolver } from "./load/resolve.ts";
import { cleanBatch, monthSpan, storeBatch, type Report } from "./pipeline.ts";
import { addDays, kstToday, monthRange } from "@priceview/shared/dates";
import { fetchMonths, SEOUL_DISTRICTS } from "./sources/api.ts";
import { fetchSeoulCpi } from "./sources/kosis.ts";
import { upsertCpi } from "./load/store.ts";
import { readCsv } from "./sources/csv.ts";
import { printItemMonth, printLoadReport } from "./report.ts";

const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) config({ path: rootEnv, quiet: true });

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    from: { type: "string" },
    to: { type: "string" },
    district: { type: "string", multiple: true },
    "dry-run": { type: "boolean", default: false },
    weeks: { type: "string", default: "4" },
  },
});
const [command, ...args] = positionals;
const dryRun = values["dry-run"];

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

function printReport(r: Report) {
  const { rejectedSamples, ...rest } = r;
  console.log(JSON.stringify(rest));
  for (const [reason, rows] of Object.entries(rejectedSamples)) {
    for (const row of rows ?? []) console.log(`  rejected ${reason}: ${JSON.stringify(row)}`);
  }
}

async function withDb<T>(fn: (db: PoolDb | null, resolver: Resolver | null) => Promise<T>): Promise<T> {
  if (dryRun) return fn(null, null);
  const { db, close } = createPoolDb(env("DATABASE_URL"));
  try {
    return await fn(db, await Resolver.load(db));
  } finally {
    await close();
  }
}

/** Delete raw prices and aggregates past their retention, and say how many went. */
async function prune(db: PoolDb, retainFrom = retentionStart(kstToday())) {
  const today = kstToday();
  const weeklyFrom = retentionStart(today, WEEKLY_AGG_RETENTION_MONTHS);
  const monthlyFrom = retentionStart(today, MONTHLY_AGG_RETENTION_MONTHS);
  const raw = await pruneRawPrices(db, retainFrom);
  const agg = await pruneAggregates(db, weeklyFrom, monthlyFrom);
  console.log(
    `pruned: raw rows before ${retainFrom}: ${raw}, weekly aggregates before ${weeklyFrom}: ${agg.weekly}, monthly aggregates before ${monthlyFrom}: ${agg.monthly}`,
  );
}

async function finish(db: PoolDb | null, reports: Report[], span = monthSpan(reports)) {
  if (!db || !span) return;
  const retainFrom = retentionStart(kstToday());
  // New items that match a 품목군 pattern get their group; the rest show under "기타" and
  // are listed by `pnpm collect report`.
  const grouped = await assignItemGroups(db, { onlyUngrouped: true });
  if (grouped) console.log(`items assigned to a group: ${grouped}`);
  const outliers = await flagOutliers(db, span[0], span[1]);
  await recomputeAggregates(db, span[0], span[1], retainFrom);
  console.log(`aggregates rebuilt for ${span[0]}..${span[1]}, outliers flagged: ${outliers}`);
  await prune(db, retainFrom);
}

async function runApi(kind: "api_weekly" | "api_backfill", months: string[], keepFrom?: string) {
  const apiKey = env("API_KEY");
  const districts = values.district ?? SEOUL_DISTRICTS;
  await withDb(async (db, resolver) => {
    const reports: Report[] = [];
    for await (const { ym, district, rows } of fetchMonths(apiKey, months, districts)) {
      const batch = cleanBatch(`api ${ym} ${district}`, rows, keepFrom ? (r) => r.surveyDate >= keepFrom : undefined);
      if (db && resolver) await storeBatch(db, resolver, kind, "api", batch);
      printReport(batch.report);
      reports.push(batch.report);
    }
    // The source answering with nothing at all means something is off (key, API change,
    // outage); fail so the workflow opens an alert issue instead of looking green.
    if (reports.every((r) => r.rowsRead === 0)) {
      throw new Error(`Seoul API returned no rows for ${months.join(", ")}`);
    }
    await finish(db, reports);
  });
}

/** Fetch the Seoul CPI from KOSIS and store it. `required` = throw instead of warning. */
async function refreshCpi(required: boolean) {
  const key = process.env.KOSIS_API_KEY;
  try {
    if (!key) throw new Error("KOSIS_API_KEY is not set");
    const rows = await fetchSeoulCpi(key);
    if (rows.length === 0) throw new Error("KOSIS returned no CPI rows");
    const last = rows.at(-1)!;
    console.log(`cpi: ${rows.length} months, latest ${last.month.slice(0, 7)} = ${last.index}`);
    if (dryRun) return;
    const { db, close } = createPoolDb(env("DATABASE_URL"));
    try {
      await upsertCpi(db, rows);
    } finally {
      await close();
    }
  } catch (err) {
    if (required) throw err;
    // GitHub Actions shows this as a warning; the price collection still counts as a success.
    console.log(`::warning::CPI not refreshed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function main() {
  switch (command) {
    case "weekly": {
      // Re-collect the last N weeks (default 4) so late or corrected rows are picked up.
      const today = kstToday();
      const keepFrom = addDays(today, -7 * Number(values.weeks));
      await runApi("api_weekly", monthRange(keepFrom.slice(0, 7), today.slice(0, 7)), keepFrom);
      await refreshCpi(false);
      break;
    }
    case "cpi": {
      await refreshCpi(true);
      break;
    }
    case "backfill-api": {
      if (!values.from || !values.to) throw new Error("backfill-api needs --from YYYY-MM --to YYYY-MM");
      await runApi("api_backfill", monthRange(values.from, values.to));
      break;
    }
    case "import-csv": {
      if (args.length === 0) throw new Error("import-csv needs one or more CSV file paths");
      await withDb(async (db, resolver) => {
        const reports: Report[] = [];
        for (const file of args) {
          // `pnpm collect` runs inside jobs/collector; resolve paths from where it was typed.
          const csv = await readCsv(resolve(process.env.INIT_CWD ?? process.cwd(), file));
          console.log(`${csv.file}: encoding ${csv.encoding}, ${csv.rows.length} rows, unmapped columns: ${csv.unknownHeaders.join(", ") || "none"}`);
          const batch = cleanBatch(`csv ${csv.file}`, csv.rows);
          if (db && resolver) await storeBatch(db, resolver, "csv", "csv", batch);
          printReport(batch.report);
          reports.push(batch.report);
        }
        await finish(db, reports);
      });
      break;
    }
    case "aggregate": {
      if (!values.from || !values.to) throw new Error("aggregate needs --from YYYY-MM --to YYYY-MM");
      if (dryRun) throw new Error("aggregate has no dry-run");
      const { db, close } = createPoolDb(env("DATABASE_URL"));
      try {
        await finish(db, [], [values.from, values.to]);
      } finally {
        await close();
      }
      break;
    }
    case "prune": {
      const { db, close } = createPoolDb(env("DATABASE_URL"));
      try {
        await prune(db);
      } finally {
        await close();
      }
      break;
    }
    case "report": {
      // Read-only. `report` or `report --from 2026-11 <item name>...` for Seoul-wide monthly averages.
      const { db, close } = createPoolDb(env("DATABASE_URL"));
      try {
        if (values.from && args.length > 0) await printItemMonth(db, values.from, args);
        else await printLoadReport(db);
      } finally {
        await close();
      }
      break;
    }
    default:
      console.error("usage: collect <weekly|backfill-api|import-csv|aggregate|prune|report|cpi> [--dry-run] ...");
      process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
