import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";

test("fixture causes real socket loss and restores its listener without an HTTP error response", {timeout: 7000}, async () => {
  // Use a dedicated ephemeral port; never touch the user's local development server.
  // CI XCUITest uses the default fixed port and longer outage.
  const child = spawn(process.execPath, [fileURLToPath(new URL("./fixture-server.mjs", import.meta.url))], {
    env: {...process.env, PRICEVIEW_FIXTURE_PORT: "0", PRICEVIEW_FIXTURE_OUTAGE_MS: "1200"},
    stdio: ["ignore", "pipe", "pipe"]
  });
  try {
    const [data] = await once(child.stdout, "data");
    const port = String(data).match(/loopback:(\d+)/)?.[1];
    assert.ok(port);
    const base = `http://127.0.0.1:${port}`;
    assert.equal((await fetch(base)).status, 200);
    assert.equal((await fetch(base + "/error")).status, 503);
    assert.match(await (await fetch(base + "/items/42/districts?gu=jongno")).text(), /종로구 조회 비교/);
    assert.match(await (await fetch(base + "/items/42/districts")).text(), /조회 구 정보 분실/);
    await assert.rejects(fetch(base + "/transport"));
    await assert.rejects(fetch(base + "/mapo"));
    // Port 0 would select a new random port on recovery; fixture must reopen same actual port.
    await sleep(1600);
    assert.equal((await fetch(base + "/mapo", {method: "HEAD"})).status, 200);
  } finally { child.kill(); }
});
