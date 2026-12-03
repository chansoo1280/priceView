// Bundles the web app's offline page (apps/web/public/offline.html) into the app as its
// error page. Inside the app that page is served locally, so its retry goes to the
// deployed site: the bundled copy gets HOME set to WEB_URL.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const config = readFileSync(join(root, "capacitor.config.ts"), "utf8");
const url = config.match(/WEB_URL = "([^"]+)"/)?.[1];
if (!url) throw new Error("WEB_URL not found in capacitor.config.ts");

const src = readFileSync(join(root, "../web/public/offline.html"), "utf8");
const page = src.replace('var HOME = "";', `var HOME = ${JSON.stringify(url)};`);
if (page === src) throw new Error('offline.html: `var HOME = "";` not found');

mkdirSync(join(root, "www"), { recursive: true });
writeFileSync(join(root, "www/offline.html"), page);
writeFileSync(join(root, "www/index.html"), page);
console.log(`www/ ready (offline page -> ${url})`);
