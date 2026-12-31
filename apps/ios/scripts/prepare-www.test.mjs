import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { origin, prepareWebAssets } from "./prepare-www.mjs";

test("iOS allows only exact deployment or loopback origins", () => {
  for (const value of ["https://price-view.vercel.app", "http://127.0.0.1:3200", "http://localhost:3200"]) assert.equal(origin(value), value);
  for (const value of ["https://price-view.vercel.app.evil.com", "https://price-view.vercel.app@evil.com", "http://10.0.2.2:3200", "http://192.168.0.1:3200", "https://price-view.vercel.app/path", "https://price-view.vercel.app?x=1", "http://localhost", "https://price-view.vercel.app:444"]) assert.throws(() => origin(value), value);
});
test("iOS offline page is standalone with native path restoration and verbatim notices", () => {
  const dir = mkdtempSync(join(tmpdir(), "priceview-ios-"));
  try {
    prepareWebAssets(dir, "http://127.0.0.1:3200");
    const page = readFileSync(join(dir, "offline.html"), "utf8");
    assert.match(page, /var HOME = "http:\/\/127\.0\.0\.1:3200"/);
    assert.match(page, /plugin\.getOfflineState\(\)/);
    assert.match(page, /saved\.autoReconnect/);
    assert.match(page, /plugin\.probeConnection\(\)/);
    assert.match(page, /data-ios-notices/);
    assert.doesNotMatch(page, /<!-- ANDROID_LICENSE_NOTICES -->|<script src=/);
    assert.match(readFileSync(join(dir, "licenses/ios.txt"), "utf8"), /ion-ios-geolocation 3\.0\.0/);
    assert.equal(page, readFileSync(join(dir, "index.html"), "utf8"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
