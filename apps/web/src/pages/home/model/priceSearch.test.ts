import assert from "node:assert/strict";
import { test } from "node:test";
import { searchItems, type SearchItem } from "./priceSearch";

const apple: SearchItem = { id: 7, name: "Apple (Fuji), each", altName: "사과(부사) 1개 사과", groupSlug: "apple", groupName: "Apple" };
const egg: SearchItem = { id: 91, name: "Eggs, 10 ea", altName: "계란 10개 계란", groupSlug: "egg", groupName: "Eggs" };

test("English screens find English and Korean names, any case (spec 007 FR-09)", () => {
  for (const q of ["apple", "Apple", "APPLE", "사과", "fuji"]) assert.deepEqual(searchItems([apple, egg], q), [apple], q);
  assert.deepEqual(searchItems([apple, egg], "계란"), [egg]);
  assert.deepEqual(searchItems([apple, egg], "  "), []);
});

test("Korean screens: spaces ignored", () => {
  const cabbage: SearchItem = { id: 12, name: "배추(가을) 1포기", altName: "", groupSlug: "napa-cabbage", groupName: "배추" };
  assert.deepEqual(searchItems([cabbage], "배추 (가을) 1 포기"), [cabbage]);
});
