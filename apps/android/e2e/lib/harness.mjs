// Tiny sequential test runner for the Node checks: prints one line per test, saves a
// screenshot on failure (e2e/output/) and sets the exit code.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { screencap } from "./adb.mjs";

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
      const start = Date.now();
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

export function assert(cond, message) {
  if (!cond) throw new Error(message);
}
