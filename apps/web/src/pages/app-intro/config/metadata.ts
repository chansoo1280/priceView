import type { Metadata } from "next";
import { getDictionary, languageAlternates, type Lang } from "@/shared/i18n";

export function appIntroMetadata(lang: Lang): Metadata {
  return { title: getDictionary(lang).meta.intro, alternates: languageAlternates(lang, "/settings/intro") };
}
