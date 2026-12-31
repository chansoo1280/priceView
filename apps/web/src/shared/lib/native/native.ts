"use client";
/**
 * Access to the Capacitor plugins when this page runs inside the Android app
 * (docs/android-e2e-plan.md 1-4). Uses `window.Capacitor` directly so the web bundle
 * doesn't ship Capacitor; in a normal browser every helper returns undefined.
 */

type Listener = { remove(): Promise<void> };

export type NativeApp = {
  addListener(event: "backButton", cb: (e: { canGoBack: boolean }) => void): Promise<Listener>;
  exitApp(): Promise<void>;
};

type CapacitorGlobal = { isNativePlatform?(): boolean; getPlatform?(): string; Plugins?: Record<string, unknown> };

/** Before iOS support every native shell was Android (including existing older app builds). */
export function nativePlatform(): "android" | "ios" | undefined {
  const cap = capacitor();
  if (!cap) return undefined;
  const platform = cap.getPlatform?.();
  return platform === "ios" ? "ios" : platform === "android" || platform === undefined ? "android" : undefined;
}

function capacitor(): CapacitorGlobal | undefined {
  if (typeof window === "undefined") return undefined;
  const cap = (window as { Capacitor?: CapacitorGlobal }).Capacitor;
  return cap?.isNativePlatform?.() ? cap : undefined;
}

export function isNativeApp(): boolean {
  return !!capacitor();
}

/** A plugin registered by the app, e.g. `nativePlugin<NativeApp>("App")`. */
export function nativePlugin<T>(name: string): T | undefined {
  return capacitor()?.Plugins?.[name] as T | undefined;
}

/** Last path shown in the app; the bundled offline page returns here after a retry. */
export const LAST_PATH_KEY = "pv.lastPath";

/** Set by the offline page before a retry, so it can say "아직 연결되지 않았어요" if it fails. */
export const RETRY_KEY = "pv.retrying";