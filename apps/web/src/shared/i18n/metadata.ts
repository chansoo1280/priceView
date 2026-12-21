import type { Metadata } from "next";
import { DEFAULT_LANG, LANGS, LOCALES, localePath, type Lang } from "./config";

/**
 * `<link rel="canonical">` and `<link rel="alternate" hreflang>` for a page that exists in every
 * language (docs/specs/007-english-support FR-01). `path` is the Korean path, e.g. "/mapo".
 */
export function languageAlternates(lang: Lang, path: string): Metadata["alternates"] {
  const languages: Record<string, string> = { "x-default": localePath(DEFAULT_LANG, path) };
  for (const l of LANGS) languages[LOCALES[l]] = localePath(l, path);
  return { canonical: localePath(lang, path), languages };
}
