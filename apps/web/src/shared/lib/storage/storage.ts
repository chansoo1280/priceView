"use client";
/**
 * Small localStorage store (web-plan 4-2): 우리 동네, 즐겨찾기, 시장 유형, 화면 언어 (spec 007 FR-02).
 * The hooks for 즐겨찾기 and 시장 유형 live in features/favorite and features/market-type-select.
 * useSyncExternalStore keeps every component in sync and renders the server value
 * (the fallback) during hydration, so static HTML never mismatches.
 */
import { useCallback, useSyncExternalStore } from "react";
import { nativePlatform, nativePlugin } from "../native";

export const KEYS = {
  district: "pv.district",
  favorites: "pv.favorites",
  marketType: "pv.marketType",
  lang: "pv.lang",
} as const;

type IOSState = {
  getPreferences(): Promise<{ values: Record<string, string> }>;
  setPreference(options: { key: string; value?: string; remove?: boolean }): Promise<void>;
};
const preferenceKeys = new Set<string>(Object.values(KEYS));
const listeners = new Set<() => void>();
let restoration: Promise<void> | undefined;
const edited = new Set<string>();
function iosState() {
  return nativePlatform() === "ios" ? nativePlugin<IOSState>("PriceViewState") : undefined;
}

/** Keep the site data as a synchronous view; restore only keys missing from WKWebView.
 * Do not replace a value edited while the native asynchronous snapshot was loading.
 */
export function restoreNativeStorage(): Promise<void> {
  const plugin = iosState();
  if (!plugin) return Promise.resolve();
  restoration ??= (async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const { values } = await Promise.race([
        plugin.getPreferences(),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("storage unavailable")), 1500); }),
      ]);
      for (const key of preferenceKeys) {
        if (edited.has(key)) continue;
        const local = readStored(key);
        if (local === null && typeof values[key] === "string") {
          window.localStorage.setItem(key, values[key]);
        } else if (local !== null && values[key] !== local) {
          void plugin.setPreference({ key, value: local }).catch(() => {});
        }
      }
      listeners.forEach(l => l());
    } catch {
      // A bridge/storage failure must not stop the rest of the app.
    } finally {
      clearTimeout(timer);
    }
  })();
  return restoration;
}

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
  const plugin = iosState();
  if (plugin && preferenceKeys.has(key)) {
    edited.add(key);
    void plugin.setPreference(value === null ? { key, remove: true } : { key, value }).catch(() => {});
  }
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
