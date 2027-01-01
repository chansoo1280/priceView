import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../../../../app/api/app-policy/android/route";
import { POST } from "../../../../app/api/revalidate/route";
test("public testing blocks management and never forces production app updates", async () => {
  assert.equal(POST().status, 404);
  const policy = GET();
  assert.equal(policy.headers.get("cache-control"), "no-store");
  assert.deepEqual(await policy.json(), { schemaVersion: 1, minimumVersionCode: 7, latestVersionCode: 7, latestVersionName: "1.0.6", mode: "off" });
});
