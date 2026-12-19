/**
 * Which district a position is in, from the boundaries in /geo/seoul-districts.json
 * (docs/specs/005-precise-location FR-04). Kept apart from location.ts so it can be unit tested
 * without React or the app's path aliases.
 */
import { districtByName, type District } from "@priceview/shared/districts";

type Ring = [number, number][];
type Geometry = { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] };
export type Feature = { properties: { name: string }; geometry: Geometry };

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
