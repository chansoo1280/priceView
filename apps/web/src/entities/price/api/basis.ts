import "server-only";
import { cache } from "react";
import { sql } from "drizzle-orm";
import { pickBasis } from "../model/compute";
import { BASIS_SEARCH_DAYS } from "../config/rules";
import type { Basis } from "../model/types";
import { days, rows } from "@/shared/api";

/** The week every screen's numbers end with (see `pickBasis`). Once per page build. */
export const getBasis = cache(async (): Promise<Basis> => {
  const counts = await rows<{ week: string; n: number }>(sql`
    select week::text as week, count(*)::int as n
    from agg_weekly_prices
    where week > (select max(week) from agg_weekly_prices) - ${days(BASIS_SEARCH_DAYS)}
    group by week
    order by week desc`);
  return pickBasis(counts);
});