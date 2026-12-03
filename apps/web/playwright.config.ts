import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

/**
 * Web E2E (docs/android-e2e-plan.md 2).
 *
 * Default: build and start this app locally against the real Neon DB (DATABASE_URL from the
 * environment or the repo-root .env). Tests never assert price numbers, only screens,
 * navigation and what is saved on the device, because the data changes every week.
 *
 * PLAYWRIGHT_BASE_URL=https://price-view.vercel.app runs the same tests against a deployed
 * site instead (no local build, no DATABASE_URL needed).
 * E2E_NO_BUILD=1 skips `next build` (CI builds in its own step).
 */
const rootEnv = path.join(import.meta.dirname, "../../.env");
if (!process.env.DATABASE_URL && existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const PORT = Number(process.env.E2E_PORT ?? 3100);
const remote = process.env.PLAYWRIGHT_BASE_URL || undefined;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [["github"], ["html", { open: "never", outputFolder: "playwright-report" }]] : "list",
  use: {
    baseURL: remote ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
  },
  projects: [
    {
      // Most users are in the Android app (Chromium WebView) or a phone browser.
      name: "mobile-chromium",
      use: {
        ...devices["Pixel 7"],
        // Optional: a Chromium already on the machine instead of `playwright install chromium`.
        launchOptions: process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {},
      },
    },
  ],
  webServer: remote
    ? undefined
    : {
        command: process.env.E2E_NO_BUILD ? `pnpm start -p ${PORT}` : `pnpm build && pnpm start -p ${PORT}`,
        url: `http://localhost:${PORT}/settings`,
        reuseExistingServer: !CI,
        timeout: 10 * 60_000,
        stdout: "ignore",
        stderr: "pipe",
      },
});
