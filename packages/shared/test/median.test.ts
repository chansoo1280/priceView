import assert from "node:assert/strict";
import { test } from "node:test";
import { median } from "../src/median.ts";

test("median handles even, odd, empty and non-mutating input", () => {
  const even = [200, 100, 100, 200];
  assert.equal(median(even), 150);
  assert.deepEqual(even, [200, 100, 100, 200]);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([9]), 9);
  assert.equal(median([]), null);
});
