import type { Metadata } from "next";
import { languageAlternates, type Lang } from "@/shared/i18n";

export function startMetadata(lang: Lang): Metadata {
  return { alternates: languageAlternates(lang, "/") };
}
