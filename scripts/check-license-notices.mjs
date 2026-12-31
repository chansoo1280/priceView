import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { root, runtimeInventory, classify, installedPackages, noticeFiles } from "./generate-license-notices.mjs";

const saved = JSON.parse(readFileSync(join(root, "apps/web/public/licenses/inventory.json"), "utf8"));
const live = runtimeInventory();
assert.deepEqual(saved.map(({ name, version, owners }) => ({ name, version, owners })), live,
  "Runtime lockfile changed. Review the new dependencies and run pnpm licenses:generate before releasing.");
const installed = installedPackages();
for (const entry of saved) {
  assert.equal(classify(entry), entry.group);
  assert.ok(entry.license);
  assert.ok(!/(?:^|[ (])A?GPL-[23]/i.test(entry.license), "Strong copyleft requires review: " + entry.name);
  const text = readFileSync(join(root, "apps/web/public/licenses", entry.group + ".txt"), "utf8");
  assert.ok(text.includes(entry.name + "@" + entry.version), "Missing public notice for " + entry.name);
  if (entry.group !== "server-build") {
    const pkg = installed.get(entry.name + "@" + entry.version);
    assert.ok(pkg && pkg.license === entry.license, "Missing or changed installed distribution license: " + entry.name);
    for (const file of noticeFiles(pkg.base)) assert.ok(text.replace(/\r\n/g, "\n").includes(file.text), "Missing verbatim license/NOTICE: " + entry.name + "/" + file.name);
  }
}
const ios = readFileSync(join(root, "apps/web/public/licenses/ios.txt"), "utf8").replace(/\r\n/g, "\n");
for (const entry of saved.filter(p => p.owners.includes("@priceview/ios"))) {
  assert.ok(ios.includes(entry.name + "@" + entry.version));
  const pkg = installed.get(entry.name + "@" + entry.version);
  for (const file of noticeFiles(pkg.base)) assert.ok(ios.includes(file.text), "Missing iOS notice: " + entry.name + "/" + file.name);
}
assert.ok(ios.includes(readFileSync(join(root, "licenses/ionic-ios-geolocation-MIT.txt"), "utf8").replace(/\r\n/g, "\n").trim()));
console.log("Runtime notice inventory checked: " + live.length + " locked versions");


const native = JSON.parse(readFileSync(join(root, "licenses/native-inventory.json"), "utf8"));
const android = readFileSync(join(root, "apps/web/public/licenses/android.txt"), "utf8");
for (const {id, license} of native) assert.ok(android.includes(id + " — " + license), "Missing Maven runtime notice: " + id);
console.log("Android reviewed Maven inventory: " + native.length + " exact modules");

const archiveReview = JSON.parse(readFileSync(join(root, "licenses/native-artifact-inventory.json"), "utf8"));
const embedded = readFileSync(join(root, "apps/web/public/licenses/android-embedded.txt"), "utf8").replace(/\r\n/g, "\n");
assert.equal(createHash("sha256").update(embedded).digest("hex"), archiveReview.noticeSha256, "Embedded AAR/JAR notices altered; re-review actual archives.");
for (const artifact of archiveReview.artifacts) {
  assert.ok(native.some(entry => entry.id === artifact.id), "Unreviewed archive: " + artifact.id);
  for (const notice of artifact.notices) assert.ok(embedded.includes(notice.sha256), "Missing embedded notice: " + artifact.id);
}
console.log("Android embedded notices checked: " + archiveReview.artifacts.length + " release archives");
