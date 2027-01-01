import assert from "node:assert/strict";
import { test } from "node:test";
import { POLICY_IDENTITY, PRIVACY_POLICY, PROVIDER_LINKS } from "./policy";

test("Google Play identity and public support contact are shared across all policy variants", () => {
  assert.deepEqual(POLICY_IDENTITY, {
    app: "알고싶은 서울물가", packageName: "io.github.chansoo1280.priceview",
    developer: "chansoo Kim", contact: "chansoo1280@gmail.com",
    developerProfile: "https://play.google.com/store/apps/developer?id=chansoo+Kim",
    privacyUrl: "https://price-view.vercel.app/privacy",
  });
  const all = Object.values(PRIVACY_POLICY);
  for (const policy of all) {
    assert.equal(policy.sections.length, 7);
    policy.sections.forEach((section, i) => {
      assert.ok(section.heading.startsWith((i + 1) + ". "));
      assert.ok(section.paragraphs.length >= 1 && section.paragraphs.every(Boolean));
    });
    assert.match(policy.contactHeading, /^8\. /);
    assert.match(policy.changesHeading, /^9\. /);
    assert.match(policy.intro, /알고싶은 서울물가/);
    assert.match(JSON.stringify(policy.sections), /Vercel/);
    assert.match(JSON.stringify(policy.sections), /Neon/);
    assert.match(JSON.stringify(policy.sections), /IP/);
    assert.match(JSON.stringify(policy.sections), /HTTPS/);
    assert.deepEqual(policy.sections.flatMap(s => "links" in s ? s.links.map(link => link.provider) : []), Object.keys(PROVIDER_LINKS));
  }
  assert.match(PRIVACY_POLICY.en.translation, /the Korean version prevails/);
  assert.match(PRIVACY_POLICY.ja.translation, /韓国語版が優先されます/);
  for (const url of Object.values(PROVIDER_LINKS)) assert.ok(new URL(url).protocol === "https:");
});
