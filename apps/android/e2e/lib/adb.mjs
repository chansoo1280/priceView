// Thin adb helpers for the Node checks (docs/android-native-e2e-plan.md 4-1).
// Uses `adb` from PATH; set ANDROID_SERIAL to pick a device when several are attached.
import { execFileSync } from "node:child_process";

export const PKG = "io.github.chansoo1280.priceview";

/** Runs adb and returns stdout (Buffer when `binary`). */
export function adb(args, { binary = false } = {}) {
  const out = execFileSync("adb", args, { maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  return binary ? out : out.toString("utf8");
}

export const shell = (cmd) => adb(["shell", cmd]).trim();

/** Current screen as PNG bytes. */
export const screencap = () => adb(["exec-out", "screencap", "-p"], { binary: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Polls `fn` until it returns a truthy value or `timeout` ms pass. */
export async function waitFor(fn, { timeout = 20_000, interval = 300, what = "condition" } = {}) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) {
      last = e;
    }
    await sleep(interval);
  }
  throw new Error(`Timed out waiting for ${what}${last instanceof Error ? `: ${last.message}` : ""}`);
}

/** Starts the app fresh (state cleared unless `keepState`). */
export async function launch({ keepState = false } = {}) {
  shell(`am force-stop ${PKG}`);
  if (!keepState) {
    shell(`pm clear ${PKG}`);
    grantLocalNetwork();
  }
  shell(`am start -W -n ${PKG}/.MainActivity`);
  return waitFor(() => shell(`pidof ${PKG}`), { what: "app process" });
}

/**
 * Debug builds pointed at the host's web build (http://10.0.2.2) need Android 17's local network
 * permission; `pm clear` revokes it. Older Android versions have no such permission.
 */
export function grantLocalNetwork() {
  try {
    shell(`pm grant ${PKG} android.permission.ACCESS_LOCAL_NETWORK`);
  } catch {
    // Permission unknown on this Android version: nothing to grant.
  }
}

/** Whether one of the app's activities is the resumed (foreground) one. */
export function isForeground() {
  const out = shell("dumpsys activity activities");
  const line = out.split("\n").find((l) => /m?ResumedActivity|topResumedActivity/.test(l)) ?? "";
  return line.includes(PKG);
}

/** Width of the screen in portrait, in device pixels (an override size wins, like the system). */
function portraitWidth() {
  const sizes = [...shell("wm size").matchAll(/(\d+)x(\d+)/g)].map((m) => Math.min(Number(m[1]), Number(m[2])));
  if (!sizes.length) throw new Error("screen size not found in wm size");
  return sizes[sizes.length - 1];
}

/**
 * Status bar height in device pixels, from the system's insets.
 * `dumpsys window` can list several statusBars sources: CI once read a 63px one (24dp, the
 * landscape status bar without the camera cutout) ahead of the real 142px one (run
 * 47600194884, N-01/N-05a/N-05b). Only full-width portrait sources count, and the tallest wins.
 */
export function statusBarHeight() {
  const out = shell("dumpsys window");
  const width = portraitWidth();
  // e.g. "InsetsSource id=... type=statusBars frame=[0,0][1080,142] visible=true"
  const heights = [...out.matchAll(/type=statusBars frame=\[0,0\]\[(\d+),(\d+)\]/g)]
    .filter((m) => Number(m[1]) === width)
    .map((m) => Number(m[2]));
  if (!heights.length) throw new Error(`status bar frame ${width}px wide not found in dumpsys window`);
  return Math.max(...heights);
}

/**
 * Turns airplane mode on or off and waits (up to 30s) until the default network is gone or
 * back. Without the wait, a slow CI emulator still had no network when the next test launched
 * the app, so it showed the offline page (run 47083294185, N-23 after N-05c).
 */
export function setAirplane(on) {
  shell(`cmd connectivity airplane-mode ${on ? "enable" : "disable"}`);
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const active = /Active default network: (?!none)/.test(shell("dumpsys connectivity | grep -i 'active default network'"));
    if (active !== on) return;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300); // sync sleep: callers don't await
  }
  console.warn(`airplane mode ${on ? "on" : "off"}: network state did not follow within 30s`);
}
