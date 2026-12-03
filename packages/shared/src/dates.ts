/** Date helpers on ISO strings (YYYY-MM-DD, months as YYYY-MM or YYYY-MM-01). Korea time where it matters. */

const KST_OFFSET_MS = 9 * 3_600_000;

/** Today in Korea, as YYYY-MM-DD. */
export function kstToday(now = Date.now()): string {
  return new Date(now + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** First day of the current month in Korea, as YYYY-MM-01. */
export function kstMonthStart(now = Date.now()): string {
  return `${kstToday(now).slice(0, 7)}-01`;
}

/** `iso` plus `days` days (negative goes back). */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** First day of the month `months` months after the month of `iso` (negative goes back), as YYYY-MM-01. */
export function addMonths(iso: string, months: number): string {
  const [y, m] = iso.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 10);
}

/** YYYY-MM strings from `from` to `to`, inclusive. */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  let [y, m] = from.split("-").map(Number) as [number, number];
  const [ty, tm] = to.split("-").map(Number) as [number, number];
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    if (++m > 12) [y, m] = [y + 1, 1];
  }
  return out;
}

/** The `count` month starts (YYYY-MM-01) ending with the month of `last`, oldest first. */
export function monthsBack(last: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addMonths(last, i - count + 1));
}
