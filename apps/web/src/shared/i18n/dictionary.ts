import { en } from "./dictionaries/en";
import { ja } from "./dictionaries/ja";
import { ko, type Dictionary } from "./dictionaries/ko";
import type { Lang } from "./config";

const DICTIONARIES: Record<Lang, Dictionary> = { ko, en, ja };

/** Screen text for a language. The dictionaries are small, so they are bundled, not loaded. */
export function getDictionary(lang: Lang): Dictionary {
  return DICTIONARIES[lang];
}
