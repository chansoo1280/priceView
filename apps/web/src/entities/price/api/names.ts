import "server-only";
import { cache } from "react";
import { sql } from "drizzle-orm";
import { CATEGORIES, districtBySlug } from "@priceview/shared/districts";
import { getDictionary, localName, type Lang } from "@/shared/i18n";
import { rows } from "@/shared/api";

type LocalNames = { items: Map<number, string>; groups: Map<string, string> };

/** DB columns holding each non-Korean language's item and group names (migrations 0007, 0008). */
const COLUMNS = { en: "name_en", ja: "name_ja" } as const;

/**
 * Item and group names in one language (docs/specs/007-english-support FR-06, FR-07; spec 008).
 * If the column is missing (web deployed before its migration), those screens fall back to the
 * Korean names instead of failing the build.
 */
const getLocalNames = cache(async (lang: keyof typeof COLUMNS): Promise<LocalNames> => {
  const col = sql.raw(COLUMNS[lang]);
  try {
    const [items, groups] = await Promise.all([
      rows<{ id: number; name: string }>(sql`select id, ${col} as name from items where ${col} is not null`),
      rows<{ slug: string; name: string }>(sql`select slug, ${col} as name from item_groups where ${col} is not null`),
    ]);
    return {
      items: new Map(items.map((r) => [r.id, r.name])),
      groups: new Map(groups.map((r) => [r.slug, r.name])),
    };
  } catch (err) {
    console.error(JSON.stringify({ names: lang, error: err instanceof Error ? err.message : String(err) }));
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
  const local = await getLocalNames(lang);
  const other = getDictionary(lang).common.other;
  return {
    item: (id, name) => local.items.get(id) ?? name,
    group: (slug, name) => local.groups.get(slug) ?? (slug === "etc" ? other : name),
    district: (slug, name) => {
      const d = districtBySlug(slug);
      return d ? localName(d, lang) : (name ?? slug);
    },
    category: (key, name) => {
      const c = CATEGORIES.find((x) => x.key === key);
      return c ? localName(c, lang) : key === "etc" ? other : name;
    },
  };
}
