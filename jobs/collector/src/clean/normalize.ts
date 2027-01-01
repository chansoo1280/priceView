/** Pure text/number/date helpers used by the cleaning step. No I/O. */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·" };

/** "&amp;middot;" -> "&middot;" -> "·". Decodes until stable (the source double-escapes). */
export function decodeEntities(value: string): string {
  let prev: string;
  let out = value;
  do {
    prev = out;
    out = out.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1] === "x" || e[1] === "X" ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1));
        return Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    });
  } while (out !== prev);
  return out;
}

/** Decode HTML entities, full-width -> half-width, trim, collapse spaces, drop zero-width chars, tidy brackets. */
export function normText(value: string | undefined): string {
  if (value == null) return "";
  return decodeEntities(value)
    .normalize("NFKC")
    .replace(/[​-‍﻿]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\s*\(\s*/g, "(")
    .trim();
}

/** Source numbers sometimes come as "12", "012", "12.0". Keep a stable string key. */
export function normNo(value: string | undefined): string {
  const t = normText(value);
  if (/^\d+(\.0+)?$/.test(t)) return String(Number.parseInt(t, 10));
  return t;
}

/** "1 KG" -> "1kg", "500 g" -> "500g", "1 포기" -> "1포기". */
export function normUnit(value: string | undefined): string {
  return normText(value)
    .replace(/(\d)\s+(?=\D)/g, "$1")
    .replace(/(\d)(KG|Kg|G|ML|Ml|L)\b/g, (_, d: string, u: string) => d + u.toLowerCase());
}

/** "3,500", "3500원", " 3500 " -> 3500. Returns null for empty, non-numeric, zero or negative. */
export function parsePrice(value: string | undefined): number | null {
  const t = normText(value).replace(/[,원\s]/g, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Math.round(Number(t));
  return n > 0 && Number.isSafeInteger(n) && n <= 2_147_483_647 ? n : null;
}

const EARLIEST = "2010-01-01";

/**
 * Accepts 2025-11-25, 20251125, 2025.11.25, 2025/11/25 (optionally followed by a time).
 * Returns ISO YYYY-MM-DD or null if not a real calendar date in [2010-01-01, today + 7 days].
 */
export function parseDate(value: string | undefined, today = new Date()): string | null {
  const t = normText(value);
  const m = /^(\d{4})[-./]?(\d{1,2})[-./]?(\d{1,2})(?:[ T].*)?$/.exec(t);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  const iso = dt.toISOString().slice(0, 10);
  const latest = new Date(today.getTime() + 7 * 86_400_000).toISOString().slice(0, 10);
  return iso >= EARLIEST && iso <= latest ? iso : null;
}

/** "2025-11", "202511", "2025.11" -> "2025-11". */
export function parseYearMonth(value: string | undefined): string | null {
  const m = /^(\d{4})[-./]?(\d{1,2})$/.exec(normText(value));
  if (!m) return null;
  const mo = Number(m[2]);
  return mo >= 1 && mo <= 12 ? `${m[1]}-${String(mo).padStart(2, "0")}` : null;
}
