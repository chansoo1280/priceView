/** Price wording that depends on the rules in config/rules.ts. Generic number formatting is in @/shared/lib/format. */
import { DEFAULT_LANG, getDictionary, type Lang } from "@/shared/i18n";
import { shortDate } from "@/shared/lib/format";
import { isFlat, WINDOW_WEEKS } from "../config/rules";
import type { Basis } from "../model/types";

/** Up/down/flat for colouring. Small changes count as flat (rules.FLAT_PCT, web-plan 1-2). */
export function trend(pct: number | null): "up" | "down" | "flat" {
  if (pct === null || isFlat(pct)) return "flat";
  return pct > 0 ? "up" : "down";
}

/** vs the usual price (feature-proposals 3-1): "평소보다 8% 저렴" / "평소보다 5% 비쌈" / "평소와 비슷" */
export function formatUsual(pct: number, lang: Lang = DEFAULT_LANG): string {
  const t = getDictionary(lang).price;
  if (isFlat(pct)) return t.usualFlat;
  return t.usual(Math.abs(pct), pct < 0);
}

/** "최근 4주(11/2~11/29) 평균": every screen shows what period the numbers cover. */
export function basisText(basis: Basis, lang: Lang = DEFAULT_LANG): string {
  return getDictionary(lang).price.basis(WINDOW_WEEKS, shortDate(basis.from, lang), shortDate(basis.to, lang));
}
