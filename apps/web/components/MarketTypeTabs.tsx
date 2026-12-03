"use client";
import { MARKET_TYPES, type MarketKey } from "@/lib/districts";
import { KEYS, useStored } from "@/lib/storage";
import s from "./MarketTypeTabs.module.scss";

/** 전체 / 전통시장 / 대형마트, remembered across screens (legacy Molecules/Tab). */
export function useMarketType(): [MarketKey, (key: MarketKey) => void] {
  const [raw, set] = useStored(KEYS.marketType, "all");
  const key = (MARKET_TYPES.some((m) => m.key === raw) ? raw : "all") as MarketKey;
  return [key, set];
}

export function MarketTypeTabs({ value, onChange }: { value: MarketKey; onChange: (key: MarketKey) => void }) {
  return (
    <div className={s.tabs} role="tablist" aria-label="시장 유형">
      {MARKET_TYPES.map((m) => (
        <button
          key={m.key}
          type="button"
          role="tab"
          aria-selected={m.key === value}
          className={`${s.tab} ${m.key === value ? s.active : ""}`}
          onClick={() => onChange(m.key)}
        >
          {m.name}
        </button>
      ))}
    </div>
  );
}
