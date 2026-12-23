import { defineConfig, devices } from "@playwright/test";
const baseURL = process.env.PV_UX_BASE_URL;
if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/.test(baseURL)) {
  throw new Error("Use run.mjs; this suite is local fixture-only");
}
export default defineConfig({
  testDir: ".",
  testMatch: "review.spec.ts",
  outputDir: "../test-results/ux-review",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"], ["json", { outputFile: process.env.PV_UX_REPORT_FILE }]],
  use: {
    ...devices["Pixel 7"],
    viewport: { width: 390, height: 640 },
    baseURL,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    launchOptions: process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {},
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
