// Validate the actual APK or AAB, not just the generated www directory.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { zipEntries } from "./zip-reader.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
if (!process.argv[2]) throw new Error("Usage: node scripts/check-android-license-artifact.mjs <APK-or-AAB>");
const entries = zipEntries(readFileSync(resolve(process.argv[2])));
const base = entries.has("assets/public/offline.html") ? "assets/public/" : "base/assets/public/";
const get = name => {
  const entry = entries.get(base + name);
  assert.ok(entry, "Missing packaged asset: " + base + name);
  return entry();
};
const texts = [];
for (const file of ["android.txt", "android-embedded.txt", "app-assets.txt"]) {
  const expected = readFileSync(join(root, "apps/web/public/licenses", file));
  const actual = get("licenses/" + file);
  assert.deepEqual(actual, expected, "Packaged license asset differs: " + file);
  if (file !== "app-assets.txt") texts.push(expected.toString("utf8"));
}
const offline = get("offline.html").toString("utf8");
assert.equal(get("index.html").toString("utf8"), offline);
const escapeHtml = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
assert.ok(offline.includes(escapeHtml(texts.join("\n\n"))), "Entire Android notices missing from offline HTML");
assert.match(offline, /Copyright \(c\) Microsoft Corporation/);
assert.match(offline, /Copyright \(c\) 2008 Kohsuke Kawaguchi and codehaus.org/);
console.log("Packaged license texts and offline HTML: verified.");
