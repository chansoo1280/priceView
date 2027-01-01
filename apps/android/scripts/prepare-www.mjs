// Bundles the self-contained offline page and the corresponding notice files.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const escapeHtml = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function prepareWebAssets(output = join(root, "www")) {
  const config = readFileSync(join(root, "capacitor.config.ts"), "utf8");
  const webUrl = config.match(/WEB_URL = "([^"]+)"/)?.[1];
  if (!webUrl) throw new Error("WEB_URL not found in capacitor.config.ts");
  // E2E builds may point at a local web build.
  const channel = process.env.PRICEVIEW_RELEASE_CHANNEL ?? "stable";
  const override = process.env.PRICEVIEW_WEB_URL?.replace(/\/+$/, "");
  if (channel !== "stable" && channel !== "open-testing") throw new Error("Unknown release channel");
  if (channel === "open-testing" && override) throw new Error("Open testing must use the fixed test web origin");
  const testUrl = config.match(/\bOPEN_TEST_WEB_URL = "([^"]+)"/)?.[1];
  if (!testUrl) throw new Error("OPEN_TEST_WEB_URL not found in capacitor.config.ts");
  const url = channel === "open-testing" ? testUrl : override || webUrl;
  const webPublic = join(root, "../web/public");
  const src = readFileSync(join(webPublic, "offline.html"), "utf8");
  const androidNotices = ["android.txt", "android-embedded.txt"].map(file => readFileSync(join(webPublic, "licenses", file), "utf8")).join("\n\n");
  if (!src.includes('var HOME = "";') || !src.includes("<!-- ANDROID_LICENSE_NOTICES -->")) {
    throw new Error("Offline page is missing its HOME or license notice marker");
  }
  const page = src.replace('var HOME = "";', `var HOME = ${JSON.stringify(url)};`)
    .replace("<!-- ANDROID_LICENSE_NOTICES -->", '<pre lang="en" data-android-notices>' + escapeHtml(androidNotices) + '</pre>');

  mkdirSync(join(output, "licenses"), { recursive: true });
  writeFileSync(join(output, "offline.html"), page);
  writeFileSync(join(output, "index.html"), page);
  // These remain available to recipients inspecting the APK without internet access.
  for (const file of ["android.txt", "android-embedded.txt", "app-assets.txt"]) {
    copyFileSync(join(webPublic, "licenses", file), join(output, "licenses", file));
  }
  console.log(`www/ ready (offline page + licenses -> ${url})`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  prepareWebAssets();
}
