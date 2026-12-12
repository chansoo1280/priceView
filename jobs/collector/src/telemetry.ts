import { performance } from "node:perf_hooks";

/**
 * Telemetry for a single pipeline stage.
 * All durations in milliseconds, timestamps in ISO 8601.
 */
export interface StageTelemetry {
  started_at: string;
  finished_at: string;
  duration_ms: number;
  [key: string]: unknown;
}

export interface CleanTelemetry extends StageTelemetry {
  rows_input: number;
  rows_kept: number;
  rejected: Record<string, number>;
  duplicates_removed: number;
  conflicts_resolved: number;
  market_names_filled: number;
}

export interface ResolveTelemetry extends StageTelemetry {
  market: { exact: number; by_number: number; new: number; manual: number };
  item: { exact: number; by_number: number; new: number; manual: number };
  districts_created: number;
  market_types_created: number;
}

export interface StoreTelemetry extends StageTelemetry {
  inserted: number;
  updated: number;
  duplicates_on_upsert: number;
  rejected_rows_stored: number;
}

export interface ValidateTelemetry {
  pre_store: StageTelemetry;
  post_store: StageTelemetry & { failures?: Array<Record<string, unknown>>; checksRun: number };
  post_aggregate: StageTelemetry;
}

export interface AggregateTelemetry extends StageTelemetry {
  months_recomputed: number;
  outliers_flagged: number;
  weekly_rows: number;
  monthly_rows: number;
}

export interface PruneTelemetry extends StageTelemetry {
  raw_deleted: number;
  weekly_deleted: number;
  monthly_deleted: number;
}

export interface CpiRefreshTelemetry extends StageTelemetry {
  months_fetched: number;
  upserted: number;
  latest_month: string;
}

export interface ApiFetchTelemetry extends StageTelemetry {
  requests_total: number;
  retries_total: number;
  rows_fetched: number;
  http_errors: number;
  districts_processed: number;
}

/** Full telemetry object written to import_runs.stage_telemetry */
export interface FullTelemetry {
  clean: CleanTelemetry;
  resolve: ResolveTelemetry;
  store: StoreTelemetry;
  validate: ValidateTelemetry;
  aggregate: AggregateTelemetry;
  prune: PruneTelemetry;
  cpi_refresh: CpiRefreshTelemetry;
  api_fetch: ApiFetchTelemetry;
}

interface RunningStage {
  name: keyof FullTelemetry;
  startTime: number;
  startIso: string;
  counters: Record<string, unknown>;
}

let runningStage: RunningStage | null = null;
const completedStages: Map<keyof FullTelemetry, StageTelemetry> = new Map();
let apiFetchCounters = {
  requests_total: 0,
  retries_total: 0,
  rows_fetched: 0,
  http_errors: 0,
  districts_processed: 0,
};

/**
 * Start timing a stage. Call at the beginning of each pipeline stage.
 */
export function markStage<K extends keyof FullTelemetry>(
  name: K,
  initialCounters: Record<string, unknown> = {}
): void {
  if (runningStage) {
    throw new Error(`Stage ${runningStage.name} not ended before starting ${name}`);
  }
  runningStage = {
    name,
    startTime: performance.now(),
    startIso: new Date().toISOString(),
    counters: { ...initialCounters },
  };
}

/**
 * Add a counter value to the currently running stage.
 */
export function addCounter<K extends keyof FullTelemetry>(
  key: string,
  value: number
): void {
  if (!runningStage) {
    // Allow counters before markStage (e.g., API fetch counters)
    if (key.startsWith("api_fetch_")) {
      const k = key.replace("api_fetch_", "") as keyof typeof apiFetchCounters;
      if (k in apiFetchCounters) {
        apiFetchCounters[k] += value;
      }
    }
    return;
  }
  runningStage.counters[key] = value;
}

/**
 * Increment a counter in the currently running stage.
 */
export function incrementCounter(key: string, delta = 1): void {
  if (!runningStage) return;
  const current = (runningStage.counters[key] as number) ?? 0;
  runningStage.counters[key] = current + delta;
}

/**
 * End the current stage and store its telemetry.
 * Returns the completed stage telemetry.
 */
export function endStage<K extends keyof FullTelemetry>(): StageTelemetry {
  if (!runningStage) {
    throw new Error("No running stage to end");
  }
  const endTime = performance.now();
  const telemetry: StageTelemetry = {
    started_at: runningStage.startIso,
    finished_at: new Date().toISOString(),
    duration_ms: Math.round(endTime - runningStage.startTime),
    ...runningStage.counters,
  };
  completedStages.set(runningStage.name, telemetry);
  runningStage = null;
  return telemetry;
}

/**
 * Get the telemetry for a completed stage.
 */
export function getStageTelemetry<K extends keyof FullTelemetry>(
  name: K
): StageTelemetry | undefined {
  return completedStages.get(name);
}

/**
 * Get all completed stage telemetry as a plain object.
 */
export function getAllTelemetry(): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of completedStages) {
    result[key] = value;
  }
  // Include API fetch counters
  if (
    apiFetchCounters.requests_total > 0 ||
    apiFetchCounters.retries_total > 0 ||
    apiFetchCounters.rows_fetched > 0
  ) {
    result.api_fetch = {
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
      duration_ms: 0,
      ...apiFetchCounters,
    };
  }
  return result;
}

/**
 * Reset all telemetry state (for testing or new run).
 */
export function resetTelemetry(): void {
  runningStage = null;
  completedStages.clear();
  apiFetchCounters = {
    requests_total: 0,
    retries_total: 0,
    rows_fetched: 0,
    http_errors: 0,
    districts_processed: 0,
  };
}

/**
 * Increment API fetch counters (called from api.ts).
 */
export function incrementApiFetchCounter(
  key: "requests_total" | "retries_total" | "rows_fetched" | "http_errors" | "districts_processed",
  delta = 1
): void {
  apiFetchCounters[key] += delta;
}

/**
 * Get API fetch counters for inclusion in telemetry.
 */
export function getApiFetchTelemetry(): ApiFetchTelemetry {
  return {
    started_at: new Date().toISOString(),
    finished_at: new Date().toISOString(),
    duration_ms: 0,
    ...apiFetchCounters,
  };
}

/**
 * Merge two telemetry objects (for re-validation updates).
 * Shallow merge of stage objects.
 */
export function mergeTelemetry(
  existing: Record<string, unknown>,
  update: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...existing };
  for (const key of Object.keys(update)) {
    const existingStage = existing[key];
    const updateStage = update[key];
    if (existingStage && updateStage && typeof existingStage === "object" && typeof updateStage === "object") {
      result[key] = { ...existingStage as Record<string, unknown>, ...updateStage as Record<string, unknown> };
    } else {
      result[key] = updateStage;
    }
  }
  return result;
}

/**
 * Create a fresh telemetry context for a new collection run.
 * Use this instead of module-level state for better testability.
 */
export function createTelemetryContext() {
  let currentStage: RunningStage | null = null;
  const stages: Map<keyof FullTelemetry, StageTelemetry> = new Map();
  let apiCounters = {
    requests_total: 0,
    retries_total: 0,
    rows_fetched: 0,
    http_errors: 0,
    districts_processed: 0,
  };

  return {
    markStage: <K extends keyof FullTelemetry>(name: K, initialCounters: Record<string, unknown> = {}) => {
      if (currentStage) throw new Error(`Stage ${currentStage.name} not ended`);
      currentStage = {
        name,
        startTime: performance.now(),
        startIso: new Date().toISOString(),
        counters: { ...initialCounters },
      };
    },
    addCounter: (key: string, value: number) => {
      if (currentStage) currentStage.counters[key] = value;
    },
    incrementCounter: (key: string, delta = 1) => {
      if (currentStage) currentStage.counters[key] = (currentStage.counters[key] as number ?? 0) + delta;
    },
    endStage: <K extends keyof FullTelemetry>(): StageTelemetry => {
      if (!currentStage) throw new Error("No running stage");
      const endTime = performance.now();
      const telemetry: StageTelemetry = {
        started_at: currentStage.startIso,
        finished_at: new Date().toISOString(),
        duration_ms: Math.round(endTime - currentStage.startTime),
        ...currentStage.counters,
      };
      stages.set(currentStage.name, telemetry);
      currentStage = null;
      return telemetry;
    },
    incrementApiCounter: (key: keyof typeof apiCounters, delta = 1) => {
      apiCounters[key] += delta;
    },
    getAll: (): Record<string, unknown> => {
      const result: Record<string, unknown> = {};
      for (const [key, value] of stages) {
        result[key] = value;
      }
      if (
        apiCounters.requests_total > 0 ||
        apiCounters.retries_total > 0 ||
        apiCounters.rows_fetched > 0
      ) {
        result.api_fetch = {
          started_at: new Date().toISOString(),
          finished_at: new Date().toISOString(),
          duration_ms: 0,
          ...apiCounters,
        };
      }
      return result;
    },
    reset: () => {
      currentStage = null;
      stages.clear();
      apiCounters = {
        requests_total: 0,
        retries_total: 0,
        rows_fetched: 0,
        http_errors: 0,
        districts_processed: 0,
      };
    },
  };
}

export type TelemetryContext = ReturnType<typeof createTelemetryContext>;