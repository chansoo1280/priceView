import "server-only";
import { cache } from "react";
import { sql } from "drizzle-orm";
import { CATEGORIES, districtByName, marketKeyByName, SEOUL, type MarketKey } from "@priceview/shared/districts";
import { WINDOW_DAYS } from "../config/rules";
import type { CatalogGroup, CatalogItem, Category } from "../model/types";
import { getBasis } from "./basis";
import { days, rows } from "@/shared/api";

type Lookups = {
  districtId: Map<string, number>; // slug -> id
  districtSlug: Map<number, string>; // id -> slug
  marketKey: Map<number, MarketKey>; // id -> key
};

/** DB ids of districts and market types, mapped to the slugs/keys the screens use. */
export const getLookups = cache(async (): Promise<Lookups> => {
  const [ds, ms] = await Promise.all([
    rows<{ id: number; name: string }>(sql`select id, name from districts`),
    rows<{ id: number; name: string }>(sql`select id, name from market_types`),
  ]);
  const districtId = new Map<string, number>();
  const districtSlug = new Map<number, string>();
  for (const d of ds) {
    const known = districtByName(d.name);
    if (!known) continue;
    districtId.set(known.slug, d.id);
    districtSlug.set(d.id, known.slug);
  }
  const marketKey = new Map<number, MarketKey>();
  for (const m of ms) {
    const key = marketKeyByName(m.name);
    if (key) marketKey.set(m.id, key);
  }
  return { districtId, districtSlug, marketKey };
});

/** District id for a slug; null = 서울 전체. */
export async function resolveDistrict(slug: string): Promise<number | null> {
  if (slug === SEOUL) return null;
  const { districtId } = await getLookups();
  const id = districtId.get(slug);
  if (id === undefined) throw new Error(`unknown district ${slug}`);
  return id;
}

const ETC = { slug: "etc", name: "기타", category: "etc", icon: "/icons/groups/etc.svg" };

/** Groups with at least one item that has a Seoul-wide price in the current window. */
export const getCatalog = cache(async (): Promise<{ groups: CatalogGroup[]; categories: Category[] }> => {
  const basis = await getBasis();
  const list = await rows<{
    id: number;
    name: string;
    slug: string | null;
    group_name: string | null;
    category: string | null;
    icon: string | null;
  }>(sql`
    select i.id, i.name, g.slug, g.name as group_name, g.category, g.icon
    from items i
    left join item_groups g on g.id = i.group_id
    where not i.hidden
      and exists (
          select 1 from agg_weekly_prices a
          where a.item_id = i.id and a.district_id is null and a.market_type_id is null
            and a.week > ${basis.week}::date - ${days(WINDOW_DAYS)} and a.week <= ${basis.week}::date)
    order by g.sort_order nulls last, i.name`);

  const groups = new Map<string, CatalogGroup>();
  for (const r of list) {
    const g = r.slug ? { slug: r.slug, name: r.group_name!, category: r.category!, icon: r.icon! } : ETC;
    let group = groups.get(g.slug);
    if (!group) {
      group = { ...g, items: [] };
      groups.set(g.slug, group);
    }
    group.items.push({ id: r.id, name: r.name, groupSlug: g.slug });
  }
  const all = [...groups.values()];
  const categories: Category[] = [...CATEGORIES, { key: "etc", name: "기타" }]
    .map((c) => ({ key: c.key, name: c.name, groups: all.filter((g) => g.category === c.key) }))
    .filter((c) => c.groups.length > 0);
  return { groups: all, categories };
});

export async function getGroup(slug: string): Promise<CatalogGroup | undefined> {
  const { groups } = await getCatalog();
  return groups.find((g) => g.slug === slug);
}

/** Catalog identity only; metadata does not need the full district price query. */
export async function getCatalogItem(itemId: number): Promise<CatalogItem | undefined> {
  const { groups } = await getCatalog();
  for (const group of groups) {
    const item = group.items.find((i) => i.id === itemId);
    if (item) return item;
  }
  return undefined;
}
