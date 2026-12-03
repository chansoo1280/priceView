import type { Basis } from "@/lib/queries";
import { shortDate } from "@/lib/format";

/** "최근 4주(11/2~11/29) 평균" — every screen shows what period the numbers cover. */
export function basisText(basis: Basis): string {
  return `최근 4주(${shortDate(basis.from)}~${shortDate(basis.to)}) 평균`;
}
