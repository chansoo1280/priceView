import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(resolve(root, "../web/package.json"));
const { chromium } = require("@playwright/test");
const mark = readFileSync(join(root, "../android/icon/mark.svg"), "utf8");
const green = "#46A636";
function svg(px, mapShare) {
  const side = 309.7/mapShare;
  return mark.replace(/width="[\d.]+" height="[\d.]+" viewBox="[^"]+"/, `width="${px}" height="${px}" viewBox="${163.4-side/2} ${125.4-side/2} ${side} ${side}"`)
    .replace("<defs>", `<rect x="-9999" y="-9999" width="99999" height="99999" fill="${green}"/><defs>`);
}
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {});
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
const assets = join(root, "ios/App/App/Assets.xcassets");
await page.setContent(`<style>*{margin:0}body{background:${green}}svg{display:block}</style>${svg(1024,.75)}`);
await page.screenshot({path:join(assets,"AppIcon.appiconset/AppIcon-512@2x.png")});
await page.setViewportSize({width:2732,height:2732});
await page.setContent(`<style>html,body{margin:0}body{background:#e4e6e9;display:grid;place-items:center;width:2732px;height:2732px}svg{display:block}</style>${svg(440,.75)}`);
for (const file of ["splash-2732x2732.png","splash-2732x2732-1.png","splash-2732x2732-2.png"]) await page.screenshot({path:join(assets,"Splash.imageset",file)});
await browser.close();
