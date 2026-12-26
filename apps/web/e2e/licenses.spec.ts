import { expect, openDirect, test } from "./fixtures";

for (const [locale, menu, group, path, back, agency] of [
  ["ko", "오픈소스 라이선스", "앱 · 이미지 · 지도", "/settings", "뒤로", "국가데이터처"],
  ["en", "Open-source licenses", "App, images and map", "/en/settings", "Back", "Ministry of Data and Statistics"],
  ["ja", "オープンソースライセンス", "アプリ・画像・地図", "/ja/settings", "戻る", "韓国国家データ処"],
] as const) {
  test(`라이선스 전문: ${locale} 설정에서 열기·전문 읽기·복귀`, async ({ page }) => {
    await page.addInitScript(lang => localStorage.setItem("pv.lang", lang), locale);
    await page.goto(path);
    await expect(page.getByText(agency, { exact: true })).toBeVisible();
    const tiles = page.locator("section[aria-labelledby='settings-actions-heading'] li");
    await expect(tiles).toHaveCount(4);
    await page.getByRole("link", { name: menu }).click();
    await expect(page).toHaveURL(path + "/licenses");
    await expect(page.getByRole("heading", { name: menu, level: 1 })).toBeVisible();
    await page.getByText(group, { exact: true }).click();
    await expect(page.locator("details[open] pre")).toContainText("Copyright (c) Microsoft Corporation");
    await expect(page.locator("details[open] pre")).toContainText("END OF TERMS AND CONDITIONS");
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.getByRole("button", { name: back }).click();
    await expect(page).toHaveURL(path);
  });
}

test("공개 배포 경로에 지도·웹·Android 원문이 실제로 존재한다", async ({ request }) => {
  for (const [url, content] of [
    ["/geo/LICENSE.txt", /Apache License/],
    ["/licenses/web-runtime.txt", /react@19\.3\.1/],
    ["/licenses/android.txt", /iongeolocation-android/],
    ["/licenses/android-embedded.txt", /Copyright \(c\) 2008 Kohsuke Kawaguchi and codehaus.org/],
    ["/licenses/server-build.txt", /LGPL-3\.0-or-later/],
    ["/offline.html", /Permission is hereby granted/],
  ] as const) {
    const response = await request.get(url);
    expect(response.ok(), url).toBe(true);
    expect(await response.text()).toMatch(content);
  }
});


for (const [locale, path, back] of [
  ["ko", "/settings", "뒤로"], ["en", "/en/settings", "Back"], ["ja", "/ja/settings", "戻る"],
] as const) {
  test(`라이선스 직접 주소: ${locale} 뒤로는 설정으로 복귀`, async ({ page }) => {
    await page.addInitScript(lang => {
      localStorage.setItem("pv.lang", lang);
      localStorage.setItem("pv.district", "mapo");
    }, locale);
    await page.goto(path);
    const fresh = await openDirect(page, path + "/licenses");
    expect(await fresh.evaluate(() => window.history.length)).toBe(1);
    await fresh.getByRole("button", { name: back }).click();
    await expect(fresh).toHaveURL(path, { timeout: 15000 });
    await fresh.close();
  });
}

test("Google SDK 내장 라이선스 전문을 화면에서 실제 열어 읽는다", async ({ page }) => {
  await page.goto("/settings/licenses");
  await page.getByText("Android SDK 내장 라이선스 전문", { exact: true }).click();
  await expect(page.locator("details[open] pre")).toContainText("Copyright (c) 2008 Kohsuke Kawaguchi and codehaus.org");
  await expect(page.locator("details[open] pre")).toContainText("Checker Framework Annotations");
  await page.setViewportSize({ width: 320, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
