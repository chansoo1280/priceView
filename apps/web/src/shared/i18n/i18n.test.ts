import assert from "node:assert/strict";
import { test } from "node:test";
import { CATEGORIES, DISTRICTS, MARKET_TYPES } from "@priceview/shared/districts";
import { langForDevice, localePath, splitLangPath } from "./config";
import { en } from "./dictionaries/en";
import { ja } from "./dictionaries/ja";
import { ko } from "./dictionaries/ko";

/** Every leaf of a dictionary as "a.b.c" -> value (functions called with sample arguments). */
function leaves(node: unknown, prefix = ""): [string, unknown][] {
  if (typeof node === "function") return [[prefix, (node as (...a: unknown[]) => unknown)(3, "X", "Y")]];
  if (node && typeof node === "object")
    return Object.entries(node).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
  return [[prefix, node]];
}

test("English has every Korean key and no empty text (spec 007 FR-05)", () => {
  const koKeys = leaves(ko).map(([k]) => k);
  const enLeaves = new Map(leaves(en));
  assert.deepEqual([...enLeaves.keys()], koKeys);
  for (const [key, value] of enLeaves) {
    assert.equal(typeof value, "string", key);
    assert.notEqual((value as string).trim(), "", key);
    // The language row is bilingual on purpose (FR-03).
    if (key !== "language.label") assert.doesNotMatch(value as string, /[가-힣]/, `${key} has Korean`);
  }
});

test("Japanese has every Korean key and no Korean text (spec 008)", () => {
  const koKeys = leaves(ko).map(([k]) => k);
  const jaLeaves = new Map(leaves(ja));
  assert.deepEqual([...jaLeaves.keys()], koKeys);
  for (const [key, value] of jaLeaves) {
    assert.equal(typeof value, "string", key);
    assert.notEqual((value as string).trim(), "", key);
    if (key !== "language.label") assert.doesNotMatch(value as string, /[가-힣]/, `${key} has Korean`);
  }
});

test("Japanese names for districts, categories and market types (spec 008)", () => {
  for (const list of [DISTRICTS, CATEGORIES, MARKET_TYPES])
    for (const entry of list) assert.doesNotMatch(entry.nameJa, /[가-힣A-Za-z]/, entry.name);
  for (const d of DISTRICTS.filter((d) => d.slug !== "seoul")) assert.match(d.nameJa, /区$/, d.name);
});

test("English names for districts, categories and market types (FR-06)", () => {
  for (const list of [DISTRICTS, CATEGORIES, MARKET_TYPES])
    for (const entry of list) assert.match(entry.nameEn, /^[A-Za-z][A-Za-z &,-]*$/, entry.name);
  for (const d of DISTRICTS.filter((d) => d.slug !== "seoul")) assert.match(d.nameEn, /-gu$/, d.name);
});

test("paths: Korean keeps today's URLs, English adds /en (FR-01)", () => {
  assert.equal(localePath("ko", "/mapo"), "/mapo");
  assert.equal(localePath("en", "/mapo/apple"), "/en/mapo/apple");
  assert.equal(localePath("en", "/"), "/en");
  assert.deepEqual(splitLangPath("/en"), { lang: "en", path: "/" });
  assert.deepEqual(splitLangPath("/en/items/12/districts"), { lang: "en", path: "/items/12/districts" });
  assert.deepEqual(splitLangPath("/mapo"), { lang: "ko", path: "/mapo" });
  assert.deepEqual(splitLangPath("/english"), { lang: "ko", path: "/english" });
  assert.equal(localePath("ja", "/mapo"), "/ja/mapo");
  assert.deepEqual(splitLangPath("/ja/mapo/apple"), { lang: "ja", path: "/mapo/apple" });
});

test("first run: device language decides (FR-02-3)", () => {
  assert.equal(langForDevice("ko-KR"), "ko");
  assert.equal(langForDevice("ko"), "ko");
  assert.equal(langForDevice("en-US"), "en");
  assert.equal(langForDevice("zh-CN"), "en");
  assert.equal(langForDevice("ja-JP"), "ja");
  assert.equal(langForDevice("ja"), "ja");
  assert.equal(langForDevice(undefined), "ko");
});
