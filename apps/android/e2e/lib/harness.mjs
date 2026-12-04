// Tiny sequential test runner for the Node checks: prints one line per test, saves a
// screenshot on failure (e2e/output/) and sets the exit code.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { screencap } from "./adb.mjs";

export const OUTPUT = join(import.meta.dirname, "..", "output");
const tests = [];

export const test = (name, fn) => tests.push({ name, fn });

export async function run({ only } = {}) {
  mkdirSync(OUTPUT, { recursive: true });
  let failed = 0;
  for (const t of tests) {
    if (only && !t.name.includes(only)) continue;
    const start = Date.now();
    try {
      await t.fn();
      console.log(`  ok   ${t.name} (${((Date.now() - start) / 1000).toFixed(1)}s)`);
    } catch (e) {
      failed++;
      console.log(`  FAIL ${t.name}\n       ${e.message.replace(/\n/g, "\n       ")}`);
      try {
        writeFileSync(join(OUTPUT, `${t.name.split(" ")[0]}-failure.png`), screencap());
      } catch {
        // No device: nothing to save.
      }
    }
  }
  return failed;
}

export function assert(cond, message) {
  if (!cond) throw new Error(message);
}
