// Extract all copyright/NOTICE/LICENSE files from the resolved Android runtime AARs/JARs.
// Uses the exact artifact paths emitted by Gradle, not a machine-wide cache guess.
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { zipEntries } from "./zip-reader.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const sum = data => createHash("sha256").update(data).digest("hex");
const utf8 = data => new TextDecoder("utf-8", { fatal: true }).decode(data);
const licenseName = /(?:^|\/)(?:LICENSE|LICENCE|NOTICE|COPYING|COPYRIGHT(?:NOTICE)?|THIRD[-_ ]?PARTY[-_ ]?NOTICES)(?:[._ -][^/]*)?$/i;

if (!process.argv[2]) throw new Error("Pass a successful printReleaseLicenseArtifacts report.");
const report = readFileSync(resolve(process.argv[2]), "utf8");
const records = [...report.matchAll(/^LICENSE_ARTIFACT (\S+)\t([^\r\n]+)$/gm)].map(m => ({
  id: m[1], path: m[2],
}));
if (!records.length || !report.includes("BUILD SUCCESSFUL")) throw new Error("Missing successful artifact resolution");
const texts = new Map();
const artifacts = [];

function capture(artifact, path, raw, label, sourceHash = null) {
  const decoded = utf8(raw).replace(/\r\n/g, "\n");
  if (!decoded.trim()) return;
  const hash = sum(decoded);
  const item = { path, ...(label ? { label } : {}), sha256: hash, ...(sourceHash ? { sourceSha256: sourceHash } : {}) };
  artifact.notices.push(item);
  if (!texts.has(hash)) texts.set(hash, { text: decoded, labels: [] });
  texts.get(hash).labels.push(artifact.id + "/" + path + (label ? " — " + label : ""));
}

function scanArchive(artifact, bytes, prefix = "") {
  const entries = zipEntries(bytes);
  for (const [name, readEntry] of entries) {
    const path = prefix + name;
    if (/third_party_licenses\.txt$/i.test(name)) {
      const raw = readEntry();
      const metadataName = name.replace(/\.txt$/, ".json");
      const metadata = entries.get(metadataName);
      if (!metadata) {
        capture(artifact, path, raw);
        continue;
      }
      // Google Play Services AARs carry a UTF-8 concatenation plus byte-offset metadata.
      // Keep every named license, validate all bounds, preserve all distinct full texts.
      const data = JSON.parse(utf8(metadata()));
      for (const [label, range] of Object.entries(data)) {
        const { start, length } = range;
        if (!Number.isInteger(start) || !Number.isInteger(length) || start < 0 || length < 1 || start + length > raw.length) {
          throw new Error("Invalid third-party license range: " + artifact.id + "/" + label);
        }
        capture(artifact, path, raw.subarray(start, start + length), label, sum(raw));
      }
    } else if (licenseName.test(name)) {
      capture(artifact, path, readEntry());
    } else if (!prefix && name.endsWith(".jar")) {
      scanArchive(artifact, readEntry(), path + "/");
    }
  }
}

for (const { id, path } of records.sort((a, b) => a.id.localeCompare(b.id, "en"))) {
  const bytes = readFileSync(path);
  const artifact = { id, name: basename(path), sha256: sum(bytes), notices: [] };
  scanArchive(artifact, bytes);
  artifacts.push(artifact);
}

const noticeText = "Embedded third-party copyright notices from resolved Android AAR/JAR artifacts.\n" +
  [...texts.entries()].map(([hash, { text, labels }]) =>
    "\n--- " + labels.sort().join("; ") + "\nSHA-256 (normalized text): " + hash + " ---\n" + text + "\n"
  ).join("\n");
const output = join(root, "licenses");
writeFileSync(join(root, "apps/web/public/licenses/android-embedded.txt"), noticeText);
writeFileSync(join(output, "native-artifact-inventory.json"), JSON.stringify({
  noticeSha256: sum(noticeText), artifacts,
}, null, 2) + "\n");
console.log("Reviewed " + artifacts.length + " archives, " + artifacts.reduce((n, a) => n + a.notices.length, 0) + " embedded notice entries, " + texts.size + " unique texts.");
