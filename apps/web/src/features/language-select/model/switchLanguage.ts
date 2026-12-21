"use client";
import { localePath, splitLangPath, type Lang } from "@/shared/i18n";
import { KEYS, writeStored } from "@/shared/lib/storage";

/**
 * Saves the language and opens the same page in it (docs/specs/007-english-support FR-03).
 * Each language has its own root layout, so this is a full page load; `replace` keeps the
 * other language out of the back history.
 */
export function switchLanguage(next: Lang) {
  writeStored(KEYS.lang, next);
  const { path } = splitLangPath(window.location.pathname);
  window.location.replace(localePath(next, path) + window.location.search);
}
