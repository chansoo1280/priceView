/** Price wording that depends on the rules in config/rules.ts. Generic number formatting is in @/shared/lib/format. */
import { shortDate } from "@/shared/lib/format";
import { isFlat, WINDOW_WEEKS } from "../config/rules";
import type { Basis } from "../model/types";

/** Up/down/flat for colouring. Small changes count as flat (rules.FLAT_PCT, web-plan 1-2). */
export function trend(pct: number | null): "up" | "down" | "flat" {
  if (pct === null || isFlat(pct)) return "flat";
  return pct > 0 ? "up" : "down";
}

/** vs the usual price (feature-proposals 3-1): "평소보다 8% 저렴" / "평소보다 5% 비쌈" / "평소와 비슷" */
export function formatUsual(pct: number): string {
  if (isFlat(pct)) return "평소와 비슷";
  return `평소보다 ${Math.abs(pct)}% ${pct < 0 ? "저렴" : "비쌈"}`;
}

/** "최근 4주(11/2~11/29) 평균": every screen shows what period the numbers cover. */
export function basisText(basis: Basis): string {
  return `최근 ${WINDOW_WEEKS}주(${shortDate(basis.from)}~${shortDate(basis.to)}) 평균`;
}