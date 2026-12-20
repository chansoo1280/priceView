import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { districtAt } from "./districtAt";

// docs/specs/005-precise-location FR-04: the district boundaries in public/geo.
const GEO = new URL("../../../../public/geo/seoul-districts.json", import.meta.url);
const { features } = JSON.parse(readFileSync(GEO, "utf8")) as { features: Parameters<typeof districtAt>[2] };

const at = (lng: number, lat: number) => districtAt(lng, lat, features)?.name;

test("every district has a boundary", () => {
  assert.equal(features.length, 25);
});

test("points near a district border land in the right district", () => {
  assert.equal(at(126.97797, 37.56654), "중구"); // 서울시청 (the old 5% file said 종로구)
  assert.equal(at(126.9769, 37.5759), "종로구"); // 광화문
  assert.equal(at(126.9245, 37.5572), "마포구"); // 홍대입구역
  assert.equal(at(126.914, 37.5318), "영등포구"); // 국회의사당
  assert.equal(at(127.0118, 37.4787), "서초구"); // 예술의전당
});

test("a point outside Seoul has no district", () => {
  assert.equal(at(129.0756, 35.1796), undefined); // 부산
});
