/**
 * Number and date formatting for the screens. No price rules here: those are in entities/price/lib/format.
 * Every function takes the screen language (docs/specs/007-english-support FR-08); prices stay in won.
 */
import { DEFAULT_LANG, getDictionary, LOCALES, type Lang } from "@/shared/i18n";

const numbers = new Map<Lang, Intl.NumberFormat>();
function number(lang: Lang): Intl.NumberFormat {
  let f = numbers.get(lang);
  if (!f) numbers.set(lang, (f = new Intl.NumberFormat(LOCALES[lang])));
  return f;
}

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "1,200" (no unit). */
export function formatWon(value: number, lang: Lang = DEFAULT_LANG): string {
  return number(lang).format(Math.round(value));
}

/** "1,200원" / "₩1,200" / "1,200ウォン". */
export function formatPrice(value: number, lang: Lang = DEFAULT_LANG): string {
  return getDictionary(lang).price.won(formatWon(value, lang));
}

/** "+1,200원" / "-300원" / "0원"; English "+₩1,200". */
export function formatChange(value: number, lang: Lang = DEFAULT_LANG): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${formatPrice(Math.abs(value), lang)}`;
}

/** "+3.2%" */
export function formatPct(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${Math.abs(value).toFixed(1)}%`;
}

/** "2026-11-02" -> "11/2" / "Nov 2" */
export function shortDate(iso: string, lang: Lang = DEFAULT_LANG): string {
  const [, m, d] = iso.split("-");
  if (lang === "en") return `${EN_MONTHS[Number(m) - 1]} ${Number(d)}`;
  return `${Number(m)}/${Number(d)}`;
}

/** "2026-06-01" -> "6월" / "Jun" / "6月" */
export function monthLabel(iso: string, lang: Lang = DEFAULT_LANG): string {
  const m = Number(iso.split("-")[1]);
  if (lang === "en") return EN_MONTHS[m - 1]!;
  return lang === "ja" ? `${m}月` : `${m}월`;
}

/** "+12%" / "-3%" / "0%", whole numbers */
export function formatWholePct(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  return `${sign}${Math.abs(value)}%`;
}
