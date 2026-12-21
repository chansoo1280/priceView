export {
  DEFAULT_LANG,
  isLang,
  LANG_NAMES,
  LANGS,
  langForDevice,
  LOCALES,
  localePath,
  splitLangPath,
  type Lang,
} from "./config";
export { getDictionary } from "./dictionary";
export { languageAlternates } from "./metadata";
export type { Dictionary } from "./dictionaries/ko";
export { LangProvider, useI18n, useLang } from "./LangProvider";
