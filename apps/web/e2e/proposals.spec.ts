import { expect, openFirstGroup, saveDistrict, test } from "./fixtures";

// docs/feature-proposals.md 3-1 ~ 3-5: item search, vs-usual / vs-last-year lines,
// 12-month chart with tap-to-read and the Seoul line, 지금 싼/비싼 품목 in home trends dialog.
// As elsewhere, no price numbers are asserted: only wording, structure and navigation.

const USUAL = /평소보다 \d+% (저렴|비쌈)|평소와 비슷/;

test.beforeEach(async ({ page }) => {
  await saveDistrict(page, "mapo");
});

test("붉은고추를 검색하고 선택하면 해당 품목 카드가 화면에 나타난다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("/mapo");
  const search = page.getByRole("searchbox", { name: "품목 검색" });
  await search.fill("붉은고추");
  const hit = page.getByRole("search").getByRole("link", { name: /붉은고추/ }).first();
  await expect(hit).toBeVisible();
  const itemName = await hit.locator("span").first().innerText();
  await hit.click();
  const item = page.getByRole("article").filter({ has: page.getByRole("heading", { name: itemName, exact: true, level: 2 }) });
  await expect(item).toBeInViewport({ ratio: 0.8 });
  await expect(page).toHaveURL(/\/mapo\/[^/]+#item-\d+$/);
});

test("검색 결과가 없으면 안내 문구가 보인다", async ({ page }) => {
  await page.goto("/mapo");
  await page.getByRole("searchbox", { name: "품목 검색" }).fill("없는품목zz");
  await expect(page.getByText("찾는 품목이 없어요")).toBeVisible();
});

test("가격 동향을 열면 지금 싼/비싼 품목이 나오고, 누르면 품목군으로 이동한다", async ({ page }) => {
  await page.goto("/mapo");
  await expect(page.getByText("많이 내린 품목")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /지금 (싼|비싼) 품목/ })).toHaveCount(0);
  await page.getByRole("button", { name: "가격 동향" }).click();
  const modal = page.getByRole("dialog", { name: "가격 동향" });
  const lists = modal.getByRole("heading", { name: /지금 (싼|비싼) 품목 · 평소 대비/ });
  expect(await lists.count()).toBeGreaterThan(0);

  const row = modal.getByRole("link").first();
  await expect(row).toContainText(/\d+% (저렴|비쌈)/);
  const itemName = await row.locator("span").first().innerText();
  await row.click();
  await expect(page).toHaveURL(/\/mapo\/[^/]+#item-\d+$/);
  await expect(page.getByRole("heading", { name: itemName, exact: true, level: 2 })).toBeInViewport();
  // The item picked on home has a usual price, so its group shows the line.
  await expect(page.getByRole("article").getByText(USUAL).first()).toBeVisible();
});

test("구 화면 그래프는 12개월이고, 누르면 그 달 값과 서울 전체 값이 보인다", async ({ page }) => {
  await page.goto("/mapo");
  await page.getByRole("button", { name: "가격 동향" }).click();
  const modal = page.getByRole("dialog", { name: "가격 동향" });
  const row = modal.getByRole("link").first();
  await row.click();

  const toggle = page.locator("article button[aria-expanded]").first();
  await toggle.click();
  const card = page.getByRole("article").filter({ has: page.locator(".recharts-surface") }).first();
  await expect(card.getByText(/최근 12개월 월평균 · 연한 선은 서울 전체/)).toBeVisible();

  // Recharts follows pointer movement, so slide across the plot and then tap.
  const chart = card.locator(".recharts-wrapper");
  await chart.scrollIntoViewIfNeeded();
  const box = (await chart.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.3, y);
  // Near the right end: the newest months have data even for seasonal items.
  await page.mouse.move(box.x + box.width * 0.85, y, { steps: 5 });
  await page.mouse.click(box.x + box.width * 0.85, y);
  const tip = card.locator(".recharts-tooltip-wrapper");
  await expect(tip).toContainText(/\d+월 ([\d,]+원|조사 없음)/);
  await expect(tip).toContainText("서울 전체");
});

test("서울 전체 화면 그래프에는 서울 비교선 안내가 없다", async ({ page }) => {
  await page.goto("/seoul");
  await openFirstGroup(page);
  await page.locator("article button[aria-expanded]").first().click();
  await expect(page.getByText(/최근 12개월 월평균/).first()).toBeVisible();
  await expect(page.getByText(/연한 선은 서울 전체/)).toHaveCount(0);
});
