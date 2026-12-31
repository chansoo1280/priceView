// Regenerate reviewed runtime inventory and verbatim notice files after dependency changes.
// Requires the workspace's frozen-lockfile install. Network only for missing platform package metadata.
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

export const root = dirname(dirname(fileURLToPath(import.meta.url)));
const publicDir = join(root, "apps/web/public/licenses");
const read = path => readFileSync(path, "utf8").replace(/\r\n/g, "\n").trim();
const noticePattern = /^(LICENSE|LICENCE|NOTICE|COPYING|COPYRIGHT(?:NOTICE)?|THIRD[- ]?PARTY[- ]?NOTICES)([._ -].*|$)/i;
const sorted = values => [...values].sort((a, b) => a.localeCompare(b, "en"));

export function runtimeInventory() {
  const projects = JSON.parse(execSync("pnpm -r list --lockfile-only --prod --depth 100 --json", {
    cwd: root, encoding: "utf8", maxBuffer: 30 * 1024 * 1024,
  }));
  const entries = new Map();
  function visit(node, owner) {
    for (const [name, pkg] of Object.entries({ ...node.dependencies, ...node.optionalDependencies })) {
      const realName = pkg.from || name;
      if (!realName.startsWith("@priceview/") && !pkg.version?.startsWith("link:")) {
        if (!pkg.version) throw new Error("Missing locked version for " + realName);
        const id = realName + "@" + pkg.version;
        if (!entries.has(id)) entries.set(id, { name: realName, version: pkg.version, owners: new Set() });
        entries.get(id).owners.add(owner);
      }
      visit(pkg, owner);
    }
  }
  for (const project of projects) visit(project, project.name);
  return sorted(entries.keys()).map(id => {
    const { name, version, owners } = entries.get(id);
    return { name, version, owners: sorted(owners) };
  });
}

// These are native/server-side optional modules or actual build/test tools pulled in via peer edges.
// Listing them does not claim their binaries are distributed to browser/Android users.
export function classify({ name, owners }) {
  if (owners.includes("@priceview/android") && owners.every(owner => owner === "@priceview/android" || owner === "@priceview/ios")) return "android";
  if (owners.length === 1 && owners[0] === "@priceview/ios") return "ios";
  if (!owners.includes("@priceview/web") ||
    /^(?:@img\/|@next\/(?:swc-|safe-image-optimization)|@parcel\/watcher|@emnapi\/|@playwright\/|@types\/)/.test(name) ||
    /^(?:sharp|sass|playwright|playwright-core|drizzle-orm|server-only|client-only|@neondatabase\/serverless|@next\/env|caniuse-lite|baseline-browser-mapping|chokidar|readdirp|detect-libc|node-addon-api|undici-types|csstype|picomatch|picocolors|is-glob|is-extglob|postcss|source-map-js|nanoid)$/.test(name)) return "server-build";
  return "web-runtime";
}

export function installedPackages() {
  const store = join(root, "node_modules/.pnpm");
  const installed = new Map();
  for (const dir of readdirSync(store)) {
    const name = /^(@[^+]+\+[^@]+|[^@]+)@/.exec(dir)?.[1]?.replace("+", "/");
    if (!name) continue;
    const base = join(store, dir, "node_modules", name);
    if (!existsSync(join(base, "package.json"))) continue;
    const pkg = JSON.parse(read(join(base, "package.json")));
    installed.set(pkg.name + "@" + pkg.version, { base, license: pkg.license });
  }
  return installed;
}

export function noticeFiles(base) {
  return sorted(readdirSync(base)).filter(name => noticePattern.test(name)).map(name => ({
    name, text: read(join(base, name)),
  }));
}

function appendText(map, label, text) {
  if (!text.trim()) throw new Error("Empty notice for " + label);
  if (!map.has(text)) map.set(text, []);
  map.get(text).push(label);
}

function renderNotices(map) {
  return [...map].map(([text, labels]) => "\n--- " + sorted(labels).join(", ") + " ---\n" + text + "\n").join("\n");
}

async function packageMetadata(entry, installed) {
  const id = entry.name + "@" + entry.version;
  const local = installed.get(id);
  if (local?.license) return local;
  // pnpm lists optional OS/CPU variants even when they are not installed on this computer.
  const url = "https://registry.npmjs.org/" + encodeURIComponent(entry.name) + "/" + encodeURIComponent(entry.version);
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(id + ": npm registry " + response.status);
  const pkg = await response.json();
  if (typeof pkg.license !== "string") throw new Error("Review missing license for " + id);
  return { ...local, license: pkg.license };
}

async function generate() {
  mkdirSync(publicDir, { recursive: true });
  const installed = installedPackages();
  const list = runtimeInventory();
  const entries = [];
  const actual = { "web-runtime": new Map(), android: new Map(), ios: new Map() };
  const registry = [];
  for (const entry of list) {
    const metadata = await packageMetadata(entry, installed);
    if (typeof metadata.license !== "string") throw new Error("Review missing license for " + entry.name);
    // Strong copyleft is not automatically approved. LGPL and MPL are distinct.
    if (/(?:^|[ (])A?GPL-[23]/i.test(metadata.license)) throw new Error("Review strong copyleft: " + entry.name);
    const group = classify(entry);
    const id = entry.name + "@" + entry.version;
    entries.push({ ...entry, license: metadata.license, group });
    if (group === "server-build") {
      registry.push(id + " — " + metadata.license + " — https://www.npmjs.com/package/" + entry.name + "/v/" + entry.version);
      continue;
    }
    if (!metadata.base) throw new Error("Install distribution dependency before generating notices: " + id);
    const files = noticeFiles(metadata.base);
    if (!files.length) throw new Error("Review missing distribution license text: " + id);
    for (const file of files) {
      appendText(actual[group], id + "/" + file.name, file.text);
      if (entry.owners.includes("@priceview/ios") && group !== "ios") appendText(actual.ios, id + "/" + file.name, file.text);
    }
    // Next ships some bundled modules; their notices are not separate lockfile entries.
    if (entry.name === "next") {
      const compiled = join(metadata.base, "dist/compiled");
      function walk(dir) {
        for (const child of readdirSync(dir, { withFileTypes: true })) {
          const path = join(dir, child.name);
          if (child.isDirectory()) walk(path);
          else if (noticePattern.test(child.name)) appendText(actual[group], id + "/" + relative(metadata.base, path).replaceAll("\\", "/"), read(path));
        }
      }
      walk(compiled);
    }
  }
  const manual = join(root, "licenses");
  const apache = read(join(manual, "Apache-2.0.txt"));
  const own = read(join(root, "LICENSE"));
  const microsoft = read(join(root, "apps/web/public/icons/groups/LICENSE.txt"));
  const assets = [
    "priceView — MIT License\n" + own,
    microsoft,
    "Seoul administrative boundaries — southkorea/seoul-maps (KOSTAT 2013, contributors: Lucy Park)\nhttps://github.com/southkorea/seoul-maps\nModified by priceView: topology-preserving 10 m simplification, retained district name and rounded coordinates.\n" + apache,
  ].join("\n\n---\n\n");
  const geoNotice = "Seoul administrative boundaries — southkorea/seoul-maps (KOSTAT 2013, contributors: Lucy Park)\nhttps://github.com/southkorea/seoul-maps\nModified by priceView: topology-preserving 10 m simplification, retained district name and rounded coordinates.\n\n" + apache + "\n";
  writeFileSync(join(root, "apps/web/public/geo/LICENSE.txt"), geoNotice);
  const native = read(join(manual, "android-components.txt"));
  const nativeInventory = JSON.parse(read(join(manual, "native-inventory.json")));
  const nativeList = nativeInventory.map(({id, license, official}) => id + " — " + license + " — " + official).join("\n");
  const nativeTexts = read(join(manual, "ionic-geolocation-MIT.txt")) + "\n\n" +
    read(join(manual, "ionic-native-islands-MIT.txt")) + "\n\n" + apache;
  const android = "Android app — runtime component notices\nAdditional full embedded third-party license texts from resolved AAR/JAR archives are in android-embedded.txt (including Google Play SDK libraries).\n" + native + "\n\nResolved release runtime Maven graph (including metadata/BOM entries):\n" + nativeList + "\n\n" + nativeTexts +
    renderNotices(actual.android) + "\n\n" + own + "\n\n" + microsoft;
  const ios = "iOS development app — native dependencies\nSwiftPM ion-ios-geolocation 3.0.0 (MIT), https://github.com/ionic-team/ion-ios-geolocation/tree/3.0.0\n" +
    read(join(manual, "ionic-ios-geolocation-MIT.txt")) + "\n\n" + renderNotices(actual.ios) + "\n\n" + own + "\n\n" + microsoft;
  const web = "Web runtime and bundled framework notices\nSwagger UI 5.36.0 (Apache-2.0) is loaded from jsDelivr, not re-distributed as a repository asset.\n" + apache + renderNotices(actual["web-runtime"]);
  const serverBuild = "Server/build dependencies (including conditional OS/CPU packages and optional peers). These are not distributed as browser or Android application code.\n" +
    "Next.js uses sharp 0.35.6; prebuilt libvips packages have LGPL-3.0-or-later terms. Hosting alone is not a distribution of libvips; if shipping a server binary/container, comply with corresponding LGPL notices/source and relinking conditions.\n" +
    "https://github.com/lovell/sharp-libvips\nhttps://www.gnu.org/licenses/lgpl-3.0.html\n\n" +
    registry.join("\n") + "\n\n" + read(join(manual, "LGPL-3.0.txt")) + "\n\n" + read(join(manual, "GPL-3.0.txt")) + "\n";
  for (const [name, content] of Object.entries({ "app-assets": assets, "web-runtime": web, android, ios, "server-build": serverBuild })) {
    writeFileSync(join(publicDir, name + ".txt"), content.trim() + "\n");
  }
  writeFileSync(join(publicDir, "inventory.json"), JSON.stringify(entries, null, 2) + "\n");
  console.log("Reviewed production lockfile inventory: " + entries.length + " package versions");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await generate();
