// Renders the app icon PNGs from icon/mark.svg (Seoul map + 물, vectors from the legacy web
// splash). Run after changing the SVG: `pnpm --filter @priceview/android icons`.
// Uses the web app's Playwright Chromium, so run `pnpm install` at the repo root first.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, "..");
const res = path.join(app, "android/app/src/main/res");
const require = createRequire(path.resolve(app, "../web/package.json"));
const { chromium } = require("@playwright/test");

const GREEN = "#46A636"; // values/ic_launcher_background.xml
const mark = readFileSync(path.join(app, "icon/mark.svg"), "utf8");
// Map bounds in mark.svg user units (measured with getBoundingClientRect).
const MAP = { cx: 163.4, cy: 125.4, w: 309.7 }; // center nudged to match the legacy icon
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

/** The mark scaled so the map is `mapShare` of the square's width, centered. */
function svg(px, mapShare, background) {
  const side = MAP.w / mapShare;
  const vb = `${MAP.cx - side / 2} ${MAP.cy - side / 2} ${side} ${side}`;
  return mark
    .replace(/width="[\d.]+" height="[\d.]+" viewBox="[^"]+"/, `width="${px}" height="${px}" viewBox="${vb}"`)
    .replace("<defs>", background ? `<rect x="-9999" y="-9999" width="99999" height="99999" fill="${background}"/><defs>` : "<defs>");
}

const outputs = [];
for (const [dpi, scale] of Object.entries(DENSITIES)) {
  // Adaptive icon foreground: 108dp, map at half width (same look as before, now sharp).
  outputs.push({ file: `mipmap-${dpi}/ic_launcher_foreground.png`, px: 108 * scale, share: 0.5 });
  // Android 12+ launch screen icon: 288dp (no icon background), same proportions as the foreground.
  outputs.push({ file: `drawable-${dpi}/splash_icon.png`, px: 288 * scale, share: 0.5 });
  // Pre-12 launch layer-list (drawable/splash.xml): 192dp, full-bleed legacy icon look.
  outputs.push({ file: `drawable-${dpi}/splash_logo.png`, px: 192 * scale, share: 0.75, background: GREEN });
}

// CHROMIUM_PATH: use an already-installed Chromium instead of Playwright's download.
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const o of outputs) {
  await page.setViewportSize({ width: o.px, height: o.px });
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg(o.px, o.share, o.background)}`);
  await page.screenshot({ path: path.join(res, o.file), omitBackground: !o.background });
  console.log(o.file, o.px);
}
await browser.close();
