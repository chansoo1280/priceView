// Thin adb helpers for the Node checks (docs/android-native-e2e-plan.md 4-1).
// Uses `adb` from PATH; set ANDROID_SERIAL to pick a device when several are attached.
import { execFileSync } from "node:child_process";

export const PKG = "io.github.chansoo1280.priceview";

/** Runs adb and returns stdout (Buffer when `binary`). */
export function adb(args, { binary = false, timeout } = {}) {
  const out = execFileSync("adb", args, { maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], timeout });
  return binary ? out : out.toString("utf8");
}

export const shell = (cmd) => adb(["shell", cmd]).trim();

/** Current screen as PNG bytes. */
export const screencap = () => adb(["exec-out", "screencap", "-p"], { binary: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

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
    sleepSync(300); // callers don't await
  }
  console.warn(`airplane mode ${on ? "on" : "off"}: network state did not follow within 30s`);
}

/**
 * System error dialogs on screen, e.g. "Application Not Responding: com.android.systemui".
 * A slow CI emulator shows "System UI isn't responding" right after a cold boot, before
 * prepareDevice() can hide error dialogs, and hiding them doesn't close one already up: it
 * dimmed every screenshot (status bar rgb(94,95,96)) and hid the app from Maestro for a whole
 * run (47651938146).
 */
export function errorDialogs() {
  let out;
  try {
    out = shell("dumpsys window windows");
  } catch {
    return [];
  }
  return [...new Set([...out.matchAll(/Window\{\w+ u\d+ (Application (?:Not Responding|Error)[^}]*)\}/g)].map((m) => m[1].trim()))];
}

/** Centre of the first on-screen view with one of `ids` (resource ids), from a UI dump. */
function findView(ids) {
  const xml = adb(["shell", "uiautomator dump /data/local/tmp/pv-ui.xml > /dev/null && cat /data/local/tmp/pv-ui.xml"], { timeout: 30_000 });
  for (const id of ids) {
    const node = xml.match(new RegExp(`<node [^>]*resource-id="${id.replace(/[/.]/g, "\\$&")}"[^>]*>`))?.[0];
    const b = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    if (b) return { x: Math.round((+b[1] + +b[3]) / 2), y: Math.round((+b[2] + +b[4]) / 2) };
  }
  return null;
}

/**
 * Closes system error dialogs: "Wait" on a not-responding dialog (the process keeps running),
 * "Close app" on a crash dialog. Returns how many it closed. Call it only while Maestro isn't
 * running: both use the UI Automator service.
 */
export function dismissErrorDialogs() {
  let closed = 0;
  for (let i = 0; i < 5; i++) {
    const shown = errorDialogs();
    if (!shown.length) break;
    console.log(`  closing system dialog: ${shown.join(", ")}`);
    let at = null;
    try {
      at = findView(["android:id/aerr_wait", "android:id/aerr_close"]);
    } catch (e) {
      console.log(`  UI dump failed: ${e.message.split("\n")[0]}`);
    }
    // Without a dump, move focus onto the dialog's last button ("Wait") and press it.
    if (at) shell(`input tap ${at.x} ${at.y}`);
    else shell("input keyevent KEYCODE_DPAD_DOWN KEYCODE_DPAD_DOWN KEYCODE_DPAD_DOWN KEYCODE_ENTER");
    closed++;
    sleepSync(1500);
  }
  const left = errorDialogs();
  if (left.length) console.warn(`  system dialog still up: ${left.join(", ")}`);
  return closed;
}

/**
 * The flows and checks expect the Korean screens. On a first run the web shows English when the
 * device language isn't Korean (docs/specs/007-english-support FR-02-3), and CI emulators start in
 * English. Switches the device to Korean when it isn't (needs a rootable image: google_apis, as in
 * CI) by restarting the Android framework, which takes about half a minute. Returns false when the
 * locale could not be changed; the run then goes on and Korean-text steps may fail.
 */
export async function ensureKoreanLocale() {
  const current = () => shell("getprop persist.sys.locale") || shell("getprop ro.product.locale");
  if (current().startsWith("ko")) return true;
  try {
    adb(["root"]);
    await waitFor(() => adb(["get-state"]).trim() === "device", { what: "adb after root", timeout: 30_000 });
    shell("setprop persist.sys.locale ko-KR");
    shell("setprop ctl.restart zygote");
    // sys.boot_completed may still read 1 from the first boot, so give the restart a head start.
    await sleep(8000);
    await waitFor(() => shell("getprop sys.boot_completed") === "1", { what: "framework restart", timeout: 120_000 });
    await waitFor(() => shell("pm path android").startsWith("package:"), { what: "package manager", timeout: 60_000 });
  } catch (e) {
    console.warn(`Could not switch the device to Korean (${e instanceof Error ? e.message : e})`);
    return false;
  }
  return current().startsWith("ko");
}
