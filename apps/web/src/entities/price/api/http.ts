/**
 * Public read API (docs/specs/002-openapi): the same data the pages read, as JSON.
 * Route files in app/api only pick the handler; checks, 404s, the {basis, data} wrapper and
 * logging live here so every endpoint answers the same way.
 */
import "server-only";
import { districtBySlug } from "@priceview/shared/districts";
import { getBasis } from "./basis";
import { getCatalog } from "./catalog";
import { getSeoulCpi } from "./cpi";
import { getGroupDetail, getHome, getItemByDistricts } from "./pages";

type Params = Record<string, string>;

const notFound = (what: string) => Response.json({ error: `${what} not found` }, { status: 404 });

/**
 * Runs one endpoint and logs a single line per (uncached) request, so scans over districts or
 * items show up in the logs (FR-17). A failure is rethrown, not turned into a JSON 500: these
 * routes are cached until the weekly revalidate, and Next caches whatever response they return,
 * while a thrown error is never cached (the last good response keeps being served, if any).
 */
async function serve(route: string, params: Params, run: () => Promise<Response>): Promise<Response> {
  try {
    const res = await run();
    console.info(JSON.stringify({ api: route, status: res.status, ...params }));
    return res;
  } catch (err) {
    console.error(JSON.stringify({ api: route, status: 500, ...params, error: err instanceof Error ? err.message : String(err) }));
    throw err;
  }
}

/** Price data comes with the window it covers, so an answer can say the survey period. */
async function withBasis(data: unknown): Promise<Response> {
  return Response.json({ basis: await getBasis(), data });
}

export function basisResponse(): Promise<Response> {
  return serve("basis", {}, async () => Response.json(await getBasis()));
}

export function catalogResponse(): Promise<Response> {
  return serve("catalog", {}, async () => Response.json(await getCatalog()));
}

/** `null` body = no recent CPI figure; not an error. */
export function cpiResponse(): Promise<Response> {
  return serve("cpi", {}, async () => Response.json(await getSeoulCpi()));
}

export function homeResponse(gu: string): Promise<Response> {
  return serve("home", { gu }, async () => {
    if (!districtBySlug(gu)) return notFound("district");
    return withBasis(await getHome(gu));
  });
}

/** District first, then group, as on the group page. */
export function groupResponse(gu: string, groupSlug: string): Promise<Response> {
  return serve("groups", { gu, groupSlug }, async () => {
    if (!districtBySlug(gu)) return notFound("district");
    const detail = await getGroupDetail(gu, groupSlug);
    if (!detail) return notFound("group");
    return withBasis(detail);
  });
}

/** Same guard as the item page: only a positive integer id is looked up. */
export function itemDistrictsResponse(itemId: string): Promise<Response> {
  return serve("items", { itemId }, async () => {
    const id = /^\d+$/.test(itemId) ? Number(itemId) : NaN;
    if (!Number.isSafeInteger(id) || id <= 0) return notFound("item");
    const data = await getItemByDistricts(id);
    if (!data) return notFound("item");
    return withBasis(data);
  });
}
