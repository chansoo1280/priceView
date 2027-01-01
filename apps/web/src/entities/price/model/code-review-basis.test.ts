import assert from "node:assert/strict";
import { test } from "node:test";
import { pickBasis } from "./compute";

test("review 07: complete week uses the median of four previous counts, not upper middle value", () => {
  // docs/web-plan.md:123-124. Sorted prior counts [100,100,200,200],
  // median=150, 80% threshold=120; latest week n=130 is complete.
  const basis = pickBasis([
    { week: "2026-12-14", n: 130 }, { week: "2026-12-07", n: 100 },
    { week: "2026-11-30", n: 100 }, { week: "2026-11-23", n: 200 },
    { week: "2026-11-16", n: 200 }, { week: "2026-11-09", n: 100 },
  ]);
  assert.deepEqual(basis, { week: "2026-12-14", from: "2026-11-23", to: "2026-12-20" });
});
