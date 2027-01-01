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
 *   pnpm collect validate [--run-id N] [--json]           # re-check the latest (or a given) weekly collection
 *   pnpm collect untranslated [--json]                    # items on the screens missing an English/Japanese name (specs 007, 008)
 *
 * Raw prices are kept for 15 months (RETENTION_MONTHS), weekly aggregates for 18 and
 * monthly aggregates for 36 (aggregate.ts). Every data command rebuilds aggregates first
 * and prunes afterwards.
 *
 * API collections are validated after storing (validate.ts, docs/specs/collector-observability):
 * a requested district with no rows or a total far below the usual count stops the collection
 * before aggregation (the run fails and the site is not revalidated); every other check only
 * warns and the runs end as completed_with_warnings.
 *
 * Add --dry-run to weekly, backfill-api, import-csv or cpi: fetch/read, clean and print a report, write nothing. aggregate, prune and validate reject this option before connecting; report and untranslated are read-only.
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
import { createPoolDb, importRuns, type PoolDb } from "@priceview/db";
import { eq, sql } from "drizzle-orm";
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
import { finishCollection, upsertCpi, type CollectionStatus } from "./load/store.ts";
import { readCsv } from "./sources/csv.ts";
import { printItemMonth, printLoadReport, untranslatedItems } from "./report.ts";
import { getApiFetchTelemetry } from "./telemetry.ts";
import {
  evaluatePhase2,
  latestSurveyDate,
  loadHistory,
  summarize,
  validatePhase3,
  type CollectionSummary,
  type Phase2Result,
  type Phase3Result,
} from "./validate.ts";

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
    "run-id": { type: "string" },
    json: { type: "boolean", default: false },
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
  const { rejectedSamples, phase1, ...rest } = r;
  console.log(JSON.stringify(rest));
  for (const [reason, rows] of Object.entries(rejectedSamples)) {
    for (const row of rows ?? []) console.log(`  rejected ${reason}: ${JSON.stringify(row)}`);
  }
  for (const f of phase1?.failures ?? []) console.log(`  pre-store check ${f.check}: ${f.count} row(s)`);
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

async function finish(db: PoolDb | null, reports: Report[], span = monthSpan(reports)): Promise<Phase3Result | null> {
  if (!db || !span) return null;
  const retainFrom = retentionStart(kstToday());
  // New items that match a 품목군 pattern get their group; the rest show under "기타" and
  // are listed by `pnpm collect report`.
  const grouped = await assignItemGroups(db, { onlyUngrouped: true });
  if (grouped) console.log(`items assigned to a group: ${grouped}`);
  const outliers = await flagOutliers(db, span[0], span[1]);
  await recomputeAggregates(db, span[0], span[1], retainFrom);
  console.log(`aggregates rebuilt for ${span[0]}..${span[1]}, outliers flagged: ${outliers}`);
  await prune(db, retainFrom);
  // Phase 3 (post-aggregate) only warns.
  const phase3 = await validatePhase3(db, 0);
  for (const f of phase3.failures) warn(`post-aggregate ${f.check}: ${f.actual} (expected at least ${f.expected})`);
  return phase3;
}

/** A GitHub Actions warning annotation (plain text elsewhere). */
function warn(message: string) {
  console.log(`::warning::${message}`);
}

function printPhase2(p: Phase2Result) {
  const line = (f: Phase2Result["blocking"][number]) =>
    `${f.check}${f.district ? ` ${f.district}` : ""}: ${f.actual} (expected ${f.expected})`;
  for (const f of p.blocking) console.log(`::error::validation ${line(f)}`);
  for (const f of p.warnings) warn(`validation ${line(f)}`);
  for (const s of p.skipped) console.log(`validation ${s.check} skipped: ${s.reason}`);
  console.log(
    `validation: ${p.passed ? "passed" : "BLOCKED"}, ${p.checksRun} checks, ${p.blocking.length} blocking, ${p.warnings.length} warnings`,
  );
}

/** Sum the per-batch pre-store (Phase 1) checks of a collection. */
function phase1Totals(reports: Report[]) {
  const failures: Record<string, number> = {};
  for (const r of reports) for (const f of r.phase1?.failures ?? []) failures[f.check] = (failures[f.check] ?? 0) + f.count;
  return { batches: reports.length, failures };
}

async function runApi(kind: "api_weekly" | "api_backfill", months: string[], keepFrom?: string) {
  const apiKey = env("API_KEY");
  const districts = values.district ?? SEOUL_DISTRICTS;
  await withDb(async (db, resolver) => {
    const startedAt = Date.now();
    const reports: Report[] = [];
    const runIds: number[] = [];
    /** Rows stored per batch, keyed by the batch's district (for validation). */
    const batches: { district: string; read: number; stored: number; rejected: number }[] = [];
    let failureRecorded = false;
    try {
      for await (const { ym, district, rows } of fetchMonths(apiKey, months, districts)) {
        const batch = cleanBatch(`api ${ym} ${district}`, rows, keepFrom ? (r) => r.surveyDate >= keepFrom : undefined);
        if (db && resolver) runIds.push(await storeBatch(db, resolver, kind, "api", batch));
        printReport(batch.report);
        reports.push(batch.report);
        batches.push({ district, read: batch.report.rowsRead, stored: batch.report.upserted ?? 0, rejected: batch.rejected.length });
      }
      // The source answering with nothing at all means something is off (key, API change,
      // outage); fail so the workflow opens an alert issue instead of looking green.
      if (reports.every((r) => r.rowsRead === 0)) {
        throw new Error(`Seoul API returned no rows for ${months.join(", ")}`);
      }
      if (!db || !resolver) return;
      const storedAt = Date.now();

      // Phase 2 (post-store): only blocking checks stop aggregation, pruning and revalidate.
      const current = summarize(
        batches.map((b) => ({
          id: 0,
          day: "",
          district: b.district,
          rows_read: b.read,
          rows_upserted: b.stored,
          rows_rejected: b.rejected,
          resolve: null,
        })),
        districts,
      );
      current.resolve = {
        marketNew: resolver.created.market_new,
        itemNew: resolver.created.item_new,
        byNumber: resolver.created.market_by_number + resolver.created.item_by_number,
      };
      // Backfills cover different months each time, so only weekly runs have comparable history.
      const history = kind === "api_weekly" ? await loadHistory(db, kind, runIds[0]!) : [];
      const phase2 = evaluatePhase2({ current, history, latestSurvey: await latestSurveyDate(db), today: kstToday() });
      printPhase2(phase2);

      const telemetry = (phase3: Phase3Result | null, aggregatedAt?: number) => ({
        collection: { kind, months, districts: districts.length, batches: runIds.length },
        durations_ms: {
          fetch_clean_store: storedAt - startedAt,
          ...(aggregatedAt ? { aggregate_prune: aggregatedAt - storedAt } : {}),
        },
        api_fetch: getApiFetchTelemetry(),
        resolve: current.resolve,
        totals: { rows_read: current.rowsRead, rows_stored: current.rowsStored, rows_rejected: current.rowsRejected },
        district_rows: current.districtRows,
        validate: { pre_store: phase1Totals(reports), post_store: phase2, post_aggregate: phase3 },
      });

      if (!phase2.passed) {
        const checks = [...new Set(phase2.blocking.map((f) => f.check))].join(", ");
        const error = `collection blocked by validation: ${checks}`;
        await finishCollection(db, runIds, "failed", telemetry(null), error);
        failureRecorded = true;
        throw new Error(`${error} (raw prices kept; aggregates, pruning and revalidate skipped)`);
      }

      const phase3 = await finish(db, reports);
      const status: CollectionStatus =
        phase2.warnings.length > 0 || (phase3 && !phase3.passed) ? "completed_with_warnings" : "succeeded";
      await finishCollection(db, runIds, status, telemetry(phase3, Date.now()));
      console.log(`collection ${status} (runs ${runIds[0]}..${runIds.at(-1)})`);
    } catch (err) {
      if (db && !failureRecorded) {
        // Keep failures after storage (history/validation/aggregation/finalization)
        // out of the history used to validate later collections.
        try {
          await finishCollection(db, runIds, "failed", { error: String(err) }, String(err));
        } catch (recordError) {
          // The database may itself be unavailable; do not hide the original failure.
          console.error("could not record collection failure:", recordError);
        }
      }
      throw err;
    }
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

/**
 * Re-run Phase 2 and 3 for one stored weekly collection (the latest, or the one holding
 * --run-id) and store the result on its first run. Exits 1 when a blocking check fails.
 * Does not change run statuses or rebuild anything.
 */
async function runValidate() {
  const { db, close } = createPoolDb(env("DATABASE_URL"));
  try {
    const runId = values["run-id"] ? Number(values["run-id"]) : null;
    const { rows: found } = await db.execute(sql`
      select kind, (started_at at time zone 'Asia/Seoul')::date::text as day
      from import_runs
      where ${runId === null ? sql`kind = 'api_weekly'` : sql`id = ${runId}`}
      order by id desc limit 1
    `);
    const target = found[0] as { kind: string; day: string } | undefined;
    if (!target) throw new Error(runId === null ? "no weekly collection found" : `run ${runId} not found`);
    if (target.kind === "csv") throw new Error("validate only checks API collections");

    const { rows } = await db.execute(sql`
      select id, split_part(detail, ' ', 3) as district, rows_read, rows_upserted, rows_rejected,
        stage_telemetry->'resolve' as resolve, stage_telemetry
      from import_runs
      where kind = ${target.kind} and (started_at at time zone 'Asia/Seoul')::date = ${target.day}::date
      order by id
    `);
    const runs = (rows as Record<string, unknown>[]).map((r) => ({
      id: Number(r.id),
      day: target.day,
      district: String(r.district),
      rows_read: Number(r.rows_read),
      rows_upserted: Number(r.rows_upserted),
      rows_rejected: Number(r.rows_rejected),
      resolve: (r.resolve as CollectionSummary["resolve"]) ?? null,
    }));
    const head = runs[0]!;
    const headTelemetry = ((rows[0] as Record<string, unknown>).stage_telemetry as Record<string, unknown> | null) ?? {};
    // Every requested district has a run (even with 0 rows), so the runs list them all.
    const current = summarize(runs, [...new Set(runs.map((r) => r.district))]);
    const history = target.kind === "api_weekly" ? await loadHistory(db, target.kind, head.id) : [];
    const phase2 = evaluatePhase2({ current, history, latestSurvey: await latestSurveyDate(db), today: target.day });
    const phase3 = await validatePhase3(db, head.id);

    const validate = {
      ...((headTelemetry.validate as Record<string, unknown> | undefined) ?? {}),
      post_store: phase2,
      post_aggregate: phase3,
      revalidated_at: new Date().toISOString(),
    };
    await db
      .update(importRuns)
      .set({ stageTelemetry: { ...headTelemetry, validate } })
      .where(eq(importRuns.id, head.id));

    if (values.json) {
      console.log(JSON.stringify({ kind: target.kind, day: target.day, runs: [head.id, runs.at(-1)!.id], phase2, phase3 }));
    } else {
      console.log(`${target.kind} collection of ${target.day} (runs ${head.id}..${runs.at(-1)!.id}, ${history.length} past collections compared)`);
      printPhase2(phase2);
      for (const f of phase3.failures) warn(`post-aggregate ${f.check}: ${f.actual} (expected at least ${f.expected})`);
    }
    if (!phase2.passed) process.exitCode = 1;
  } finally {
    await close();
  }
}

async function main() {
  if (dryRun && !["weekly", "backfill-api", "import-csv", "cpi", "report", "untranslated"].includes(command ?? "")) {
    throw new Error(`${command ?? "command"} has no dry-run`);
  }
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
    case "validate": {
      await runValidate();
      break;
    }
    case "untranslated": {
      // Read-only. Exit code stays 0 either way; the weekly workflow decides what to do with the list.
      const { db, close } = createPoolDb(env("DATABASE_URL"));
      try {
        const list = await untranslatedItems(db);
        if (values.json) console.log(JSON.stringify(list));
        else if (list.length === 0) console.log("every item on the screens has English and Japanese names");
        else console.table(list);
      } finally {
        await close();
      }
      break;
    }
    default:
      console.error("usage: collect <weekly|backfill-api|import-csv|aggregate|prune|report|cpi|validate|untranslated> [--dry-run] ...");
      process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
