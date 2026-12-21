"use client";
import { formatUsual, isFlat, type Stat } from "@/entities/price";
import { useI18n } from "@/shared/i18n";
import { formatWholePct } from "@/shared/lib/format";

/**
 * Where the 4-week price sits: vs the usual price (last 12 months) and vs a year ago
 * (feature-proposals 3-1, 3-2). Renders nothing when neither is known.
 */
export function UsualLine({ stat }: { stat: Stat }) {
  const { lang, t } = useI18n();
  const { usualPct, yoyPct } = stat;
  if (usualPct === null && yoyPct === null) return null;
  const tone =
    usualPct === null || isFlat(usualPct) ? "text-muted" : usualPct < 0 ? "bg-black/4 text-down" : "bg-black/4 text-up";
  return (
    <span className="flex flex-col items-end gap-0.5 text-13 whitespace-nowrap">
      {usualPct !== null && (
        <span className={`rounded-full px-2 py-0.5 font-semibold ${tone}`}>{formatUsual(usualPct, lang)}</span>
      )}
      {yoyPct !== null && <span className="text-muted">{t.price.yoy(formatWholePct(yoyPct))}</span>}
    </span>
  );
}
