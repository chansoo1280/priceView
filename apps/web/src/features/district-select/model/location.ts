"use client";
/**
 * 내 위치 → 자치구 (docs/web-plan.md 5). The position never leaves the device: it is
 * compared with simplified district boundaries in /geo/seoul-districts.json, loaded only
 * when the location button is pressed.
 */
import { useRef, useState } from "react";
import type { District } from "@priceview/shared/districts";
import { DEFAULT_LANG, getDictionary, useLang, type Lang } from "@/shared/i18n";
import { nativePlatform, nativePlugin } from "@/shared/lib/native";
import { districtAt, type Feature } from "./districtAt";

export type LocateResult =
  | { ok: true; district: District }
  | { ok: false; reason: "denied" | "unavailable" | "outside" | "error" };

type FailReason = Exclude<LocateResult, { ok: true }>["reason"];

export function locateMessage(reason: FailReason, lang: Lang = DEFAULT_LANG): string {
  return getDictionary(lang).district.errors[reason];
}

type Coords = { coords: { latitude: number; longitude: number } };
type LocateOptions = { enableHighAccuracy: boolean; timeout: number; maximumAge: number };

/**
 * docs/specs/005-precise-location FR-02: ask for a precise, fresh position first; if that times out
 * or finds nothing (GPS indoors, or an app build without the precise permission), try once more
 * with network location. A denied permission is not retried.
 */
const PRECISE: LocateOptions = { enableHighAccuracy: true, timeout: 8_000, maximumAge: 60_000 };
const FALLBACK: LocateOptions = { enableHighAccuracy: false, timeout: 8_000, maximumAge: 60_000 };

/** Capacitor's Geolocation plugin, present when this page runs inside the Android app. */
type NativeGeolocation = {
  requestPermissions(opts: {
    permissions: ("location" | "coarseLocation")[];
  }): Promise<{ location?: string; coarseLocation: string }>;
  getCurrentPosition(opts: LocateOptions): Promise<Coords>;
};

function nativeGeolocation(): NativeGeolocation | undefined {
  return nativePlugin<NativeGeolocation>("Geolocation");
}

/** Same rejections as the browser API: `{ code: 1 }` for a denied permission. */
async function getNativePosition(geo: NativeGeolocation): Promise<Coords> {
  let perm: { location?: string; coarseLocation: string };
  try {
    // Precise and approximate together (spec 005 FR-01): Android 12+ shows both choices, and
    // either one grants coarseLocation. App builds up to 1.0.2 declare only COARSE; Android
    // refuses the undeclared FINE without a dialog and still asks for approximate location.
    perm = await geo.requestPermissions({ permissions: nativePlatform() === "ios" ? ["location"] : ["location", "coarseLocation"] });
  } catch (error) {
    // Capacitor iOS rejects permission denial explicitly instead of returning Android's coarse alias.
    const code = (error as { code?: string }).code;
    throw { code: code === "OS-PLUG-GLOC-0003" || code === "OS-PLUG-GLOC-0008" ? 1 : 2 };
  }
  if ((nativePlatform() === "ios" ? perm.location : perm.coarseLocation) !== "granted") throw { code: 1 };
  try {
    return await geo.getCurrentPosition(PRECISE);
  } catch {
    try {
      return await geo.getCurrentPosition(FALLBACK);
    } catch {
      throw { code: 2 };
    }
  }
}

function getBrowserPosition(opts: LocateOptions): Promise<Coords> {
  return new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, opts));
}

async function getPosition(): Promise<Coords> {
  const geo = nativeGeolocation();
  if (geo) return getNativePosition(geo);
  if (!("geolocation" in navigator)) throw new Error("unavailable");
  try {
    return await getBrowserPosition(PRECISE);
  } catch (e) {
    if ((e as { code?: number }).code === 1) throw e;
    return getBrowserPosition(FALLBACK);
  }
}

export async function locateDistrict(): Promise<LocateResult> {
  let position: Coords;
  try {
    position = await getPosition();
  } catch (e) {
    const code = (e as { code?: number }).code;
    return { ok: false, reason: code === 1 ? "denied" : "unavailable" };
  }
  try {
    const res = await fetch("/geo/seoul-districts.json");
    if (!res.ok) return { ok: false, reason: "error" };
    const { features } = (await res.json()) as { features: Feature[] };
    const district = districtAt(position.coords.longitude, position.coords.latitude, features);
    return district ? { ok: true, district } : { ok: false, reason: "outside" };
  } catch {
    return { ok: false, reason: "error" };
  }
}

/**
 * 내 위치 button state shared by the start screen and the district picker: `locate()` finds the
 * district and calls `onFound` with its slug, or shows why it couldn't.
 */
export function useLocateDistrict(onFound: (slug: string) => void) {
  const lang = useLang();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const busyStart = useRef<number | null>(null);
  const MIN_BUSY_MS = 300; // 캐시된 위치로 즉시 끝난 경우 스피너 번쩍임 방지

  const locate = async () => {
    if (busy) return;
    setBusy(true);
    busyStart.current = Date.now();
    setMessage(null);
    const result = await locateDistrict();
    const elapsed = Date.now() - (busyStart.current ?? 0);
    const remaining = Math.max(0, MIN_BUSY_MS - elapsed);
    if (remaining > 0) {
      await new Promise((resolve) => setTimeout(resolve, remaining));
    }
    setBusy(false);
    busyStart.current = null;
    if (result.ok) onFound(result.district.slug);
    else setMessage(locateMessage(result.reason, lang));
  };
  return { busy, message, locate, clearMessage: () => setMessage(null) };
}