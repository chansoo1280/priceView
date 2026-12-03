"use client";
/**
 * Small localStorage store (web-plan 4-2): 우리 동네, 즐겨찾기, 시장 유형.
 * useSyncExternalStore keeps every component in sync and renders the server value
 * (the fallback) during hydration, so static HTML never mismatches.
 */
import { useCallback, useSyncExternalStore } from "react";
import { MARKET_TYPES, type MarketKey } from "./districts";

export const KEYS = {
  district: "pv.district",
  favorites: "pv.favorites",
  marketType: "pv.marketType",
} as const;

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith("pv.")) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Private mode or storage full: the choice just isn't remembered.
  }
  listeners.forEach((l) => l());
}

/** Raw string value. `fallback` is used on the server and when nothing is stored. */
export function useStored(key: string, fallback: string): [string, (value: string) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => readStored(key) ?? fallback,
    () => fallback,
  );
  const set = useCallback((next: string) => writeStored(key, next), [key]);
  return [value, set];
}

export function useFavorites(): [string[], (slug: string) => void] {
  const [raw, setRaw] = useStored(KEYS.favorites, "");
  const list = raw ? raw.split(",") : [];
  const toggle = useCallback(
    (slug: string) => {
      const current = (readStored(KEYS.favorites) ?? "").split(",").filter(Boolean);
      const next = current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug];
      setRaw(next.join(","));
    },
    [setRaw],
  );
  return [list, toggle];
}

/** 전체 / 전통시장 / 대형마트, remembered across screens. */
export function useMarketType(): [MarketKey, (key: MarketKey) => void] {
  const [raw, set] = useStored(KEYS.marketType, "all");
  const key = (MARKET_TYPES.some((m) => m.key === raw) ? raw : "all") as MarketKey;
  return [key, set];
}
