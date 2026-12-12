import type { Basis } from "@/entities/price";
import { isFlat, WINDOW_WEEKS } from "./rules";

const won = new Intl.NumberFormat("ko-KR");

export function formatWon(value: number): string {
  return won.format(Math.round(value));
}

/** "+1,200원" / "-300원" / "0원" */
export function formatChange(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${won.format(Math.abs(Math.round(value)))}원`;
}

/** "+3.2%" */
export function formatPct(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${Math.abs(value).toFixed(1)}%`;
}

/** "2026-11-02" -> "11/2" */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${Number(m)}/${Number(d)}`;
}

/** "2026-06-01" -> "6월" */
export function monthLabel(iso: string): string {
  return `${Number(iso.split("-")[1])}월`;
}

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

/** "+12%" / "-3%" / "0%", whole numbers */
export function formatWholePct(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${Math.abs(value)}%`;
}

/** "최근 4주(11/2~11/29) 평균": every screen shows what period the numbers cover. */
export function basisText(basis: Basis): string {
  return `최근 ${WINDOW_WEEKS}주(${shortDate(basis.from)}~${shortDate(basis.to)}) 평균`;
}