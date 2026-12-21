"use client";
import { cx } from "@/shared/lib/cx";
import { MARKET_TYPES, type MarketKey } from "@priceview/shared/districts";
import { useI18n } from "@/shared/i18n";

/** 전체 / 전통시장 / 대형마트 tabs (legacy Molecules/Tab). The choice is kept by `useMarketType` (../model). */
export function MarketTypeTabs({ value, onChange }: { value: MarketKey; onChange: (key: MarketKey) => void }) {
  const { lang, t } = useI18n();
  return (
    <div className="mx-auto mb-4 flex w-fit justify-center rounded-tab shadow-raised" role="tablist" aria-label={t.group.marketTypes}>
      {MARKET_TYPES.map((m) => (
        <button
          key={m.key}
          type="button"
          role="tab"
          aria-selected={m.key === value}
          className={cx(
            "h-10 min-w-18 border border-r-0 px-3.5 text-16 first:rounded-l-tab last:rounded-r-tab last:border-r",
            m.key === value ? "border-active bg-active text-on-active" : "border-line bg-white text-ink",
          )}
          onClick={() => onChange(m.key)}
        >
          {lang === "en" ? m.nameEn : m.name}
        </button>
      ))}
    </div>
  );
}
