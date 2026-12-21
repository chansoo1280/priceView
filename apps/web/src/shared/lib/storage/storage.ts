"use client";
/**
 * Small localStorage store (web-plan 4-2): 우리 동네, 즐겨찾기, 시장 유형, 화면 언어 (spec 007 FR-02).
 * The hooks for 즐겨찾기 and 시장 유형 live in features/favorite and features/market-type-select.
 * useSyncExternalStore keeps every component in sync and renders the server value
 * (the fallback) during hydration, so static HTML never mismatches.
 */
import { useCallback, useSyncExternalStore } from "react";

export const KEYS = {
  district: "pv.district",
  favorites: "pv.favorites",
  marketType: "pv.marketType",
  lang: "pv.lang",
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
