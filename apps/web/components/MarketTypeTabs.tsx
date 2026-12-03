"use client";
import { MARKET_TYPES, type MarketKey } from "@/lib/districts";
import s from "./MarketTypeTabs.module.scss";

/** 전체 / 전통시장 / 대형마트 tabs (legacy Molecules/Tab). The choice is kept by `useMarketType` in lib/storage. */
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
