/** The web app's DB access. Server only; runs while a page is built, never per visitor. */
import "server-only";
import { createWebDb } from "@priceview/db";
import { sql, type SQL } from "drizzle-orm";

const db = createWebDb();

export async function rows<T>(query: SQL): Promise<T[]> {
  const result = await db.execute(query);
  return result.rows as T[];
}

/** A day count from entities/price/config/rules as an SQL literal (`date - $1` with a bound parameter is ambiguous). */
export function days(n: number): SQL {
  return sql.raw(String(Math.trunc(n)));
}

/** Rows for one district, or the Seoul-wide rows (district_id NULL). */
export function districtFilter(districtId: number | null): SQL {
  return districtId === null ? sql`district_id is null` : sql`district_id = ${districtId}`;
}

/** `item_id in (...)` list. */
export function idList(ids: number[]): SQL {
  return sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );
}