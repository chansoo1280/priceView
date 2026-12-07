// Tiny sequential test runner for the Node checks: prints one line per test, saves a
// screenshot on failure (e2e/output/) and sets the exit code.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dismissErrorDialogs, errorDialogs, PKG, screencap, shell } from "./adb.mjs";

export const OUTPUT = join(import.meta.dirname, "..", "output");
const tests = [];

export const test = (name, fn) => tests.push({ name, fn });

/**
 * Runs the tests in order. On CI a failed test runs once more (each test starts the app
 * afresh): the CI emulator stalls now and then for longer than any wait (PR #39: a cold start
 * over 20s, a stale status bar height, an exit over 8s), and a real fault fails both tries.
 * A test that passes only on the retry is still reported, as "ok (retry)".
 */
export async function run({ only, retries = process.env.CI ? 1 : 0 } = {}) {
  mkdirSync(OUTPUT, { recursive: true });
  let failed = 0;
  for (const t of tests) {
    if (only && !t.name.includes(only)) continue;
    for (let attempt = 0; ; attempt++) {
      // A "System UI isn't responding" dialog over the app fails every test (run 47651938146).
      dismissErrorDialogs();
      const start = Date.now();
      clearLog();
      try {
        await t.fn();
        console.log(`  ok   ${t.name} (${((Date.now() - start) / 1000).toFixed(1)}s)${attempt ? " (retry)" : ""}`);
        break;
      } catch (e) {
        const last = attempt >= retries;
        console.log(`  ${last ? "FAIL" : "flaky"} ${t.name}\n       ${e.message.replace(/\n/g, "\n       ")}`);
        try {
          writeFileSync(join(OUTPUT, `${t.name.split(" ")[0]}-failure${attempt ? `-retry${attempt}` : ""}.png`), screencap());
        } catch {
          // No device: nothing to save.
        }
        printDeviceState();
        if (last) {
          failed++;
          break;
        }
        console.log(`       retrying ${t.name.split(" ")[0]}`);
      }
    }
  }
  return failed;
}

function clearLog() {
  try {
    shell("logcat -c");
  } catch {
    // No device or no permission: the failure report just has less to show.
  }
}

/**
 * What the device was doing when a test failed: the CI screenshots sit in an artifact, but the
 * log is what can be read quickly (N-23 kept failing on PR #39 and #41 with no clue why).
 */
function printDeviceState() {
  const indent = (text) => text.split("\n").map((l) => `       | ${l}`).join("\n");
  try {
    const resumed = shell("dumpsys activity activities")
      .split("\n")
      .filter((l) => /ResumedActivity|mFocusedApp|isFinishing=true/.test(l))
      .map((l) => l.trim())
      .slice(0, 6)
      .join("\n");
    console.log(`       device: pid ${shell(`pidof ${PKG}`) || "(none)"}`);
    const dialogs = errorDialogs();
    if (dialogs.length) console.log(`       system dialog on screen: ${dialogs.join(", ")}`);
    if (resumed) console.log(indent(resumed));
    const log = shell("logcat -d -v time -t 2000")
      .split("\n")
      .filter((l) => /Capacitor|ActivityTaskManager|WindowManager.*priceview|priceview|AndroidRuntime|chromium.*Console/i.test(l))
      .slice(-40)
      .join("\n");
    if (log) console.log(`       logcat:\n${indent(log)}`);
  } catch (e) {
    console.log(`       device state unavailable: ${e.message}`);
  }
}

export function assert(cond, message) {
  if (!cond) throw new Error(message);
}
