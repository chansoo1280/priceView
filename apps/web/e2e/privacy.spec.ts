import { expect, test } from "./fixtures";

const variants = [
  { prefix: "", lang: "ko", settings: "설정", policy: "개인정보처리방침", location: "위치 정보", retention: "보관 및 삭제", contact: "개인정보 문의" },
  { prefix: "/en", lang: "en", settings: "Settings", policy: "Privacy Policy", policyLink: "Privacy policy", location: "Location information", retention: "Retention, deletion", contact: "Privacy contact" },
  { prefix: "/ja", lang: "ja", settings: "設定", policy: "プライバシーポリシー", location: "位置情報", retention: "保存・削除", contact: "個人情報のお問い合わせ" },
] as const;

for (const v of variants) {
  test(`${v.lang}: Google Play identity and privacy disclosures are accessible through Settings`, async ({ page }) => {
    await page.goto(v.prefix + "/mapo");
    await page.getByRole("link", { name: v.settings, exact: true }).click();
    await page.getByRole("link", { name: "policyLink" in v ? v.policyLink : v.policy, exact: true }).click();
    await expect(page).toHaveURL(v.prefix + "/privacy");
    await expect(page.getByRole("heading", { level: 1, name: v.policy })).toBeVisible();
    const main = page.getByRole("main");
    await expect(main).toHaveAttribute("lang", v.lang);
    await expect(main.getByText(v.lang === "ko" ? "알고싶은 서울물가" : v.lang === "en" ? "알고싶은 서울물가 (Seoul Prices)" : "알고싶은 서울물가 (ソウル物価)", { exact: true })).toBeVisible();
    await expect(main.getByText("io.github.chansoo1280.priceview", { exact: true })).toBeVisible();
    await expect(main.getByRole("link", { name: "chansoo Kim", exact: true })).toHaveAttribute("href", "https://play.google.com/store/apps/developer?id=chansoo+Kim");
    await expect(main.getByRole("link", { name: "chansoo1280@gmail.com", exact: true })).toHaveCount(2);
    for (const link of await main.getByRole("link", { name: "chansoo1280@gmail.com", exact: true }).all()) {
      await expect(link).toHaveAttribute("href", "mailto:chansoo1280@gmail.com");
    }
    await expect(main.getByRole("heading", { level: 2 })).toHaveCount(9);
    for (const name of [v.location, v.retention, v.contact]) {
      await expect(main.getByRole("heading", { level: 2, name: new RegExp(name) })).toBeVisible();
    }
    await expect(main).toContainText("Vercel");
    await expect(main).toContainText("IP");
    await expect(main).toContainText("HTTPS");
    if (v.lang === "en") await expect(main.getByText("the Korean version prevails")).toBeVisible();
    if (v.lang === "ja") await expect(main.getByText("韓国語版が優先されます")).toBeVisible();
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    const developer = main.getByRole("link", { name: "chansoo Kim", exact: true });
    await developer.focus();
    await expect(developer).toBeFocused();
    await expect(developer).toHaveAttribute("rel", "noopener noreferrer");
    await expect(page).toHaveTitle(new RegExp("알고싶은 서울물가"));
    await page.goBack();
    await expect(page).toHaveURL(v.prefix + "/settings");
  });
}
