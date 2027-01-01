import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { prepareWebAssets } from "../apps/android/scripts/prepare-www.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = path => readFileSync(join(root, path), "utf8");
const publicDir = "apps/web/public/licenses";
const own = read("LICENSE").trim();
const microsoft = read("apps/web/public/icons/groups/LICENSE.txt").trim();
const norm = s => s.replace(/\r\n/g, "\n");

test("배포 웹 공지에 자체 MIT, 지도 Apache-2.0 전문, Fluent Emoji MIT 전문이 보존된다", () => {
  const text = norm(read(publicDir + "/app-assets.txt"));
  assert.ok(text.includes(norm(own)));
  assert.ok(text.includes(norm(microsoft)));
  assert.match(text, /Apache License\s+Version 2.0, January 2004/);
  assert.match(text, /END OF TERMS AND CONDITIONS/);
  assert.match(text, /southkorea\/seoul-maps/);
  assert.match(text, /10 m simplification/);
  const geoNotice = norm(read("apps/web/public/geo/LICENSE.txt"));
  assert.match(geoNotice, /END OF TERMS AND CONDITIONS/);
  assert.match(geoNotice, /10 m simplification/);
  assert.match(JSON.parse(read("apps/web/public/geo/seoul-districts.json")).source, /10 m simplification/);
});

test("Android 배포 준비 결과는 실제 오프라인 페이지에 MIT·Android 전문을 포함한다", () => {
  const temp = mkdtempSync(join(tmpdir(), "priceview-license-test-"));
  try {
    prepareWebAssets(temp);
    const page = readFileSync(join(temp, "offline.html"), "utf8");
    assert.match(page, /Copyright \(c\) Microsoft Corporation/);
    assert.match(page, /Permission is hereby granted/);
    assert.match(page, /Capacitor/);
    assert.match(page, /iongeolocation-android/);
    assert.match(page, /Apache License/);
    assert.match(page, /Google Play Core/);
    const escaped = read(publicDir + "/android.txt").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    assert.ok(page.includes(escaped), "The entire Android notice must be shipped inline.");
    assert.equal(readFileSync(join(temp, "licenses", "android.txt"), "utf8"), read(publicDir + "/android.txt"));
    assert.equal(readFileSync(join(temp, "index.html"), "utf8"), page);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test("공개 웹 오프라인 페이지에도 Microsoft 저작권과 허가문이 들어 있다", () => {
  const page = read("apps/web/public/offline.html");
  assert.match(page, /Copyright \(c\) Microsoft Corporation/);
  assert.match(page, /Permission is hereby granted/);
  assert.match(page, /id="offlineLicenses"/);
});

test("설정에 별도 한국어·영어·일본어 라이선스 페이지 경로와 KOSIS 작성기관을 제공한다", () => {
  for (const [lang, prefix, agency] of [
    ["ko", "(ko)", "국가데이터처"],
    ["en", "en", "Ministry of Data and Statistics"],
    ["ja", "ja", "韓国国家データ処"]
  ]) {
    assert.ok(existsSync(join(root, "apps/web/app", prefix, "settings/licenses/page.tsx")));
    assert.ok(read("apps/web/src/shared/i18n/dictionaries/" + lang + ".ts").includes(agency));
  }
  assert.match(read("apps/web/src/pages/settings/ui/SettingsPage.tsx"), /\/settings\/licenses/);
});

import { createHash } from "node:crypto";

test("Google SDK AAR 내 내장 제3자 고지 전문이 공개 및 오프라인 배포물에 포함된다", () => {
  const manifest = JSON.parse(read("licenses/native-artifact-inventory.json"));
  const embedded = read(publicDir + "/android-embedded.txt");
  assert.equal(createHash("sha256").update(norm(embedded)).digest("hex"), manifest.noticeSha256);
  const google = manifest.artifacts.filter(a => a.id.startsWith("com.google.android."));
  assert.equal(google.length, 6);
  for (const artifact of google) {
    const licenses = artifact.notices.filter(n => n.path.includes("third_party_licenses.txt"));
    assert.ok(licenses.length > 0, artifact.id);
    for (const license of licenses) assert.ok(embedded.includes(license.sha256), artifact.id + "/" + license.label);
  }
  assert.match(embedded, /Copyright \(c\) 2008 Kohsuke Kawaguchi and codehaus.org/);
  assert.match(embedded, /Checker Framework Annotations/);
  const temp = mkdtempSync(join(tmpdir(), "priceview-native-license-test-"));
  try {
    prepareWebAssets(temp);
    assert.equal(readFileSync(join(temp, "licenses/android-embedded.txt"), "utf8"), embedded);
    const page = readFileSync(join(temp, "offline.html"), "utf8");
    const escaped = embedded.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    assert.ok(page.includes(escaped), "All embedded Google and native texts must be in offline page.");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});


test("fixed Android release origins: stable unchanged, public testing isolated, overrides refused", () => {
  const temp = mkdtempSync(join(tmpdir(), "priceview-channel-test-"));
  const oldChannel = process.env.PRICEVIEW_RELEASE_CHANNEL, oldOverride = process.env.PRICEVIEW_WEB_URL;
  const set = (key, value) => value === undefined ? delete process.env[key] : process.env[key] = value;
  try {
    delete process.env.PRICEVIEW_WEB_URL;
    delete process.env.PRICEVIEW_RELEASE_CHANNEL;
    prepareWebAssets(temp);
    assert.match(readFileSync(join(temp, "offline.html"), "utf8"), /var HOME = "https:\/\/price-view\.vercel\.app";/);
    process.env.PRICEVIEW_RELEASE_CHANNEL = "open-testing";
    prepareWebAssets(temp);
    assert.match(readFileSync(join(temp, "offline.html"), "utf8"), /var HOME = "https:\/\/price-view-test\.vercel\.app";/);
    process.env.PRICEVIEW_WEB_URL = "https://example.com";
    assert.throws(() => prepareWebAssets(temp), /fixed test web origin/);
    process.env.PRICEVIEW_RELEASE_CHANNEL = "invalid";
    assert.throws(() => prepareWebAssets(temp), /Unknown release channel/);
  } finally {
    set("PRICEVIEW_RELEASE_CHANNEL", oldChannel); set("PRICEVIEW_WEB_URL", oldOverride);
    rmSync(temp, {recursive:true,force:true});
  }
});
