/**
 * Runs an opt-in fixture-only production Next.js + Playwright suite. Do not use the
 * normal E2E command to select these intentionally red tests. No real DB access.
 */
import { existsSync, mkdirSync, mkdtempSync, cpSync, copyFileSync, writeFileSync, symlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
import { spawn, spawnSync } from "node:child_process";
import net from "node:net";
import { setTimeout as wait } from "node:timers/promises";

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, "..");
const repo = resolve(web, "../..");
const require = createRequire(import.meta.url);
const nextCli = require.resolve("next/dist/bin/next");
const playwrightCli = require.resolve("@playwright/test/cli");
// The existing Playwright baseline clears apps/web/test-results before execution.
// Keep the temporary app at the ignored repo-root test-results, outside that output and the web TS project.
const output = join(repo, "test-results");
mkdirSync(output, { recursive: true });
const tree = mkdtempSync(join(output, "ux-fixture-"));
const fixtureWeb = join(tree, "apps", "web");
mkdirSync(fixtureWeb, { recursive: true });
for (const n of ["app", "src", "public", "pages"]) cpSync(join(web, n), join(fixtureWeb, n), { recursive: true });
for (const n of ["package.json", "next.config.ts", "tsconfig.json", "postcss.config.mjs", "next-env.d.ts"]) {
  if (existsSync(join(web, n))) copyFileSync(join(web, n), join(fixtureWeb, n));
}
copyFileSync(join(repo, "tsconfig.base.json"), join(tree, "tsconfig.base.json"));
symlinkSync(join(web, "node_modules"), join(fixtureWeb, "node_modules"), "junction");
symlinkSync(join(repo, "node_modules"), join(tree, "node_modules"), "junction");
// Replace ONLY the DB/read boundary in the disposable app copy.
// Never modify the original application source; never copy .env or .next.
copyFileSync(join(here, "fixture-price-server.ts"), join(fixtureWeb, "src", "entities", "price", "index.server.ts"));
const state = join(tree, "generation.txt");
writeFileSync(state, "A");
const port = await new Promise((resolve, reject) => {
  const s = net.createServer();
  s.on("error", reject);
  s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); });
});
const baseURL = "http://127.0.0.1:" + port;
const chromium = process.env.E2E_CHROMIUM_PATH || (process.platform === "win32"
  ? ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"].find(existsSync)
  : undefined);
const env = {
  ...process.env,
  DATABASE_URL: "postgresql://fixture:fixture@127.0.0.1:1/fixture-do-not-connect",
  REVALIDATE_SECRET: "isolated-ux-review-test-secret",
  PV_UX_FIXTURE_STATE: state,
  PV_UX_BASE_URL: baseURL,
  PV_UX_REPORT_FILE: join(tree, "red-report.json"),
  PLAYWRIGHT_BASE_URL: baseURL,
  NEXT_TELEMETRY_DISABLED: "1",
  ...(chromium ? { E2E_CHROMIUM_PATH: chromium } : {}),
};
// Remove unrelated deployment credentials and NODE_ENV if set. Actual data fixture
// cannot reach a real DB even if a parent shell had DATABASE_URL.
for (const key of Object.keys(env)) if (key.startsWith("VERCEL_") || key === "NODE_ENV" || key === "EXPECTED_DEPLOYMENT" || key === "EXPECTED_REVISION") delete env[key];
console.log("UX fixture (untracked test output):", tree);
console.log("Build with actual app pages/CSS and one synthetic read boundary.");
const build = spawnSync(process.execPath, [nextCli, "build", "--webpack"], { cwd: fixtureWeb, env, stdio: "inherit" });
if (build.status !== 0) process.exit(build.status || 1);
const server = spawn(process.execPath, [nextCli, "start", "-H", "127.0.0.1", "-p", String(port)], { cwd: fixtureWeb, env, stdio: "inherit", windowsHide: true });
let code = 1;
try {
  let ready = false;
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(baseURL + "/settings", { signal: AbortSignal.timeout(2000) });
      if (r.ok) { ready = true; break; }
    } catch {}
    if (server.exitCode !== null) throw new Error("fixture server exited before readiness");
    await wait(500);
  }
  if (!ready) throw new Error("fixture server not ready");
  // Unmodified existing tests verify the fixture exercises the real UI/nav.
  console.log("Running unmodified baseline Playwright tests...");
  const baseline = spawnSync(process.execPath, [playwrightCli, "test", "e2e/home.spec.ts", "e2e/group.spec.ts", "e2e/proposals.spec.ts", "--workers=1", "--grep", "홈에 동네 이름|카테고리 탭을 누르면 그 탭|시장 유형 탭은 새로고침|품목 검색으로 찾은 품목"], { cwd: web, env, stdio: "inherit" });
  console.log("UX BASELINE EXIT:", baseline.status);
  if (baseline.status !== 0) throw new Error("baseline setup/behavior failed; don't count the red tests as defects");
  console.log("Running opt-in UX review tests...");
  const red = spawnSync(process.execPath, [playwrightCli, "test", "--config", join(here, "playwright.config.ts"), ...process.argv.slice(2)], { cwd: web, env, stdio: "inherit" });
  code = red.status ?? 1;
  console.log("UX RED EXIT:", code);
} finally {
  server.kill();
  // Keep the fixture and traces as untracked, local test-results for inspection;
  // no recursive deletion is attempted.
}
process.exit(code);
