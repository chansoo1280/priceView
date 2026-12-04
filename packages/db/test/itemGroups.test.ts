import assert from "node:assert/strict";
import { test } from "node:test";
import { CATEGORIES } from "@priceview/shared/districts";
import { ITEM_GROUPS } from "../src/seed/itemGroups.ts";

test("item group slugs are unique URL segments", () => {
  const slugs = ITEM_GROUPS.map((g) => g.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const s of slugs) assert.match(s, /^[a-z][a-z-]*$/);
});

test("every home tab has groups and every group sits under a home tab", () => {
  const keys = new Set<string>(CATEGORIES.map((c) => c.key));
  for (const g of ITEM_GROUPS) assert.ok(keys.has(g.category), g.slug);
  for (const k of keys) assert.ok(ITEM_GROUPS.some((g) => g.category === k), k);
});

test("each group has an icon and at least one name pattern", () => {
  for (const g of ITEM_GROUPS) {
    assert.match(g.icon, /^\/icons\/(groups|items)\/[a-z-]+\.svg$/, g.slug);
    assert.ok(g.patterns.length > 0, g.slug);
  }
});
