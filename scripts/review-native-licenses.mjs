// Review the exact Maven release runtime graph emitted by :app:printReleaseLicenseModules.
// This intentionally does not infer a license solely from a group prefix.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
if (!process.argv[2]) throw new Error("Pass the Gradle printReleaseLicenseModules report path.");
const report = readFileSync(resolve(process.argv[2]), "utf8");
const ids = [...new Set([...report.matchAll(/^LICENSE_MODULE (\S+)\s*$/gm)].map(m => m[1]))].sort();
if (ids.length === 0 || !report.includes("BUILD SUCCESSFUL")) throw new Error("No successful release graph report.");
const reviewed = new Map();
const decode = text => text.replaceAll("&amp;", "&").trim();
async function getPom(id, depth = 0, originSource = null) {
  if (depth > 5) throw new Error("Too many parent POM levels for " + id);
  const [group, artifact, version] = id.split(":");
  const repo = group.startsWith("androidx.") || group.startsWith("com.google.android.")
    ? "https://dl.google.com/dl/android/maven2"
    : "https://repo.maven.apache.org/maven2";
  const source = repo + "/" + group.replaceAll(".", "/") + "/" + artifact + "/" + version + "/" + artifact + "-" + version + ".pom";
  const http = await fetch(source, { signal: AbortSignal.timeout(15000) });
  if (!http.ok) throw new Error(id + " POM returned " + http.status);
  const XML = await http.text();
  const licenses = XML.match(/<licenses>([\s\S]+?)<\/licenses>/)?.[1];
  if (!licenses) {
    const parent = XML.match(/<parent>([\s\S]+?)<\/parent>/)?.[1];
    if (!parent) throw new Error("No license in POM or parent: " + id);
    const parentId = ["groupId", "artifactId", "version"].map(tag => parent.match(new RegExp("<" + tag + ">([^<]+)</" + tag + ">"))?.[1]).join(":");
    return getPom(parentId, depth + 1, originSource || source);
  }
  const declared = [...licenses.matchAll(/<license>([\s\S]+?)<\/license>/g)].map(m => ({
    name: decode(m[1].match(/<name>([^<]+)<\/name>/)?.[1] || ""),
    official: decode(m[1].match(/<url>([^<]+)<\/url>/)?.[1] || ""),
  }));
  if (!declared.length) throw new Error("Empty licenses block in " + id);
  return { source: originSource || source, licenseSource: source, declared };
}
async function one(id) {
  const [group, artifact] = id.split(":");
  const { source, licenseSource, declared } = await getPom(id);
  const normalized = declared.map(({name, official}) => {
    if (/Apache(?: Software)? License[, ]*(?:Version )?2(?:\.0)?|Apache-2\.0/i.test(name) || /apache\.org\/licenses\/LICENSE-2\.0/i.test(official)) return "Apache-2.0";
    if (group === "io.ionic.libs" && ["iongeolocation-android", "ionnativeislands-android"].includes(artifact) && /github\.com\/.+\/LICENSE/i.test(official)) return "MIT";
    if (name.includes("Play Core Software Development Kit Terms of Service")) return "Google Play Core SDK Terms of Service";
    if (name.includes("Android Software Development Kit License")) return "Android SDK License";
    if (/MIT License|^MIT$/i.test(name)) return "MIT";
    throw new Error("New license needs review: " + id + " (" + name + ", " + official + ")");
  });
  reviewed.set(id, { id, license: [...new Set(normalized)].join(" AND "), source, licenseSource, official: declared.map(d => d.official).join("; ") });
}

const queue = [...ids];
await Promise.all(Array.from({ length: 12 }, async () => {
  while (queue.length) await one(queue.shift());
}));
writeFileSync(join(root, "licenses/native-inventory.json"), JSON.stringify(ids.map(id => reviewed.get(id)), null, 2) + "\n");
console.log("Reviewed " + ids.length + " exact native graph modules via Maven POM");
