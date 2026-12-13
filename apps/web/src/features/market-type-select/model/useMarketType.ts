"use client";
import { MARKET_TYPES, type MarketKey } from "@priceview/shared/districts";
import { KEYS, useStored } from "@/shared/lib/storage";

/** 전체 / 전통시장 / 대형마트, remembered across screens. */
export function useMarketType(): [MarketKey, (key: MarketKey) => void] {
  const [raw, set] = useStored(KEYS.marketType, "all");
  const key = (MARKET_TYPES.some((m) => m.key === raw) ? raw : "all") as MarketKey;
  return [key, set];
}