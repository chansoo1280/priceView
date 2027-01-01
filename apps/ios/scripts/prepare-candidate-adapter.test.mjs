import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fixtureURL, verifyFixtureEnvironment, overlayClient } from "./prepare-candidate-adapter.mjs";

test("candidate adapter requires explicit fixture mode and exact local database", () => {
  for (const url of [
    "postgresql://priceview_fixture@production.example:55436/priceview_ios_fixture",
    "postgresql://priceview_fixture@127.0.0.1:5432/priceview_ios_fixture",
    "postgresql://other@127.0.0.1:55436/priceview_ios_fixture",
    "postgresql://priceview_fixture@127.0.0.1:55436/other_database",
    fixtureURL + "?host=production.example",
  ]) assert.throws(() => verifyFixtureEnvironment({PRICEVIEW_IOS_FIXTURE_DB: "1", DATABASE_URL: url}), /isolated loopback/);
  assert.throws(() => verifyFixtureEnvironment({DATABASE_URL: fixtureURL}), /isolated loopback/);
  assert.doesNotThrow(() => verifyFixtureEnvironment({PRICEVIEW_IOS_FIXTURE_DB: "1", DATABASE_URL: fixtureURL}));
});

test("candidate overlay checks the original production DB client and stays fail-closed", () => {
  const production = readFileSync(new URL("../../../packages/db/src/client.ts", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  // Unit test runs before overlay is applied.
  const overlay = overlayClient(production);
  assert.match(overlay, /FixturePool/);
  assert.match(overlay, /dialect\.sqlToQuery\(query\)/);
  assert.ok(overlay.includes(fixtureURL));
  assert.throws(() => overlayClient("unrelated source"), /Production DB client changed/);
  assert.throws(() => overlayClient(overlay), /Production DB client changed/);
});
