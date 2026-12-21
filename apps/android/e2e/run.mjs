// Android native E2E runner (docs/android-native-e2e-plan.md 4-1).
//
//   pnpm e2e                 build a debug APK for the deployed site, install, run everything
//   pnpm e2e --web local     build and serve apps/web on this machine (needs DATABASE_URL, from
//                            the environment or the repo-root .env) and point the app at it
//   pnpm e2e --no-build      reuse the installed APK (and the existing web build with --web local)
//   pnpm e2e --no-build --install   install the APK built earlier (CI builds before the emulator starts)
//   pnpm e2e --only back     run only checks/flows whose name contains "back" (or E2E_ONLY=back)
//   pnpm e2e --record retries   record the screen of flow retries into e2e/output/videos/
//                               (CI default); `all` also records the checks and every first
//                               try, `off` nothing (local default)
//
// Needs: one emulator or device on adb (ANDROID_SERIAL to choose), ANDROID_HOME for the Gradle
// build, and the Maestro CLI (on PATH, ~/.maestro/bin, or MAESTRO_BIN).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { adb, dismissErrorDialogs, ensureKoreanLocale, grantLocalNetwork, PKG, screencap, setAirplane, shell, waitFor } from "./lib/adb.mjs";
import { OUTPUT } from "./lib/harness.mjs";
import { canRecord, startRecording } from "./lib/record.mjs";

const { values: opt } = parseArgs({
  options: {
    web: { type: "string", default: "deployed" },
    "no-build": { type: "boolean", default: false },
    install: { type: "boolean", default: false },
    only: { type: "string", ...(process.env.E2E_ONLY ? { default: process.env.E2E_ONLY } : {}) },
    retries: { type: "string", default: process.env.CI ? "1" : "0" },
    record: { type: "string", default: process.env.CI ? "retries" : "off" },
  },
});
// Recording every test made the CI emulator about 1.5-2x slower and some checks timed out
// (PR #35), so by default only a flow's retry is recorded: the failure is seen on video and a
// passing run is not slowed. `--record all` is for watching a whole run.
if (!["off", "retries", "all"].includes(opt.record)) throw new Error("--record must be off, retries or all");
let RECORD = opt.record !== "off";
const VIDEOS = join(OUTPUT, "videos");
let recordings = 0;

/** Runs `fn` while recording the screen as videos/NN-label-PP.webm (`retry`: only with --record retries or all). */
async function recorded(label, fn, { retry = false } = {}) {
  if (!RECORD || (opt.record !== "all" && !retry)) return fn();
  const stop = startRecording(`${String(recordings++).padStart(2, "0")}-${label}`, VIDEOS);
  try {
    return await fn();
  } finally {
    await stop();
  }
}

const ANDROID = join(import.meta.dirname, "..");
const REPO = join(ANDROID, "../..");
const WEB_PORT = 3200;
const win = process.platform === "win32";

function run(cmd, args, { cwd = ANDROID, env = process.env } = {}) {
  const r = spawnSync(cmd, args, { cwd, env, stdio: "inherit", shell: win });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed (${r.status})`);
}

function maestroBin() {
  if (process.env.MAESTRO_BIN) return process.env.MAESTRO_BIN;
  const local = join(homedir(), ".maestro", "bin", win ? "maestro.bat" : "maestro");
  return existsSync(local) ? local : "maestro";
}

/** --web local: build (unless --no-build) and start apps/web, returns the URL the emulator uses. */
async function startLocalWeb() {
  const rootEnv = join(REPO, ".env");
  if (!process.env.DATABASE_URL && existsSync(rootEnv)) process.loadEnvFile(rootEnv);
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
  if (!env.DATABASE_URL) throw new Error("--web local needs DATABASE_URL (environment or repo-root .env)");
  if (!opt["no-build"]) run("pnpm", ["--filter", "@priceview/web", "build"], { cwd: REPO, env });
  const server = spawn("pnpm", ["--filter", "@priceview/web", "start", "-p", String(WEB_PORT)], {
    cwd: REPO,
    env,
    stdio: "ignore",
    shell: win,
  });
  await waitFor(async () => (await fetch(`http://127.0.0.1:${WEB_PORT}/`)).ok, { timeout: 60_000, what: "local web server" });
  // 10.0.2.2 is this machine as seen from the emulator (android-native-e2e-plan 2).
  return { url: `http://10.0.2.2:${WEB_PORT}`, stop: () => killTree(server) };
}

/** spawn() that resolves with the exit code; keeps the event loop free for the recorder's timer. */
function runAsync(cmd, args, options) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, options);
    child.on("exit", (code) => resolve(code));
    child.on("error", () => resolve(-1));
  });
}

function killTree(child) {
  if (!child.pid) return;
  if (win) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGTERM");
}

function buildApk(webUrl) {
  const env = { ...process.env };
  if (webUrl) env.PRICEVIEW_WEB_URL = webUrl;
  else delete env.PRICEVIEW_WEB_URL;
  run("pnpm", ["sync"], { env });
  // Android Studio's default SDK location when ANDROID_HOME isn't set.
  const sdk = win && process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Android", "Sdk");
  if (!env.ANDROID_HOME && sdk && existsSync(sdk)) env.ANDROID_HOME = sdk;
  run(join(ANDROID, "android", win ? "gradlew.bat" : "gradlew"), ["assembleDebug", "-q"], { cwd: join(ANDROID, "android"), env });
}

/** Package of the home screen app, e.g. com.google.android.apps.nexuslauncher. */
function homePackage() {
  const out = shell("cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME");
  const pkg = out.split(/\r?\n/).pop().split("/")[0].trim();
  return /^[\w.]+$/.test(pkg) && pkg !== "android" ? pkg : null;
}

/** Device settings for stable runs; returns a function that puts them back. */
function prepareDevice() {
  const keys = ["window_animation_scale", "transition_animation_scale", "animator_duration_scale"];
  const before = keys.map((k) => shell(`settings get global ${k}`));
  for (const k of keys) shell(`settings put global ${k} 0`);
  shell("svc power stayon true");
  // A slow CI emulator shows "System UI isn't responding" over the app (run 47055918073);
  // hide ANR dialogs. (CLOSE_SYSTEM_DIALOGS doesn't close an ANR dialog: main() taps its Wait.)
  const hideErrors = shell("settings get global hide_error_dialogs");
  // A lagging CI emulator turned Maestro taps into long presses (text selection instead of a click).
  const longPress = shell("settings get secure long_press_timeout");
  shell("settings put secure long_press_timeout 1500");
  shell("settings put global hide_error_dialogs 1");
  try {
    shell("am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS");
  } catch {}
  // Android 17 still showed "Pixel Launcher isn't responding" over the app on CI (run
  // 47068001130). The tests never need the home screen, so the CI emulator runs without it.
  const launcher = process.env.CI ? homePackage() : null;
  if (launcher) shell(`pm disable-user --user 0 ${launcher}`);
  return () => {
    if (launcher) shell(`pm enable --user 0 ${launcher}`);
    shell(`settings put global hide_error_dialogs ${hideErrors === "null" ? 0 : hideErrors}`);
    shell(`settings put secure long_press_timeout ${longPress === "null" ? 400 : longPress}`);
    keys.forEach((k, i) => shell(`settings put global ${k} ${before[i] === "null" ? 1 : before[i]}`));
    shell("svc power stayon false");
    setAirplane(false);
    shell("cmd location set-location-enabled true");
  };
}

/** Maestro flows, with adb set-up the flows can't do themselves. */
const FLOWS = [
  { name: "back" },
  { name: "offline" },
  { name: "location" },
  {
    name: "location-off",
    before: () => shell("cmd location set-location-enabled false"),
    after: () => shell("cmd location set-location-enabled true"),
  },
];

/** Runs one Maestro flow; `attempt` is "" for the first try, "retry1", ... after that. */
async function runFlow(flow, attempt) {
  const outDir = join(OUTPUT, "maestro", attempt ? `${flow.name}-${attempt}` : flow.name);
  dismissErrorDialogs();
  flow.before?.();
  try {
    const status = await runAsync(
      maestroBin(),
      ["test", join("e2e", "flows", `${flow.name}.yaml`), "--test-output-dir", outDir],
      {
        cwd: ANDROID,
        stdio: "inherit",
        shell: win,
        env: { ...process.env, MAESTRO_CLI_NO_ANALYTICS: "1", MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED: "true" },
      },
    );
    if (status !== 0) {
      // Screen right after the failure, before `after` puts device settings back.
      try {
        mkdirSync(outDir, { recursive: true });
        writeFileSync(join(outDir, "failure.png"), screencap());
      } catch {
        // No device: nothing to save.
      }
    }
    return status === 0;
  } finally {
    flow.after?.();
  }
}

async function main() {
  rmSync(OUTPUT, { recursive: true, force: true });
  mkdirSync(OUTPUT, { recursive: true });
  const serial = adb(["get-state"]).trim();
  if (serial !== "device") throw new Error("No device on adb: start the emulator first");

  if (opt.web !== "local" && opt.web !== "deployed") throw new Error("--web must be local or deployed");
  const web = opt.web === "local" ? await startLocalWeb() : null;
  let restoreDevice = () => {};
  const failures = [];
  try {
    if (!opt["no-build"]) buildApk(web?.url);
    if (!opt["no-build"] || opt.install) {
      // Uninstall first: a cold boot of a cached AVD can still hold the app signed with an
      // earlier CI run's throwaway debug key, and `install -r` refuses a different signature
      // (INSTALL_FAILED_UPDATE_INCOMPATIBLE). Nothing on the device needs to survive.
      try {
        adb(["uninstall", PKG]);
      } catch {
        // not installed
      }
      adb(["install", join(ANDROID, "android/app/build/outputs/apk/debug/app-debug.apk")]);
    }
    if (!(await ensureKoreanLocale())) console.warn("Device language is not Korean: steps that read Korean text may fail");
    grantLocalNetwork();
    restoreDevice = prepareDevice();
    // hide_error_dialogs keeps new ones away, but one that came up during boot stays.
    dismissErrorDialogs();
    // Marks that the device was usable and tests ran (CI retries a run only without it).
    writeFileSync(join(OUTPUT, "ran"), new Date().toISOString());

    const synced = JSON.parse(readFileSync(join(ANDROID, "android/app/src/main/assets/capacitor.config.json"), "utf8"));
    console.log(`\nApp loads ${synced.server.url}${opt["no-build"] ? " (last sync; APK not rebuilt)" : ""}`);
    console.log("\nNode checks");
    if (RECORD && !canRecord()) {
      console.warn("Screen recording needs an emulator (adb emu): recording off");
      RECORD = false;
    }
    const checks = await recorded("checks", () =>
      runAsync(process.execPath, [join(import.meta.dirname, "checks/native.mjs"), opt.only ?? ""], {
        stdio: "inherit",
      }),
    );
    if (checks !== 0) failures.push("checks");

    for (const flow of FLOWS) {
      if (opt.only && !flow.name.includes(opt.only)) continue;
      console.log(`\nMaestro: ${flow.name}`);
      let ok = await recorded(flow.name, () => runFlow(flow, ""));
      for (let i = 0; !ok && i < Number(opt.retries); i++) {
        console.log(`Retrying ${flow.name} (${i + 1}/${opt.retries})`);
        ok = await recorded(`${flow.name}-retry${i + 1}`, () => runFlow(flow, `retry${i + 1}`), { retry: true });
      }
      if (!ok) failures.push(flow.name);
    }
  } finally {
    restoreDevice();
    shell(`am force-stop ${PKG}`);
    web?.stop();
  }
  console.log(failures.length ? `\nFailed: ${failures.join(", ")} (see ${OUTPUT})` : "\nAll Android E2E passed");
  process.exitCode = failures.length ? 1 : 0;
}

await main();
