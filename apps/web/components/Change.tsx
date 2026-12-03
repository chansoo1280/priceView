import type { Stat } from "@/lib/queries";
import { formatChange, formatPct, trend } from "@/lib/format";
import s from "./Change.module.scss";

/** Change vs the previous 4 weeks: arrow + won + %, red up / blue down. */
export function Change({ stat, compact }: { stat: Stat; compact?: boolean }) {
  if (stat.change === null || stat.pct === null) return <span className={s.none}>비교 없음</span>;
  const t = trend(stat.pct);
  return (
    <span className={`${s.change} ${s[t]}`}>
      {t === "up" ? "▲" : t === "down" ? "▼" : "−"}
      {compact ? (
        <> {formatPct(stat.pct)}</>
      ) : (
        <>
          {" "}
          {formatChange(stat.change)} <span className={s.pct}>({formatPct(stat.pct)})</span>
        </>
      )}
    </span>
  );
}
