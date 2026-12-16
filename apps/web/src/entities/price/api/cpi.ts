/** Seoul consumer price index from KOSIS (table cpi_monthly, filled by the weekly collection). */
import "server-only";
import { sql } from "drizzle-orm";
import { addMonths, kstMonthStart } from "@priceview/shared/dates";
import { cpiChange } from "../model/compute";
import { CPI_MAX_AGE_MONTHS } from "../config/rules";
import type { CpiChange } from "../model/types";
import { rows } from "@/shared/api";

/** The home line's figure, or null (no data yet, stale, or the table is missing) so the line hides. */
export async function getSeoulCpi(): Promise<CpiChange | null> {
  const current = kstMonthStart();
  try {
    const list = await rows<{ month: string; index: string | number }>(sql`
      select month::text as month, index
      from cpi_monthly
      where region = '서울특별시' and month >= ${addMonths(current, -(CPI_MAX_AGE_MONTHS + 13))}::date`);
    return cpiChange(
      list.map((r) => ({ month: r.month, index: Number(r.index) })),
      current,
    );
  } catch (err) {
    // A side line: never let it break the home page (e.g. before the migration is applied).
    console.warn("cpi_monthly not readable:", err instanceof Error ? err.message : err);
    return null;
  }
}