import { formatUsual, formatWholePct } from "@/lib/format";
import type { Stat } from "@/lib/queries";
import { isFlat } from "@/lib/rules";
import s from "./UsualLine.module.scss";

/**
 * Where the 4-week price sits: vs the usual price (last 12 months) and vs a year ago
 * (feature-proposals 3-1, 3-2). Renders nothing when neither is known.
 */
export function UsualLine({ stat }: { stat: Stat }) {
  const { usualPct, yoyPct } = stat;
  if (usualPct === null && yoyPct === null) return null;
  const tone = usualPct === null || isFlat(usualPct) ? s.flat : usualPct < 0 ? s.cheap : s.pricey;
  return (
    <span className={s.line}>
      {usualPct !== null && <span className={`${s.usual} ${tone}`}>{formatUsual(usualPct)}</span>}
      {yoyPct !== null && <span className={s.yoy}>작년보다 {formatWholePct(yoyPct)}</span>}
    </span>
  );
}
