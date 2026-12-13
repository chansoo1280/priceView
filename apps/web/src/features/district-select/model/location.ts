"use client";
/**
 * 내 위치 → 자치구 (docs/web-plan.md 5). The position never leaves the device: it is
 * compared with simplified district boundaries in /geo/seoul-districts.json, loaded only
 * when the location button is pressed.
 */
import { useRef, useState } from "react";
import { districtByName, type District } from "@priceview/shared/districts";
import { nativePlugin } from "@/shared/lib/native";

type Ring = [number, number][];
type Geometry = { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] };
type Feature = { properties: { name: string }; geometry: Geometry };

export type LocateResult =
  | { ok: true; district: District }
  | { ok: false; reason: "denied" | "unavailable" | "outside" | "error" };

const MESSAGES: Record<Exclude<LocateResult, { ok: true }>["reason"], string> = {
  denied: "위치 권한이 없어요. 동네를 직접 골라 주세요.",
  unavailable: "위치를 찾지 못했어요. 동네를 직접 골라 주세요.",
  outside: "서울 안에서만 자동으로 고를 수 있어요.",
  error: "위치로 동네를 찾지 못했어요. 직접 골라 주세요.",
};

export function locateMessage(reason: keyof typeof MESSAGES): string {
  return MESSAGES[reason];
}

type Coords = { coords: { latitude: number; longitude: number } };

/** Capacitor's Geolocation plugin, present when this page runs inside the Android app. */
type NativeGeolocation = {
  requestPermissions(opts: { permissions: ("location" | "coarseLocation")[] }): Promise<{ coarseLocation: string }>;
  getCurrentPosition(opts: { enableHighAccuracy: boolean; timeout: number; maximumAge: number }): Promise<Coords>;
};

function nativeGeolocation(): NativeGeolocation | undefined {
  return nativePlugin<NativeGeolocation>("Geolocation");
}

/** Same rejections as the browser API: `{ code: 1 }` for a denied permission. */
async function getNativePosition(geo: NativeGeolocation): Promise<Coords> {
  let perm: { coarseLocation: string };
  try {
    // Approximate location is enough to find the district; the app declares only
    // ACCESS_COARSE_LOCATION (android-e2e-plan 1-1). Older app builds that also declare
    // FINE still get the same "approximate" request.
    perm = await geo.requestPermissions({ permissions: ["coarseLocation"] });
  } catch {
    // Location services turned off on the device.
    throw { code: 2 };
  }
  if (perm.coarseLocation !== "granted") throw { code: 1 };
  try {
    return await geo.getCurrentPosition({ enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 });
  } catch {
    throw { code: 2 };
  }
}

function getPosition(): Promise<Coords> {
  const geo = nativeGeolocation();
  if (geo) return getNativePosition(geo);
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 10_000,
      maximumAge: 10 * 60_000,
    });
  });
}

/** Ray casting. Rings are [lng, lat]. */
function inRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inPolygon(lng: number, lat: number, rings: Ring[]): boolean {
  const [outer, ...holes] = rings;
  return !!outer && inRing(lng, lat, outer) && !holes.some((h) => inRing(lng, lat, h));
}

export function districtAt(lng: number, lat: number, features: Feature[]): District | undefined {
  for (const f of features) {
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    if (polys.some((p) => inPolygon(lng, lat, p))) return districtByName(f.properties.name);
  }
  return undefined;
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
    else setMessage(locateMessage(result.reason));
  };
  return { busy, message, locate, clearMessage: () => setMessage(null) };
}