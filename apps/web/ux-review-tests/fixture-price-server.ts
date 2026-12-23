/**
 * Test-only DB/data boundary. run.mjs copies this file over index.server.ts in a
 * temporary copy of the WEB app; the actual pages, components, CSS, routes and
 * /api/revalidate handler are unchanged. All readers use the same generation
 * file; we never inject old data for a particular page or request.
 */
import "server-only";
import { readFileSync } from "node:fs";
import { CATEGORIES, DISTRICTS, districtBySlug, type MarketKey } from "@priceview/shared/districts";
import type {
  Basis, ByMarket, CatalogGroup, CatalogItem, Category, GroupDetail, HomeData,
  ItemByDistricts, MonthPoint, Stat,
} from "@/entities/price";
import type { Lang } from "@/shared/i18n";

function generation(): "A" | "B" {
  const file = process.env.PV_UX_FIXTURE_STATE;
  if (!file) throw new Error("PV_UX_FIXTURE_STATE is required; never run against production");
  const value = readFileSync(file, "utf8").trim();
  if (value !== "A" && value !== "B") throw new Error("invalid fixture generation: " + value);
  return value;
}
const bases: Record<"A" | "B", Basis> = {
  A: { week: "2026-12-07", from: "2026-11-16", to: "2026-12-13" },
  B: { week: "2026-12-14", from: "2026-11-23", to: "2026-12-20" },
};
const item = (id: number, name: string, groupSlug: string): CatalogItem => ({ id, name, groupSlug });
const group = (slug: string, name: string, category: string, items: CatalogItem[], icon = "/icons/groups/etc.svg"): CatalogGroup => ({ slug, name, category, icon, items });
const potato = group("potato", "감자·고구마", "vegetable", [
  item(87, "감자 100g", "potato"), item(19, "고구마(밤고구마) 1kg", "potato"), item(20, "고구마(호박고구마) 1kg", "potato"),
], "/icons/groups/potato.svg");
const citrus = group("citrus", "귤·오렌지", "fruit", [item(11, "귤(제주산) 10개", "citrus"), item(80, "오렌지(수입산) 1개", "citrus")], "/icons/groups/citrus.svg");
const greens = ["napa-cabbage", "radish", "cabbage", "leafy", "onion-garlic", "carrot", "cucumber", "pepper", "tomato", "mushroom", "bean-sprouts"].map((slug, i) =>
  group(slug, ["배추", "무", "양배추", "상추", "양파", "당근", "오이", "고추", "토마토", "버섯", "콩나물"][i]!, "vegetable",
    [item(100 + i, ["배추", "무", "양배추", "상추", "양파", "당근", "오이", "고추", "토마토", "버섯", "콩나물"][i]! + " 1개", slug)],
    "/icons/groups/" + slug + ".svg"));
const household = ["detergent", "bath", "dental"].map((slug, i) => group(slug, ["세제", "샴푸·비누", "치약·칫솔"][i]!, "household", [item(200 + i, ["세제", "샴푸", "치약"][i]! + " 1개", slug)], "/icons/groups/" + slug + ".svg"));
const groups = [potato, ...greens, citrus, ...household];
const categories: Category[] = CATEGORIES.map(c => ({ key: c.key, name: c.name, groups: groups.filter(g => g.category === c.key) })).filter(c => c.groups.length > 0);
const marketKeys: MarketKey[] = ["all", "traditional", "mart"];

function stat(id: number, market: MarketKey, version: "A" | "B"): Stat {
  const vanilla = id === 11 ? (version === "A" ? 4579 : 4694) :
    id === 20 ? 5964 : id === 19 ? 5776 : id === 87 ? 347 : 1500 + id;
  const price = vanilla + (market === "traditional" ? 99 : market === "mart" ? -371 : 0);
  // Distinct market values; all home, group and district readers share exactly this function.
  const usualPct = id === 11 && market === "mart" ? null : id === 11 ? -30 : id === 20 ? -2 : 20;
  return { price, change: id === 11 ? -542 : 74, pct: id === 11 ? -10.3 : 1.3, n: 19, prevN: 16, usualPct, yoyPct: 5 };
}
const byMarket = (id: number, version: "A" | "B"): ByMarket => ({
  all: stat(id, "all", version), traditional: stat(id, "traditional", version), mart: stat(id, "mart", version),
});
function months(id: number, market: MarketKey, version: "A" | "B"): MonthPoint[] {
  return Array.from({ length: 12 }, (_, i) => ({ month: "2026-" + String(i + 1).padStart(2, "0") + "-01", price: stat(id, market, version).price! + i * 10 }));
}
const byMonths = (id: number, v: "A" | "B") => Object.fromEntries(marketKeys.map(key => [key, months(id, key, v)])) as Record<MarketKey, MonthPoint[]>;
export async function getBasis() { return bases[generation()]; }
export async function getCatalog() { return { groups, categories }; }
export async function getSeoulCpi() { return { month: "2026-11-01", pct: 2.5 }; }
export async function getNames(_lang: Lang) {
  return {
    item: (_id: number, name: string) => name,
    group: (_slug: string, name: string) => name,
    district: (slug: string, name?: string) => districtBySlug(slug)?.name ?? name ?? slug,
    category: (_key: string, name: string) => name,
  };
}
export async function getHome(_gu: string): Promise<HomeData> {
  const v = generation();
  const mover = (i: CatalogItem) => ({ itemId: i.id, name: i.name, groupSlug: i.groupSlug, stat: stat(i.id, "all", v) });
  return { up: 9, down: 2, cheap: [mover(citrus.items[0]!)], pricey: [mover(potato.items[0]!)] };
}
export async function getGroupDetail(gu: string, slug: string): Promise<GroupDetail | undefined> {
  const g = groups.find(i => i.slug === slug);
  if (!g) return undefined;
  const v = generation();
  return { group: g, items: g.items.map(i => ({ id: i.id, name: i.name, stats: byMarket(i.id, v), months: byMonths(i.id, v), seoulMonths: gu === "seoul" ? null : byMonths(i.id, v) })), partialMonth: "2026-12-01" };
}
export async function getItemByDistricts(id: number): Promise<ItemByDistricts | undefined> {
  const i = groups.flatMap(g => g.items).find(i => i.id === id);
  if (!i) return undefined;
  const v = generation();
  return { item: i, rows: DISTRICTS.map(d => ({ slug: d.slug, name: d.name, stats: byMarket(id, v) })) };
}
const withBasis = async (data: unknown) => Response.json({ basis: await getBasis(), data });
export async function basisResponse() { return Response.json(await getBasis()); }
export async function catalogResponse() { return Response.json(await getCatalog()); }
export async function cpiResponse() { return Response.json(await getSeoulCpi()); }
export async function homeResponse(gu: string) { return withBasis(await getHome(gu)); }
export async function groupResponse(gu: string, slug: string) { return withBasis(await getGroupDetail(gu, slug)); }
export async function itemDistrictsResponse(id: string) { return withBasis(await getItemByDistricts(Number(id))); }
