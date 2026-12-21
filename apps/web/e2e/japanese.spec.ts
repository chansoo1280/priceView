import { expect, stored, test } from "./fixtures";

// Japanese screens (docs/specs/008-japanese-support): /ja addresses, first run on a Japanese
// device, the language select, prices as "1,200ウォン".

test.describe("Japanese device", () => {
  test.use({ locale: "ja-JP" });

  test("first run opens the Japanese intro and finishing it saves Japanese", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL("/ja");
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await expect(page.getByRole("heading", { name: "ソウルの生活必需品の価格をひと目で" })).toBeVisible();
    await page.getByRole("button", { name: "スキップ" }).click();
    await expect(page).toHaveURL("/ja/seoul");
    await expect(page.getByRole("heading", { name: "マイエリアの物価" })).toBeVisible();
    expect(await stored(page, "pv.lang")).toBe("ja");
  });
});

test("Japanese home: district names, links stay under /ja", async ({ page }) => {
  await page.goto("/ja/mapo");
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await expect(page).toHaveTitle("麻浦区の物価 · ソウル物価");
  await expect(page.getByRole("combobox", { name: "区を選ぶ" }).locator("option:checked")).toHaveText("麻浦区");
  await expect(page.getByRole("tab", { name: "野菜" })).toBeVisible();
  await expect(page.getByRole("link", { name: "設定" })).toHaveAttribute("href", "/ja/settings");
  const tiles = page.getByRole("region", { name: "カテゴリー" }).getByRole("link");
  await expect(tiles.first()).toHaveAttribute("href", /^\/ja\/mapo\//);
  await expect(page.locator("link[rel=alternate][hreflang=ja-JP]")).toHaveAttribute("href", /\/ja\/mapo$/);
});

test("Japanese item screen shows prices in ウォン", async ({ page }) => {
  await page.goto("/ja/seoul/apple");
  await expect(page.getByRole("tab", { name: "大型スーパー" })).toBeVisible();
  await expect(page.getByText("ウォン").first()).toBeVisible();
  await expect(page.getByText("区ごとの価格を見る ›").first()).toBeVisible();
});

test("settings language select offers 日本語 and switches to /ja", async ({ page }) => {
  await page.goto("/settings");
  const select = page.getByRole("combobox", { name: "언어 / Language" });
  await expect(select.locator("option", { hasText: "日本語" })).toHaveCount(1);
  await select.selectOption("ja");
  await expect(page).toHaveURL("/ja/settings");
  await expect(page.getByRole("heading", { name: "設定", level: 1 })).toBeVisible();
  expect(await stored(page, "pv.lang")).toBe("ja");
});

test("Japanese privacy policy says the Korean version prevails", async ({ page }) => {
  await page.goto("/ja/privacy");
  await expect(page.getByRole("heading", { name: "プライバシーポリシー", level: 1 })).toBeVisible();
  await expect(page.getByText("韓国語版が優先されます")).toBeVisible();
});
