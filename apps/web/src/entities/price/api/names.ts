import "server-only";
import { cache } from "react";
import { sql } from "drizzle-orm";
import { CATEGORIES, districtBySlug } from "@priceview/shared/districts";
import { getDictionary, type Lang } from "@/shared/i18n";
import { rows } from "@/shared/api";

type EnglishNames = { items: Map<number, string>; groups: Map<string, string> };

/**
 * English names of items and groups (docs/specs/007-english-support FR-06, FR-07). If the
 * columns are missing (web deployed before migration 0007), English screens fall back to the
 * Korean names instead of failing the build.
 */
const getEnglishNames = cache(async (): Promise<EnglishNames> => {
  try {
    const [items, groups] = await Promise.all([
      rows<{ id: number; name_en: string }>(sql`select id, name_en from items where name_en is not null`),
      rows<{ slug: string; name_en: string }>(sql`select slug, name_en from item_groups where name_en is not null`),
    ]);
    return {
      items: new Map(items.map((r) => [r.id, r.name_en])),
      groups: new Map(groups.map((r) => [r.slug, r.name_en])),
    };
  } catch (err) {
    console.error(JSON.stringify({ names: "en", error: err instanceof Error ? err.message : String(err) }));
    return { items: new Map(), groups: new Map() };
  }
});

/** Display names for one screen language. Korean (the data's own names) is the fallback everywhere. */
export type Names = {
  item(id: number, name: string): string;
  group(slug: string, name: string): string;
  district(slug: string, name?: string): string;
  category(key: string, name: string): string;
};

const KOREAN: Names = {
  item: (_id, name) => name,
  group: (_slug, name) => name,
  district: (slug, name) => districtBySlug(slug)?.name ?? name ?? slug,
  category: (_key, name) => name,
};

export async function getNames(lang: Lang): Promise<Names> {
  if (lang === "ko") return KOREAN;
  const en = await getEnglishNames();
  return {
    item: (id, name) => en.items.get(id) ?? name,
    group: (slug, name) => en.groups.get(slug) ?? (slug === "etc" ? getDictionary(lang).common.other : name),
    district: (slug, name) => districtBySlug(slug)?.nameEn ?? name ?? slug,
    category: (key, name) =>
      CATEGORIES.find((c) => c.key === key)?.nameEn ?? (key === "etc" ? getDictionary(lang).common.other : name),
  };
}
