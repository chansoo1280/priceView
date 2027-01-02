import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

const baseURL = process.env.VISUAL_BASE_URL ?? "";
const phase = process.env.VISUAL_PHASE ?? "";
const artifact = process.env.VISUAL_ARTIFACTS;
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL) || !["base", "head"].includes(phase) || !artifact) {
  throw new Error("Use explicit loopback VISUAL_BASE_URL, VISUAL_ARTIFACTS and VISUAL_PHASE=base|head");
}
if (phase === "head" && process.argv.some(arg => /^(-u|--update-snapshots)(=all|=changed|=missing)?$/.test(arg))) {
  throw new Error("Candidate snapshots may not be updated");
}
const root = resolve(artifact);
export default defineConfig({
  testDir: "./visual",
  outputDir: resolve(root, phase + "-test-results"),
  snapshotDir: resolve(root, "expected"),
  snapshotPathTemplate: "{snapshotDir}/{projectName}/{arg}{ext}",
  reporter: [["list"], ["html", { outputFolder: resolve(root, phase + "-report"), open: "never" }], ["json", { outputFile: resolve(root, phase + "-report.json") }]],
  // True base is the only source of expected images. Head is always comparison-only.
  updateSnapshots: phase === "base" ? "all" : "none",
  timeout: 120_000,
  retries: 0,
  workers: 2,
  // Full-page Chromium may vary a few SVG edge pixels by tiny color amounts even on identical source.
  // Require zero pixels beyond this tight color threshold; no regions are masked.
  expect: { timeout: 15_000, toHaveScreenshot: { maxDiffPixels: 0, threshold: 0.04, animations: "disabled", caret: "hide", scale: "css" } },
  use: { baseURL, browserName: "chromium", launchOptions: { args: ["--disable-gpu", "--font-render-hinting=none"] }, deviceScaleFactor: 1, reducedMotion: "reduce", colorScheme: "light", timezoneId: "Asia/Seoul", trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "mobile-320", use: { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true } },
    { name: "mobile-390", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "desktop-1280", use: { viewport: { width: 1280, height: 844 }, isMobile: false, hasTouch: false } },
  ],
});
