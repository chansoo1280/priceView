import { en } from "./dictionaries/en";
import { ko, type Dictionary } from "./dictionaries/ko";
import type { Lang } from "./config";

const DICTIONARIES: Record<Lang, Dictionary> = { ko, en };

/** Screen text for a language. Both dictionaries are small, so they are bundled, not loaded. */
export function getDictionary(lang: Lang): Dictionary {
  return DICTIONARIES[lang];
}
