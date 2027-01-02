import { mkdirSync, writeFileSync } from "node:fs";
import { captureFixedVariants } from "./variant-capture";
import { createVariantStateRecorder } from "./variant-capture-store";
import { scrollPlan,geometryAnchor,assertScrollGeometry } from "./scroll-segment-plan.mjs";
import type { Observation } from "./stable-frame";
import { trackVisualNetwork,nextRenderBoundary,observeVisualFrame,preserveStabilityFailure } from "./frame-readiness";
import { dirname, resolve } from "node:path";
import type { Page } from "@playwright/test";
import { CATEGORIES, DISTRICTS, MARKET_TYPES } from "@priceview/shared/districts";
import { expect, test } from "../e2e/fixtures";
import { ko } from "../src/shared/i18n/dictionaries/ko";
import { en } from "../src/shared/i18n/dictionaries/en";
import { ja } from "../src/shared/i18n/dictionaries/ja";

const profiles = [
  { lang: "ko", locale: "ko-KR", t: ko, potato: "감자·고구마", offline: "인터넷에 연결되어 있지 않아요" },
  { lang: "en", locale: "en-US", t: en, potato: "Potato, Sweet potato", offline: "You're not connected to the internet" },
  { lang: "ja", locale: "ja-JP", t: ja, potato: "じゃがいも・さつまいも", offline: "インターネットに接続されていません" },
] as const;
const phase = process.env.VISUAL_PHASE!;
const artifacts = process.env.VISUAL_ARTIFACTS!;

test.beforeEach(async ({ page, baseURL }) => {
  trackVisualNetwork(page);
  // Both checkouts use the same local origin per run. External content must not
  // make the screenshots nondeterministic or contact a production system.
  const origin = new URL(baseURL!).origin;
  const blocked: string[] = [];
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || ["data:", "blob:"].includes(url.protocol)) return route.continue();
    blocked.push(url.origin);
    return route.abort();
  });
  // Record after each journey, without ignoring console/page/runtime failures.
  Object.assign(page, { visualBlocked: blocked });
  await page.clock.setFixedTime(new Date("2027-01-01T00:00:00Z"));
});
test.afterEach(async ({ page }) => {
  expect((page as Page & { visualBlocked: string[] }).visualBlocked, "unexpected external network").toEqual([]);
});

async function capture(page: Page, name: string, fullPage = true, expectedTab?:string) {
  // A selected tab is announced before its horizontal track necessarily settles.
  // Read actual rendered geometry rather than masking the panel or changing CSS.
  const panel = page.getByRole("tabpanel");
  if (await panel.count() === 1) {
    await expect.poll(() => panel.evaluate(el => {
      const track = el.parentElement!;
      return Math.abs(el.getBoundingClientRect().left - track.getBoundingClientRect().left) < 1 &&
        Math.abs(track.clientHeight - (el as HTMLElement).offsetHeight) < 2;
    }), { message: "category panel is aligned and has its own height" }).toBe(true);
  }
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].filter(img => img.getClientRects().length && img.getAttribute("src")).map(img => img.decode()));
  });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), {
    message: "no horizontal page overflow at " + name,
  }).toBe(true);
  // First fixed sample is the legacy representative, never selected by a comparison result.
  const screenshot = name + ".png";
  const recorder=createVariantStateRecorder(artifacts,phase,test.info().project.name,name);
  const doCohort=async(key:string,expected?:{plan:ReturnType<typeof scrollPlan>;offset:number;anchor:string})=>{
    recorder.begin(key);
    return captureFixedVariants({
      settle:()=>nextRenderBoundary(page),observe:()=>observeVisualFrame(page),
      capture:timeout=>page.screenshot({fullPage:false,animations:"disabled",caret:"hide",scale:"css",timeout}),
      onReadiness:sample=>recorder.readiness(sample),
      onSample:sample=>{recorder.observe(sample);if(expected){assertScrollGeometry(sample.before.details,expected.plan,expected.offset,expected.anchor);assertScrollGeometry(sample.after.details,expected.plan,expected.offset,expected.anchor);}},
      onFailure:(samples,reason)=>preserveStabilityFailure(artifacts,test.info().project.name,name+"-"+key,samples,reason),
    });
  };
  const variants=await doCohort("initial"),first=variants[0]!,original=first.before;
  const d=original.details as {viewport:number[];document:number[]};
  const plan=scrollPlan(d.viewport[0],d.viewport[1],d.document[0],d.document[1]),initialOffset=d.document[3]!,anchor=geometryAnchor(original.details);
  assertScrollGeometry(original.details,plan,initialOffset,anchor);
  const frame=first.frame;
  let restored:Observation|undefined;
  const jump=async(offset:number)=>{
    await page.evaluate(y=>window.scrollTo({top:y,behavior:"instant" as ScrollBehavior}),offset);
    await expect.poll(()=>page.evaluate(()=>window.scrollY),{message:"exact actual vertical scroll offset"}).toBe(offset);
  };
  try{
    for(const offset of plan.offsets){
      if(offset===initialOffset)continue;
      await jump(offset);
      await doCohort("y-"+offset,{plan,offset,anchor});
    }
  }finally{
    await jump(initialOffset);
    const start=performance.now();
    for(let i=0;i<20&&performance.now()-start<5000;i++){
      await nextRenderBoundary(page);
      const o=await observeVisualFrame(page);
      if(o.ready&&o.fingerprint===original.fingerprint){restored=o;break;}
      await new Promise(r=>setTimeout(r,100));
    }
    if(!restored)throw Error("Original scroll state was not restored");
  }
  recorder.finish({...plan,initialOffset,anchor},restored);
  if (phase === "head") {
    const path = resolve(artifacts, "actual", test.info().project.name, screenshot);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, frame);
  }
  expect.soft(frame).toMatchSnapshot(screenshot, { maxDiffPixels: 0, threshold: 0.04 });
  if(expectedTab!==undefined) {
    const tab=page.getByRole("tab",{name:expectedTab,exact:true});
    const selected=await tab.getAttribute("aria-selected");
    expect.soft(selected,`Semantic tab defect: ${phase} ${name} expected ${expectedTab}; capture retained unchanged`).toBe("true");
  }
}

function localName(lang: "ko" | "en" | "ja", row: { name: string; nameEn: string; nameJa: string }) {
  return lang === "en" ? row.nameEn : lang === "ja" ? row.nameJa : row.name;
}
async function top(page: Page) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior }));
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
}

for (const { lang, locale, t, potato, offline } of profiles) {
  const prefix = lang === "ko" ? "" : "/" + lang;
  const mapo = localName(lang, DISTRICTS.find(d => d.slug === "mapo")!);
  const seoul = localName(lang, DISTRICTS[0]!);
  const categories = CATEGORIES.map(c => localName(lang, c));
  const markets = MARKET_TYPES.map(m => localName(lang, m));
  const snap = (page: Page, state: string, fullPage = true) => capture(page, lang + "-" + state, fullPage, ["intro-to-home","home-mapo","home-seoul"].includes(state)?categories[0]:undefined);

  test.describe(lang, () => {
    test.use({ locale });
    test("onboarding: three cards, outside Seoul, denied location, selected district", async ({ page, context }) => {
      await page.goto(prefix || "/");
      for (let i = 0; i < 3; i++) {
        await expect(page.getByRole("heading", { name: t.intro.cards[i]!.title })).toBeVisible();
        await snap(page, "intro-" + (i + 1), false);
        if (i < 2) await page.getByRole("button", { name: t.intro.next, exact: true }).click();
      }
      await context.grantPermissions(["geolocation"]);
      await context.setGeolocation({ latitude: 35.1796, longitude: 129.0756 });
      await page.getByRole("button", { name: t.district.locate, exact: true }).click();
      await expect(page.getByRole("status")).toHaveText(t.district.errors.outside);
      await snap(page, "intro-location-outside", false);
      await context.clearPermissions();
      await page.getByRole("button", { name: t.district.locate, exact: true }).click();
      await expect(page.getByRole("status")).toHaveText(t.district.errors.denied);
      await snap(page, "intro-location-denied", false);
      await page.getByRole("combobox", { name: t.district.pick }).selectOption({ label: mapo });
      await page.getByRole("button", { name: t.intro.start, exact: true }).click();
      await expect(page).toHaveURL(prefix + "/mapo");
      await expect(page.getByRole("heading", { name: t.home.title })).toBeVisible();
      await snap(page, "intro-to-home", false);
    });

    test("home: district, all categories, scroll, search, trends, offline", async ({ page, context }) => {
      await page.goto(prefix + "/mapo");
      await expect(page.getByRole("heading", { name: t.home.title })).toBeVisible();
      const region = page.getByRole("region", { name: t.home.categories });
      const district = page.getByRole("combobox", { name: t.district.select });
      await expect(district).toHaveValue("mapo");
      await snap(page, "home-mapo");
      await district.selectOption({ label: seoul });
      await expect(page).toHaveURL(prefix + "/seoul");
      await expect(district).toHaveValue("seoul");
      await snap(page, "home-seoul");
      await district.selectOption({ label: mapo });
      await expect(page).toHaveURL(prefix + "/mapo");
      for (const [index, category] of categories.entries()) {
        const tab = region.getByRole("tab", { name: category, exact: true });
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        await expect(region.getByRole("tabpanel")).toHaveAccessibleName(category);
        await top(page);
        await snap(page, "home-category-" + index, false);
      }
      const favorite = region.getByRole("tab", { name: t.home.favorites, exact: true });
      await favorite.click();
      await expect(page.getByText(t.home.favoritesEmpty, { exact: true })).toBeVisible();
      await snap(page, "home-favorites-empty");
      await region.getByRole("tab", { name: categories[0], exact: true }).click();
      await region.getByRole("link").last().scrollIntoViewIfNeeded();
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
      await snap(page, "home-scrolled-sticky", false);
      await top(page);
      const search = page.getByRole("searchbox", { name: t.home.searchLabel });
      await search.fill("고구마");
      await expect(page.getByRole("search").getByRole("link").first()).toBeVisible();
      await snap(page, "home-search-match", false);
      await search.fill("zz-no-item-009");
      await expect(page.getByText(t.home.searchEmpty, { exact: true })).toBeVisible();
      await snap(page, "home-search-empty", false);
      await search.press("Escape");
      await search.fill("");
      await page.getByRole("button", { name: t.home.trends }).click();
      const trends = page.getByRole("dialog", { name: t.home.trends });
      await expect(trends).toBeVisible();
      await snap(page, "home-trends", false);
      await trends.getByRole("button", { name: t.common.close }).click();
      await expect(trends).toBeHidden();
      await top(page);
      await context.setOffline(true);
      await expect(page.getByRole("alert").filter({ hasText: t.native.offline })).toBeVisible();
      await snap(page, "home-offline-banner", false);
      await context.setOffline(false);
      await expect(page.getByRole("alert").filter({ hasText: t.native.offline })).toBeHidden();
    });

    test("item and district comparison: all market types, chart and favorite", async ({ page }) => {
      await page.goto(prefix + "/mapo");
      await page.getByRole("region", { name: t.home.categories }).getByRole("link", { name: potato, exact: true }).click();
      await expect(page).toHaveURL(prefix + "/mapo/potato");
      await expect(page.getByRole("heading", { name: potato, level: 1 })).toBeVisible();
      const tabs = page.getByRole("tablist", { name: t.group.marketTypes });
      for (const [index, market] of markets.entries()) {
        await tabs.getByRole("tab", { name: market, exact: true }).click();
        await expect(tabs.getByRole("tab", { name: market, exact: true })).toHaveAttribute("aria-selected", "true");
        await top(page);
        await snap(page, "group-market-" + index);
      }
      await tabs.getByRole("tab", { name: markets[0], exact: true }).click();
      const toggle = page.getByRole("article").first().getByRole("button");
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(page.locator("svg.recharts-surface").first()).toBeVisible();
      await top(page);
      await snap(page, "group-chart-open");
      await toggle.click();
      await page.getByRole("button", { name: t.group.favoriteAdd }).click();
      await expect(page.getByRole("button", { name: t.group.favoriteRemove })).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("link", { name: t.common.backHome }).click();
      const region = page.getByRole("region", { name: t.home.categories });
      await region.getByRole("tab", { name: t.home.favorites, exact: true }).click();
      await expect(region.getByRole("link", { name: potato, exact: true })).toBeVisible();
      await top(page);
      await snap(page, "home-favorite-saved");
      await region.getByRole("link", { name: potato, exact: true }).click();
      await page.getByRole("link", { name: t.group.byDistrict }).first().click();
      await expect(page.getByRole("region", { name: t.itemDistricts.title })).toBeVisible();
      const comparison = page.getByRole("region", { name: t.itemDistricts.title });
      await expect(comparison.getByRole("rowheader")).toHaveCount(25);
      for (const [index, market] of markets.entries()) {
        const tab = page.getByRole("tablist", { name: t.group.marketTypes }).getByRole("tab", { name: market, exact: true });
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
        await top(page);
        await snap(page, "districts-market-" + index);
      }
      await comparison.getByRole("rowheader").last().scrollIntoViewIfNeeded();
      await snap(page, "districts-scrolled", false);
      await comparison.getByRole("link", { name: new RegExp("^" + seoul) }).first().click();
      await expect(page).toHaveURL(prefix + "/seoul/potato");
      await expect(page.getByRole("heading", { name: potato, level: 1 })).toBeVisible();
      await top(page);
      await snap(page, "group-seoul");
    });

    test("settings, credits, assistant, privacy, guide, license pages", async ({ page, context }) => {
      await page.goto(prefix + "/mapo");
      await page.getByRole("link", { name: t.settings.title }).click();
      await expect(page.getByRole("heading", { name: t.settings.title, level: 1 })).toBeVisible();
      await snap(page, "settings");
      await page.getByRole("button", { name: t.settings.credits }).click();
      const credits = page.getByRole("dialog", { name: t.settings.credits });
      await expect(credits).toBeVisible();
      await snap(page, "settings-credits", false);
      await credits.getByRole("button", { name: t.common.ok }).click();
      await page.getByRole("button", { name: t.ai.title }).click();
      const assistant = page.getByRole("dialog", { name: t.ai.title });
      await expect(assistant).toBeVisible();
      await snap(page, "settings-assistant", false);
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      await assistant.getByRole("button", { name: t.ai.copy, exact: true }).click();
      await expect(assistant.getByRole("status")).toHaveText(t.ai.copiedStatus);
      await snap(page, "settings-assistant-copied", false);
      await assistant.getByRole("button", { name: t.common.ok }).click();
      await page.getByRole("link", { name: t.settings.privacy }).click();
      await expect(page.getByRole("heading", { name: t.settings.privacy, level: 1 })).toBeVisible();
      await snap(page, "privacy");
      await page.getByRole("button", { name: t.common.back }).click();
      await expect(page).toHaveURL(prefix + "/settings");
      await page.getByRole("link", { name: t.settings.intro }).click();
      for (let i = 0; i < 3; i++) {
        await expect(page.getByRole("heading", { name: t.intro.cards[i]!.title })).toBeVisible();
        await snap(page, "settings-intro-" + (i + 1), false);
        if (i < 2) await page.getByRole("button", { name: t.intro.next, exact: true }).click();
      }
      await page.getByRole("button", { name: t.intro.prev, exact: true }).click();
      await page.getByRole("button", { name: t.intro.skip, exact: true }).click();
      await expect(page).toHaveURL(prefix + "/settings");
      await page.getByRole("link", { name: t.settings.licenses }).click();
      await expect(page.getByRole("heading", { name: t.settings.licenses, level: 1 })).toBeVisible();
      await snap(page, "licenses");
      await page.getByText(t.licenses.appAssets, { exact: true }).click();
      await expect(page.getByText(/Copyright \(c\) Microsoft Corporation/).first()).toBeVisible();
      await snap(page, "licenses-expanded", false);
    });

    test("not found and standalone offline screen", async ({ page, context }) => {
      const response = await page.goto(prefix + "/not-a-valid-district");
      expect(response?.status()).toBe(404);
      await expect(page.getByText("404", { exact: true }).first()).toBeVisible();
      await snap(page, "not-found", false);
      await page.goto("/offline.html");
      await expect(page.getByRole("heading", { name: offline })).toBeVisible();
      await snap(page, "offline-standalone", false);
      // No retry is sent to its configured deployed HOME; offline prevents it.
      await context.setOffline(true);
      await page.getByRole("button", { name: /다시 시도|Try again|再試行|もう一度/ }).first().click();
      const stillOffline = { ko: "아직 연결되지 않았어요", en: "Still not connected", ja: "まだ接続されていません" }[lang];
      await expect(page.getByText(stillOffline, { exact: true })).toBeVisible();
      await snap(page, "offline-still-disconnected", false);
      await context.setOffline(false);
    });
  });
}

// Native-like web surface only: simulate the bridge without claiming OS UI coverage.
for (const scenario of ["optional", "required", "ready", "ios"] as const) {
  test("native-web settings " + scenario, async ({ page }) => {
    await page.addInitScript(scenario => {
      localStorage.setItem("pv.lang", "ko");
      localStorage.setItem("pv.district", "mapo");
      const listen = async () => ({ remove: async () => {} });
      const App = { addListener: listen, getInfo: async () => ({ version: "1.0.2", build: "3" }) };
      const PlayUpdate = {
        addListener: listen,
        check: async () => ({ code: 5, flexible: true, immediate: true, ready: scenario === "ready" }),
      };
      Object.assign(window, { Capacitor: {
        isNativePlatform: () => true, getPlatform: () => scenario === "ios" ? "ios" : "android",
        Plugins: { App, PlayUpdate: scenario === "ios" ? undefined : PlayUpdate },
      } });
    }, scenario);
    await page.route("**/api/app-policy/android", route => route.fulfill({
      json: { schemaVersion: 1, minimumVersionCode: scenario === "optional" ? 3 : 4,
        latestVersionCode: 5, latestVersionName: "1.0.4", mode: "enforce" },
    }));
    await page.goto("/settings");
    await expect(page.getByText("1.0.2", { exact: true })).toBeVisible();
    if (scenario === "ios") await expect(page.getByRole("button", { name: ko.settings.checkUpdate })).toHaveCount(0);
    else await expect(page.getByRole("dialog")).toBeVisible();
    await capture(page, "ko-native-web-" + scenario, false);
  });
}
