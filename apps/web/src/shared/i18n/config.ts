/**
 * Screen languages (docs/specs/007-english-support, 008-japanese-support). Korean keeps today's URLs; every other
 * language is the same path under `/${lang}` (FR-01). Adding a language = a dictionary file
 * plus its entry here and a route folder under app/.
 */
export const LANGS = ["ko", "en", "ja"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "ko";

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGS as readonly string[]).includes(value);
}

/** BCP 47 locale for Intl formatting and `<html lang>`. */
export const LOCALES: Record<Lang, string> = { ko: "ko-KR", en: "en-US", ja: "ja-JP" };

/** "/mapo" -> "/en/mapo" for English, unchanged for Korean. "/" -> "/en". */
export function localePath(lang: Lang, path: string): string {
  if (lang === DEFAULT_LANG) return path;
  return path === "/" ? `/${lang}` : `/${lang}${path}`;
}

/** Splits a pathname into its language and the Korean path: "/en/mapo" -> { lang: "en", path: "/mapo" }. */
export function splitLangPath(pathname: string): { lang: Lang; path: string } {
  for (const lang of LANGS) {
    if (lang === DEFAULT_LANG) continue;
    if (pathname === `/${lang}`) return { lang, path: "/" };
    if (pathname.startsWith(`/${lang}/`)) return { lang, path: pathname.slice(lang.length + 1) };
  }
  return { lang: DEFAULT_LANG, path: pathname || "/" };
}

/**
 * Language for a first run with nothing saved (FR-02-3): Korean for a Korean device, Japanese
 * for a Japanese device (spec 008), English for every other device language.
 */
export function langForDevice(deviceLanguage: string | undefined): Lang {
  const l = deviceLanguage?.toLowerCase() ?? "";
  if (!l || l.startsWith("ko")) return "ko";
  return l.startsWith("ja") ? "ja" : "en";
}

/** Shown in the language select in each language's own words (FR-03). */
export const LANG_NAMES: Record<Lang, string> = { ko: "한국어", en: "English", ja: "日本語" };

/** A fixed name (district, market type, category) in the screen language: `name` is Korean. */
export function localName(entry: { name: string; nameEn: string; nameJa: string }, lang: Lang): string {
  return lang === "en" ? entry.nameEn : lang === "ja" ? entry.nameJa : entry.name;
}
