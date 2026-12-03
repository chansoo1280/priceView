// Bundles the web app's offline page (apps/web/public/offline.html) into the app.
// Its "다시 시도" button reloads the current page, which inside the app is the local
// error page, so the bundled copy goes back to the deployed site instead.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const config = readFileSync(join(root, "capacitor.config.ts"), "utf8");
const url = config.match(/WEB_URL = "([^"]+)"/)?.[1];
if (!url) throw new Error("WEB_URL not found in capacitor.config.ts");

const src = readFileSync(join(root, "../web/public/offline.html"), "utf8");
const page = src.replace('onclick="location.reload()"', `onclick="location.replace('${url}/')"`);
if (page === src) throw new Error("offline.html retry button not found");

mkdirSync(join(root, "www"), { recursive: true });
writeFileSync(join(root, "www/offline.html"), page);
writeFileSync(join(root, "www/index.html"), page);
console.log(`www/ ready (offline page -> ${url}/)`);
