// Screen recording of the emulator while a check group or Maestro flow runs, so a CI run can be
// watched afterwards (e2e/output/videos/, uploaded as an artifact). Best effort: any recording
// trouble prints a warning and never fails or blocks a test.
//
// `adb shell screenrecord` stops itself after 3 minutes, so the device-side loop starts a new
// part each time (name-00.mp4, name-01.mp4, ...) until the stop file appears. Recording at
// 720x1616 (2/3 of the Pixel 9 screen, same aspect, multiples of 16 for the encoder) and 2 Mbps
// keeps the software encoder's CPU use low on the slow CI emulator.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { adb, shell } from "./adb.mjs";

const DEVICE_DIR = "/sdcard/e2e-rec";
const OPTIONS = "--time-limit 175 --size 720x1616 --bit-rate 2000000";

/** Starts recording; returns an async function that stops it and pulls the parts into `destDir`. */
export function startRecording(name, destDir) {
  try {
    shell(`rm -rf ${DEVICE_DIR}; mkdir -p ${DEVICE_DIR}`);
  } catch (e) {
    console.warn(`recording ${name}: could not prepare ${DEVICE_DIR} (${e.message})`);
    return async () => {};
  }
  // `|| break`: an encoder that refuses to start must not turn into a busy loop.
  const loop =
    `i=0; while [ ! -f ${DEVICE_DIR}/stop ]; do ` +
    `screenrecord ${OPTIONS} ${DEVICE_DIR}/${name}-$(printf %02d $i).mp4 || break; i=$((i+1)); done`;
  const child = spawn("adb", ["shell", loop], { stdio: "ignore" });
  const exited = new Promise((resolve) => {
    child.on("exit", resolve);
    child.on("error", resolve);
  });

  return async function stop() {
    try {
      // SIGINT lets screenrecord finish the MP4 (moov atom); a killed one leaves an unplayable file.
      shell(`touch ${DEVICE_DIR}/stop; pkill -INT screenrecord; true`);
    } catch {}
    const done = await Promise.race([exited.then(() => true), new Promise((r) => setTimeout(() => r(false), 15_000))]);
    if (!done) {
      console.warn(`recording ${name}: screenrecord did not stop within 15s`);
      child.kill("SIGKILL");
    }
    try {
      const parts = shell(`ls ${DEVICE_DIR}`)
        .split(/\s+/)
        .filter((f) => f.endsWith(".mp4"));
      if (!parts.length) console.warn(`recording ${name}: no video was recorded`);
      mkdirSync(destDir, { recursive: true });
      for (const f of parts) adb(["pull", `${DEVICE_DIR}/${f}`, join(destDir, f)]);
      shell(`rm -rf ${DEVICE_DIR}`);
    } catch (e) {
      console.warn(`recording ${name}: could not pull the video (${e.message})`);
    }
  };
}
