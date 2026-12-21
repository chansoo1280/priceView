import type { District } from "@priceview/shared/districts";
import type { Lang } from "@/shared/i18n";

/** District name in the screen language (docs/specs/007-english-support FR-06). */
export function districtLabel(d: District, lang: Lang): string {
  return lang === "en" ? d.nameEn : d.name;
}
