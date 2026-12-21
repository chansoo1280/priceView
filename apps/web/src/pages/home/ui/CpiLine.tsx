import type { CpiChange } from "@/entities/price";
import { getDictionary, type Lang } from "@/shared/i18n";
import { formatPct, monthLabel } from "@/shared/lib/format";

/** One line: Seoul consumer prices vs the same month last year (KOSIS, credited on the settings screen). Hidden without data. */
export function CpiLine({ cpi, lang }: { cpi: CpiChange | null; lang: Lang }) {
  if (!cpi) return null;
  return (
    <p className="text-13 text-muted">
      {getDictionary(lang).home.cpi}{" "}
      <span className="font-semibold text-ink">{formatPct(cpi.pct)}</span> ({monthLabel(cpi.month, lang)})
    </p>
  );
}
