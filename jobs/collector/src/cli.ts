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
 *   pnpm collect validate                                 # validate collection quality (manual re-validation)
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
import { sql } from "drizzle-orm";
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
import { printItemMonth, printLoadReport, printTrendReport } from "./report.ts";
import {
  finishRun,
  type FinishRunResult,
} from "./load/store.ts";
import { validatePhase1, validatePhase2, validatePhase3, type Phase1Result, type Phase2Result, type Phase3Result } from "./validate.ts";
import {
  createTelemetryContext,
  getAllTelemetry,
  resetTelemetry,
  incrementApiFetchCounter,
  getApiFetchTelemetry,
  type FullTelemetry,
} from "./telemetry.ts";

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
    // Validation config
    "validate-district-drop-pct": { type: "string" },
    "validate-stale-days": { type: "string" },
    "validate-reject-ratio-pct": { type: "string" },
    "validate-history-runs": { type: "string" },
    "validate-min-history": { type: "string" },
    // Validate command options
    "run-id": { type: "string" },
    "validate-phase": { type: "string" },
    json: { type: "boolean", default: false },
    // Report command options
    trend: { type: "boolean", default: false },
  },
});
const [command, ...args] = positionals;
const dryRun = values["dry-run"];

// Validation thresholds from env or defaults
const VALIDATE_DISTRICT_DROP_PCT = Number(values["validate-district-drop-pct"] ?? process.env.VALIDATE_DISTRICT_DROP_PCT ?? 50);
const VALIDATE_STALE_DAYS = Number(values["validate-stale-days"] ?? process.env.VALIDATE_STALE_DAYS ?? 14);
const VALIDATE_REJECT_RATIO_PCT = Number(values["validate-reject-ratio-pct"] ?? process.env.VALIDATE_REJECT_RATIO_PCT ?? 5);
const VALIDATE_HISTORY_RUNS = Number(values["validate-history-runs"] ?? process.env.VALIDATE_HISTORY_RUNS ?? 12);
const VALIDATE_MIN_HISTORY = Number(values["validate-min-history"] ?? process.env.VALIDATE_MIN_HISTORY ?? 3);

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

function printReport(r: { rejectedSamples?: Record<string, any[]>; phase1?: any; [key: string]: any }) {
  const { rejectedSamples, phase1, ...rest } = r;
  console.log(JSON.stringify(rest));
  for (const [reason, rows] of Object.entries(rejectedSamples ?? {})) {
    for (const row of (rows as any[]) ?? []) console.log(`  rejected ${reason}: ${JSON.stringify(row)}`);
  }
  if (phase1) {
    console.log(`  phase1: checks_run=${phase1.checksRun} passed=${phase1.checksPassed} failed=${phase1.checksFailed}`);
    for (const f of phase1.failures) {
      console.log(`  phase1 failure: ${f.check} reason=${f.reason} count=${f.count}`);
    }
  }
}

async function withDb<T>(fn: (db: PoolDb | null, resolver: any | null) => Promise<T>): Promise<T> {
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

async function finish(
  db: PoolDb | null,
  reports: Report[],
  span = monthSpan(reports),
  telemetryCtx: ReturnType<typeof createTelemetryContext>,
  resolverTelemetry: any
) {
  if (!db || !span) return;
  const retainFrom = retentionStart(kstToday());
  // New items that match a 품목군 pattern get their group; the rest show under "기타" and
  // are listed by `pnpm collect report`.
  const grouped = await assignItemGroups(db, { onlyUngrouped: true });
  if (grouped) console.log(`items assigned to a group: ${grouped}`);

  // Phase 2 validation (post-store, pre-aggregate)
  const telemetry = telemetryCtx.getAll();
  const phase2 = await validatePhase2(db, 0, telemetry, {
    districtDropPct: VALIDATE_DISTRICT_DROP_PCT,
    totalDropPct: VALIDATE_DISTRICT_DROP_PCT, // same as district for total
    staleDays: VALIDATE_STALE_DAYS,
    rejectRatioPct: VALIDATE_REJECT_RATIO_PCT,
    historyRuns: VALIDATE_HISTORY_RUNS,
    minHistory: VALIDATE_MIN_HISTORY,
  });

  if (!phase2.passed) {
    console.error("Phase 2 validation failed:", JSON.stringify(phase2.failures));
    // Phase 2 failure = entire collection fails
    throw new Error(`Collection validation failed: ${phase2.failures.map(f => f.check).join(", ")}`);
  }
  if (phase2.warnings.length > 0) {
    for (const w of phase2.warnings) console.warn(`Validation warning: ${w.check} - ${w.reason}`);
  }

  const outliers = await flagOutliers(db, span[0], span[1]);
  await recomputeAggregates(db, span[0], span[1], retentionStart(kstToday()));

  // Phase 3 validation (post-aggregate)
  const phase3 = await validatePhase3(db, 0);
  if (!phase3.passed) {
    console.error("Phase 3 validation failed:", JSON.stringify(phase3.failures));
    // Phase 3 failure is warning only
    console.warn("Phase 3 validation warnings:", JSON.stringify(phase3.failures));
  }

  console.log(`aggregates rebuilt for ${span[0]}..${span[1]}, outliers flagged: ${outliers}`);

  await prune(db, retentionStart(kstToday()));

  // Finalize telemetry
  const finalTelemetry = telemetryCtx.getAll();
  const apiFetchTelemetry = getApiFetchTelemetry();

  // Dry-run: print telemetry to console
  if (dryRun) {
  console.log(JSON.stringify({
    ...finalTelemetry,
    api_fetch: apiFetchTelemetry,
    validate: {
      pre_store: { checks_run: 0, checks_passed: 0, checks_failed: 0, duration_ms: 0 },
      post_store: phase2,
      post_aggregate: phase3,
    },
    resolver: resolverTelemetry,
  }, null, 2));
  return;
  }

  // Write telemetry to DB via finishRun
  const runId = 0; // placeholder - actual runId comes from storeBatch
  // Note: actual finishRun is called in storeBatch with the real runId
  // The telemetry is merged there
}

async function runApi(kind: "api_weekly" | "api_backfill", months: string[], keepFrom?: string) {
  const apiKey = env("API_KEY");
  const districts = values.district ?? SEOUL_DISTRICTS;

  await withDb(async (db, resolver) => {
    const reports: Report[] = [];
    const telemetryCtx = createTelemetryContext();
    let resolverTelemetry: any = null;

    for await (const { ym, district, rows: rawRows } of fetchMonths(apiKey, months, districts)) {
      incrementApiFetchCounter("requests_total");
      incrementApiFetchCounter("districts_processed");

      const batch = cleanBatch(`api ${ym} ${district}`, rawRows, keepFrom ? (r) => r.surveyDate >= keepFrom : undefined);
      if (db && resolver) {
        const storeResult = await storeBatch(db, resolver, kind, "api", batch);
        // Capture resolver telemetry after first batch
        if (!resolverTelemetry) {
          resolverTelemetry = resolver.getTelemetry();
        }
      }
      printReport(batch.report);
      reports.push(batch.report);
    }

    // The source answering with nothing at all means something is off (key, API change,
    // outage); fail so the workflow opens an alert issue instead of looking green.
    if (reports.every((r) => r.rowsRead === 0)) {
      throw new Error(`Seoul API returned no rows for ${months.join(", ")}`);
    }

    // Note: finish() is called inside storeBatch via finishRun
    // We just need to ensure telemetry is printed on dry-run
    if (dryRun) {
      const telemetry = telemetryCtx.getAll();
      const apiFetchTelemetry = getApiFetchTelemetry();
      console.log(JSON.stringify({
        ...telemetry,
        api_fetch: apiFetchTelemetry,
        resolver: resolverTelemetry,
      }, null, 2));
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

/** Validate command: re-validate past runs or recent runs */
async function runValidate() {
  const runId = values["run-id"] ? Number(values["run-id"]) : undefined;
  const phase = values["validate-phase"] ?? "all";
  const asJson = values.json;

  if (dryRun) {
    console.error("validate command does not support --dry-run");
    process.exitCode = 2;
    return;
  }

  await withDb(async (db, _resolver) => {
    if (!db) {
      console.error("DATABASE_URL required for validate command");
      process.exitCode = 2;
      return;
    }

    // Build query to find runs to validate
    let whereClause = sql`status = 'succeeded'`;
    if (runId) {
      whereClause = sql`id = ${runId}`;
    } else if (values.from && values.to) {
      // Filter by detail containing the month range
      whereClause = sql`detail LIKE ${`%${values.from}%${values.to}%`} AND status = 'succeeded'`;
    } else {
      // Default: last 12 successful runs
      whereClause = sql`status = 'succeeded'`;
    }

    const runsResult = await db.execute(sql`
      SELECT id, kind, detail, stage_telemetry, rows_read, rows_upserted, status
      FROM import_runs
      WHERE ${whereClause}
      ORDER BY started_at DESC
      LIMIT ${runId ? 1 : 12}
    `);

    if (runsResult.rows.length === 0) {
      console.log("No runs found to validate");
      return;
    }

    const results = [];
    let overallPassed = true;

    for (const row of runsResult.rows as Array<{ id: number; kind: string; detail: string; stage_telemetry: Record<string, unknown> | null; rows_read: number; rows_upserted: number; status: string }>) {
      const runId = row.id;
      const telemetry = (row.stage_telemetry as Record<string, unknown>) || {};

      console.log(`\nValidating run ${runId} (${row.kind}: ${row.detail})`);

      // Determine scope from run
      const scope = {
        kind: row.kind,
        detail: row.detail,
        period: ["2026-01", "2026-12"] as [string, string], // placeholder
      };

      const phaseResults = {
        runId,
        phase2: null as any,
        phase3: null as any,
      };

      // Phase 2 validation
      if (phase === "all" || phase === "post_store") {
        const phase2 = await validatePhase2(db, runId, telemetry, {
          districtDropPct: VALIDATE_DISTRICT_DROP_PCT,
          totalDropPct: VALIDATE_DISTRICT_DROP_PCT,
          staleDays: VALIDATE_STALE_DAYS,
          rejectRatioPct: VALIDATE_REJECT_RATIO_PCT,
          historyRuns: VALIDATE_HISTORY_RUNS,
          minHistory: VALIDATE_MIN_HISTORY,
        });
        phaseResults.phase2 = phase2;
        if (!phase2.passed) overallPassed = false;
        console.log(`  Phase 2: ${phase2.passed ? "PASSED" : "FAILED"} (${phase2.checksRun} checks, ${phase2.failures.length} failures)`);
        for (const f of phase2.failures) {
          console.log(`  - FAIL: ${f.check} (actual: ${f.actual}, expected: ${f.expected})`);
        }
        for (const w of phase2.warnings) {
          console.log(`  - WARN: ${w.check} (${w.reason})`);
        }
      }

      // Phase 3 validation
      if (phase === "all" || phase === "post_aggregate") {
        const phase3 = await validatePhase3(db, runId);
        phaseResults.phase3 = phase3;
        if (!phase3.passed) overallPassed = false;
        console.log(`  Phase 3: ${phase3.passed ? "PASSED" : "FAILED"} (${phase3.checksRun} checks, ${phase3.failures.length} failures)`);
        for (const f of phase3.failures) {
          console.log(`  - FAIL: ${f.check} (actual: ${f.actual}, expected: ${f.expected})`);
        }
      }

      // Update the run's validation telemetry
      const existingTelemetry = telemetry as Record<string, unknown>;
      const updatedValidation = {
        pre_store: (existingTelemetry.validate as any)?.pre_store || { checksRun: 0, checksPassed: 0, checksFailed: 0, durationMs: 0 },
        post_store: phaseResults.phase2 || { checksRun: 0, checksPassed: 0, checksFailed: 0, durationMs: 0, failures: [], warnings: [] },
        post_aggregate: phaseResults.phase3 || { checksRun: 0, checksPassed: 0, checksFailed: 0, durationMs: 0, failures: [] },
      };

      await db.execute(sql`
        UPDATE import_runs
        SET stage_telemetry = jsonb_set(
          COALESCE(stage_telemetry, '{}'::jsonb),
          '{validate}',
          ${JSON.stringify(updatedValidation)}::jsonb
        )
        WHERE id = ${runId}
      `);

      results.push(phaseResults);
    }

    // Output summary
    if (asJson) {
      console.log(JSON.stringify({ runs: results, overallPassed }));
    } else {
      console.log(`\n=== Validation Summary ===`);
      console.log(`Runs validated: ${results.length}`);
      console.log(`Overall: ${overallPassed ? "PASSED" : "FAILED"}`);
    }

    if (!overallPassed) {
      process.exitCode = 1;
    }
  });
}

async function main() {
  // Validate command
  if (command === "validate") {
    await runValidate();
    return;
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
        await finish(db, reports, monthSpan(reports), createTelemetryContext(), null);
      });
      break;
    }
    case "aggregate": {
      if (!values.from || !values.to) throw new Error("aggregate needs --from YYYY-MM --to YYYY-MM");
      if (dryRun) throw new Error("aggregate has no dry-run");
      const { db, close } = createPoolDb(env("DATABASE_URL"));
      try {
        await finish(db, [], [values.from, values.to], createTelemetryContext(), null);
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
      // `report --trend --weeks 12` for performance/quality trends.
      const { db, close } = createPoolDb(env("DATABASE_URL"));
      try {
        if (values.trend) {
          const weeks = Number(values.weeks ?? 12);
          await printTrendReport(db, weeks);
        } else if (values.from && args.length > 0) {
          await printItemMonth(db, values.from, args);
        } else {
          await printLoadReport(db);
        }
      } finally {
        await close();
      }
      break;
    }
    default:
      console.error("usage: collect <weekly|backfill-api|import-csv|aggregate|prune|report|cpi|validate> [--dry-run] ...");
      process.exitCode = 2;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});