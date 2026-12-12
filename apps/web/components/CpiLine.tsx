import { formatPct, monthLabel } from "@/shared/lib/format";
import type { CpiChange } from "@/entities/price";

/** One line: Seoul consumer prices vs the same month last year (KOSIS, credited on the settings screen). Hidden without data. */
export function CpiLine({ cpi }: { cpi: CpiChange | null }) {
  if (!cpi) return null;
  return (
    <p className="text-13 text-muted">
      서울 소비자물가 전년 동월 대비{" "}
      <span className="font-semibold text-ink">{formatPct(cpi.pct)}</span> ({monthLabel(cpi.month)})
    </p>
  );
}
