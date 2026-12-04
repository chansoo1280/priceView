// Screen recording while a check group or Maestro flow runs, so a CI run can be watched
// afterwards (e2e/output/videos/, uploaded as an artifact). Best effort: recording trouble prints
// a warning and never fails or blocks a test.
//
// Recorded by the emulator itself (`adb emu screenrecord`), which encodes the display it already
// has on the host. Recording inside the device (`adb shell screenrecord`) made the slow CI
// emulator render every frame twice: the E2E step went from about 10 to 21 minutes and a
// location flow needed a retry (PR #35, run 47217574897).
//
// A recording stops by itself after 3 minutes, so a new part starts every 170 seconds
// (name-00.webm, name-01.webm, ...). Needs the event loop: run tests with async spawn, not spawnSync.
import { existsSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { adb, sleep } from "./adb.mjs";

const PART_MS = 170_000;
// Half the Pixel 9 screen at 10 fps: the default (full size, 24 fps) cost the emulator more and
// took the runner 21 minutes to re-encode. The console logs "Defaulting fps to 24 fps" without
// --fps; if it rejects these options, recording falls back to its defaults.
const OPTIONS = ["--time-limit", "180", "--fps", "10", "--size", "540x1212", "--bit-rate", "1000000"];
let options = OPTIONS;

/** The emulator console answers "OK" or "KO: reason". */
function emu(args) {
  const out = adb(["emu", ...args]).trim();
  if (/^KO/m.test(out)) throw new Error(out);
  return out;
}

/** Whether the adb device is an emulator whose console we can reach. */
export function canRecord() {
  try {
    emu(["avd", "name"]);
    return true;
  } catch {
    return false;
  }
}

/**
 * The console may write the file where asked or under the AVD's console_out/ folder
 * (developer.android.com/studio/run/emulator-console); move it into `destDir` either way, so it
 * never ends up in the cached AVD.
 */
function collect(file, destDir) {
  if (existsSync(file)) return true;
  const avdRoot = join(homedir(), ".android", "avd");
  if (!existsSync(avdRoot)) return false;
  for (const avd of readdirSync(avdRoot).filter((d) => d.endsWith(".avd"))) {
    const candidate = join(avdRoot, avd, "console_out", basename(file));
    if (existsSync(candidate)) {
      renameSync(candidate, join(destDir, basename(file)));
      return true;
    }
  }
  return false;
}

/** Starts recording; returns an async function that stops it and leaves the parts in `destDir`. */
export function startRecording(name, destDir) {
  mkdirSync(destDir, { recursive: true });
  const files = [];
  let timer;
  let stopped = false;
  let recording = false;

  const begin = () => {
    const file = join(destDir, `${name}-${String(files.length).padStart(2, "0")}.webm`);
    try {
      try {
        emu(["screenrecord", "start", ...options, file]);
      } catch (e) {
        if (options === OPTIONS) {
          console.warn(`recording: emulator refused ${OPTIONS.join(" ")} (${e.message}); using its defaults`);
          options = ["--time-limit", "180"];
          emu(["screenrecord", "start", ...options, file]);
        } else throw e;
      }
      files.push(file);
      recording = true;
      timer = setTimeout(next, PART_MS);
    } catch (e) {
      console.warn(`recording ${name}: could not start (${e.message})`);
    }
  };
  const end = () => {
    if (!recording) return;
    recording = false;
    try {
      emu(["screenrecord", "stop"]);
    } catch (e) {
      console.warn(`recording ${name}: could not stop (${e.message})`);
    }
  };
  const next = async () => {
    end();
    await sleep(1000);
    if (!stopped) begin();
  };

  begin();
  return async function stop() {
    stopped = true;
    clearTimeout(timer);
    end();
    // Give the encoder a moment to finish the file.
    await sleep(2000);
    for (const f of files) if (!collect(f, destDir)) console.warn(`recording ${name}: ${basename(f)} was not written`);
  };
}
