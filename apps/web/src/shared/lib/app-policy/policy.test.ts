import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, validPolicy, WEEK, type Policy } from "./index";

const p: Policy = { schemaVersion: 1, minimumVersionCode: 3, latestVersionCode: 5, latestVersionName: "1.1", mode: "enforce" };

test("minimum is inclusive and a newer build is never downgraded", () => {
  assert.deepEqual([2, 3, 4, 5, 6].map(code => decide(p, code, 0, WEEK, false)),
    ["required", "optional", "optional", "none", "none"]);
  assert.equal(decide({ ...p, mode: "off" }, 2, 0, WEEK, true), "none");
  assert.equal(decide({ ...p, mode: "recommend" }, 2, 0, WEEK, true), "optional");
});

test("manual and required checks bypass a seven-day snooze", () => {
  assert.equal(decide(p, 4, 1, WEEK, false), "none");
  assert.equal(decide(p, 4, 1, WEEK + 1, false), "optional");
  assert.equal(decide(p, 4, 1, WEEK, true), "optional");
  assert.equal(decide(p, 2, 1, WEEK, false), "required");
});

test("unknown policies and missing builds cannot block access", () => {
  for (const invalid of [null, {}, { ...p, schemaVersion: 2 }, { ...p, mode: "force" },
    { ...p, minimumVersionCode: 6 }, { ...p, latestVersionCode: "5" }, { ...p, latestVersionName: " " }]) {
    assert.equal(validPolicy(invalid), false);
  }
  assert.equal(decide(p, NaN, 0, WEEK, false), "none");
});
