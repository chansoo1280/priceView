import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import vm from "node:vm";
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

// Execute the generated standalone script with deterministic time and a delayed
// bridge response. This is a unit regression, not an iOS Simulator pass.
async function offlineScriptHarness(nativeState) {
  const dir = mkdtempSync(join(tmpdir(), "priceview-ios-"));
  try {
    prepareWebAssets(dir, "http://127.0.0.1:3200");
    const page = readFileSync(join(dir, "offline.html"), "utf8");
    const script = page.match(/<script>([\s\S]+?)<\/script>/)[1];
    const timers = [];
    const elements = new Map();
    const urls = [];
    const window = { addEventListener() {} };
    const document = {
      documentElement: {},
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, { addEventListener(name, fn) { this[name] = fn; } });
        return elements.get(id);
      },
    };
    let calls = 0, probes = 0;
    window.Capacitor = { Plugins: { PriceViewState: {
      getOfflineState() {
        calls++;
        return calls === 1 ? new Promise(() => {}) : Promise.resolve(nativeState);
      },
      probeConnection() { probes++; return Promise.resolve({ reachable: true }); },
    } } };
    const context = vm.createContext({ window, document, navigator: { language: "ko", onLine: true },
      location: { replace(url) { urls.push(url); } },
      setTimeout(fn, ms) { timers.push({ fn, ms }); }, clearTimeout() {},
    });
    const initialized = vm.runInContext(script, context);
    assert.equal(timers[0].ms, 1500);
    timers.shift().fn(); // original one-shot timeout, bridge state not yet available
    await initialized;
    assert.equal(elements.get("retry").disabled, false);
    assert.equal(urls.length, 0);
    const probe = timers.find(timer => timer.ms === 4000);
    assert.ok(probe);
    await probe.fn(); // re-acquire real state and then invoke probe
    await new Promise(resolve => setImmediate(resolve));
    return { calls, probes, urls };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("late bridge readiness restores exact native path and resumes probing", async () => {
  const result = await offlineScriptHarness({ path: "/items/42/districts?gu=jongno", autoReconnect: true });
  assert.equal(result.calls, 2);
  assert.equal(result.probes, 1);
  assert.deepEqual(result.urls, ["http://127.0.0.1:3200/items/42/districts?gu=jongno"]);
});

test("late non-transport state never triggers a native connection probe", async () => {
  const result = await offlineScriptHarness({ path: "/mapo", autoReconnect: false });
  assert.equal(result.calls, 2);
  assert.equal(result.probes, 0);
  assert.deepEqual(result.urls, []);
});
