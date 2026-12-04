/**
 * Every rule that decides what the screens say, in one place (docs/refactoring-report.md P2).
 * Change a value here and the home summary, cards, lists and chart all follow.
 * Collector-side rules (outliers, retention) live in jobs/collector/src/aggregate.ts.
 */

// ---------------------------------------------------------------------------
// Price basis (web-plan 0-1, decided 2026-12-03)
// ---------------------------------------------------------------------------

/** One comparison window: the last 4 complete weeks, compared with the 4 weeks before. */
export const WINDOW_WEEKS = 4;
export const WINDOW_DAYS = WINDOW_WEEKS * 7;

/** "A year ago" for the yoy comparison: 52 weeks back, so the window covers the same weekdays. */
export const YEAR_DAYS = 52 * 7;

/**
 * A week counts as complete when it has at least this share of the median row count of the
 * weeks before it. A week the source has only partly published is skipped until the next run.
 */
export const COMPLETE_WEEK_RATIO = 0.8;
/** How many earlier weeks that median is taken over. */
export const COMPLETE_WEEK_LOOKBACK = 4;
/** How far back (days) to look for the latest complete week. */
export const BASIS_SEARCH_DAYS = 70;

// ---------------------------------------------------------------------------
// Up / down / usual price (web-plan 1-2, feature-proposals 3-1, 3-5)
// ---------------------------------------------------------------------------

/** Changes under this many percent count as flat ("평소와 비슷", grey, not counted as up/down). */
export const FLAT_PCT = 1;

/** The usual price is the mean of the last USUAL_MONTHS monthly averages... */
export const USUAL_MONTHS = 12;
/** ...and needs at least this many of them (seasonal items drop out). */
export const USUAL_MIN_MONTHS = 10;

/** 지금 싼/비싼 품목: at least this many samples in the window, so one odd market can't lead. */
export const MOVER_MIN_SAMPLES = 4;
/** How many items each of those lists shows. */
export const MOVER_COUNT = 3;

// ---------------------------------------------------------------------------
// Chart (feature-proposals 3-3)
// ---------------------------------------------------------------------------

/** Months in the trend chart. */
export const CHART_MONTHS = 12;

/** True when a % change is small enough to call flat. */
export function isFlat(pct: number): boolean {
  return Math.abs(pct) < FLAT_PCT;
}

// ---------------------------------------------------------------------------
// Seoul consumer price index line on the home screen (KOSIS)
// ---------------------------------------------------------------------------

/**
 * Hide the CPI line when its latest month is more than this many months before the current
 * month (KST). The index comes out early the next month, so 1-2 is normal; more means the
 * KOSIS refresh has stopped and the figure would mislead.
 */
export const CPI_MAX_AGE_MONTHS = 3;
