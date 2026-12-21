"use client";
import { getDictionary, useLang } from "@/shared/i18n";
import { formatChange, formatPct } from "@/shared/lib/format";
import { trend } from "../lib/format";
import type { Stat } from "../model/types";

const TONE = { up: "text-up", down: "text-down", flat: "text-muted" } as const;

/** Change vs the previous 4 weeks: arrow + won + %, red up / blue down. */
export function Change({ stat, compact }: { stat: Stat; compact?: boolean }) {
  const lang = useLang();
  if (stat.change === null || stat.pct === null)
    return <span className="text-14 text-muted">{getDictionary(lang).common.noCompare}</span>;
  const t = trend(stat.pct);
  return (
    <span className={`font-semibold whitespace-nowrap ${TONE[t]}`}>
      {t === "up" ? "▲" : t === "down" ? "▼" : "−"}
      {compact ? (
        <> {formatPct(stat.pct)}</>
      ) : (
        <>
          {" "}
          {formatChange(stat.change, lang)} <span className="font-medium">({formatPct(stat.pct)})</span>
        </>
      )}
    </span>
  );
}
