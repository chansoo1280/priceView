"use client";
import { cx } from "@/shared/lib/cx";
import { MARKET_TYPES, type MarketKey } from "@priceview/shared/districts";
import { localName, useI18n } from "@/shared/i18n";

/** 전체 / 전통시장 / 대형마트 tabs (legacy Molecules/Tab). The choice is kept by `useMarketType` (../model). */
export function MarketTypeTabs({ value, onChange }: { value: MarketKey; onChange: (key: MarketKey) => void }) {
  const { lang, t } = useI18n();
  return (
    <div className="mx-auto mb-4 flex w-fit max-w-full justify-center rounded-tab shadow-raised" role="tablist" aria-label={t.group.marketTypes}>
      {MARKET_TYPES.map((m) => (
        <button
          key={m.key}
          type="button"
          role="tab"
          aria-selected={m.key === value}
          className={cx(
            "h-10 min-w-18 border border-r-0 px-3.5 text-16 leading-tight first:rounded-l-tab last:rounded-r-tab last:border-r max-[359px]:min-w-14 max-[359px]:px-2 max-[359px]:text-14",
            m.key === value ? "border-active bg-active text-on-active" : "border-line bg-white text-ink",
          )}
          onClick={() => onChange(m.key)}
        >
          {localName(m, lang)}
        </button>
      ))}
    </div>
  );
}
