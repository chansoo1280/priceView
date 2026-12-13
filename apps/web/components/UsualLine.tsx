import { formatUsual, formatWholePct } from "@/shared/lib/format";
import { isFlat } from "@/shared/lib/rules";
import type { Stat } from "@/entities/price";

/**
 * Where the 4-week price sits: vs the usual price (last 12 months) and vs a year ago
 * (feature-proposals 3-1, 3-2). Renders nothing when neither is known.
 */
export function UsualLine({ stat }: { stat: Stat }) {
  const { usualPct, yoyPct } = stat;
  if (usualPct === null && yoyPct === null) return null;
  const tone =
    usualPct === null || isFlat(usualPct) ? "text-muted" : usualPct < 0 ? "bg-black/4 text-down" : "bg-black/4 text-up";
  return (
    <span className="flex flex-col items-end gap-0.5 text-13 whitespace-nowrap">
      {usualPct !== null && (
        <span className={`rounded-full px-2 py-0.5 font-semibold ${tone}`}>{formatUsual(usualPct)}</span>
      )}
      {yoyPct !== null && <span className="text-muted">작년보다 {formatWholePct(yoyPct)}</span>}
    </span>
  );
}
