/** Number and date formatting for the screens. No price rules here: those are in entities/price/lib/format. */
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

/** "+12%" / "-3%" / "0%", whole numbers */
export function formatWholePct(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${Math.abs(value)}%`;
}
