import { expect, openDirect, openFirstGroup, saveDistrict, stored, test } from "./fixtures";

// Scenarios 5-7: group detail, prices by district, in-page back button.

test.beforeEach(async ({ page }) => {
  await saveDistrict(page, "mapo");
});

test("품목군 카드를 누르면 상세 화면에 가격 카드와 그래프가 보인다", async ({ page }) => {
  await page.goto("/mapo");
  const group = await openFirstGroup(page);
  await expect(page.getByRole("heading", { level: 1, name: group.name })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "동네 선택" })).toHaveValue("mapo");

  const cards = page.getByRole("article");
  expect(await cards.count()).toBeGreaterThan(0);
  await expect(cards.first().getByRole("link", { name: "구별 가격 보기 ›" })).toBeVisible();

  // The first card with monthly data opens a chart.
  const toggle = page.locator("article button[aria-expanded]").first();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("article .recharts-surface").first()).toBeVisible();
  await expect(page.getByText(/최근 12개월 월평균/).first()).toBeVisible();
});

test("시장 유형 탭은 새로고침과 다른 화면에서도 유지된다", async ({ page }) => {
  await page.goto("/mapo");
  const group = await openFirstGroup(page);
  const tabs = page.getByRole("tablist", { name: "시장 유형" });
  await expect(tabs.getByRole("tab", { name: "전체" })).toHaveAttribute("aria-selected", "true");

  await tabs.getByRole("tab", { name: "대형마트" }).click();
  await expect(tabs.getByRole("tab", { name: "대형마트" })).toHaveAttribute("aria-selected", "true");
  expect(await stored(page, "pv.marketType")).toBe("mart");

  await page.reload();
  await expect(tabs.getByRole("tab", { name: "대형마트" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("link", { name: "구별 가격 보기 ›" }).first().click();
  await expect(page).toHaveURL(/\/items\/\d+\/districts\?gu=mapo$/);
  await expect(
    page.getByRole("tablist", { name: "시장 유형" }).getByRole("tab", { name: "대형마트" }),
  ).toHaveAttribute("aria-selected", "true");
  expect(group.slug).toBeTruthy();
});

test("즐겨찾기는 새로고침 후에도 유지되고 홈 즐겨찾기 탭에 나온다", async ({ page }) => {
  await page.goto("/mapo");
  const group = await openFirstGroup(page);

  await page.getByRole("button", { name: "즐겨찾기에 추가" }).click();
  await expect(page.getByRole("button", { name: "즐겨찾기에서 빼기" })).toHaveAttribute("aria-pressed", "true");
  expect(await stored(page, "pv.favorites")).toBe(group.slug);

  await page.reload();
  await expect(page.getByRole("button", { name: "즐겨찾기에서 빼기" })).toBeVisible();

  await page.getByRole("link", { name: "홈으로" }).click();
  await expect(page).toHaveURL("/mapo");
  await page.getByRole("tab", { name: "★ 즐겨찾기" }).click();
  const favorites = page.getByRole("list", { name: "즐겨찾기", exact: true });
  await expect(favorites.getByRole("link", { name: group.name })).toBeInViewport();

  // Removing it empties the tab again.
  await favorites.getByRole("link", { name: group.name }).click();
  await page.getByRole("button", { name: "즐겨찾기에서 빼기" }).click();
  await expect(page.getByRole("button", { name: "즐겨찾기에 추가" })).toBeVisible();
  expect(await stored(page, "pv.favorites")).toBe("");
});

test("품목 화면의 동네 선택은 우리 동네를 바꾸지 않는다", async ({ page }) => {
  await page.goto("/mapo");
  const group = await openFirstGroup(page);
  await page.getByRole("combobox", { name: "동네 선택" }).selectOption("jongno");
  await expect(page).toHaveURL(`/jongno/${group.slug}`);
  expect(await stored(page, "pv.district")).toBe("mapo");
});

test("구별 가격은 25개 구와 서울 전체를 보여 주고 우리 동네를 강조한다", async ({ page }) => {
  await page.goto("/mapo");
  await openFirstGroup(page);
  await page.getByRole("link", { name: "구별 가격 보기 ›" }).first().click();
  await expect(page).toHaveURL(/\/items\/\d+\/districts\?gu=mapo$/);

  const comparison = page.getByRole("region", { name: "구별 가격 비교" });
  await expect(comparison.getByRole("link", { name: /^서울 전체/ })).toBeVisible();
  await expect(comparison.getByRole("link", { name: /^마포구/ })).toHaveCount(2); // summary and ranked row
  await expect(comparison.getByRole("rowheader")).toHaveCount(25);
  await expect(comparison.getByRole("columnheader", { name: /직전 4주 대비/ })).toBeVisible();
  // The axis spans exactly the bars' track, so a bar's end reads correctly against the ticks.
  const widths = await comparison.evaluate((el) => {
    const track = el.querySelector("tbody td div")!.getBoundingClientRect().width;
    const axis = el.querySelector("tfoot td:nth-child(2) > div")!.getBoundingClientRect().width;
    return { track, axis };
  });
  expect(Math.abs(widths.track - widths.axis)).toBeLessThan(1);
  const home = page.locator('main a[aria-current="true"]');
  await expect(home).toHaveCount(1);
  await expect(home).toContainText("마포구");
  await expect(home).toContainText("우리 동네");
});

test("구별 가격의 행을 누르면 그 구의 품목군 화면으로 간다", async ({ page }) => {
  await page.goto("/mapo");
  const group = await openFirstGroup(page);
  await page.getByRole("link", { name: "구별 가격 보기 ›" }).first().click();
  await page.getByRole("link", { name: /^종로구/ }).click();
  await expect(page).toHaveURL(`/jongno/${group.slug}`);
});

test.describe("화면 안 뒤로 버튼", () => {
  test("기록이 있으면 이전 화면으로 돌아간다", async ({ page }) => {
    await page.goto("/mapo");
    const group = await openFirstGroup(page);
    await page.getByRole("link", { name: "구별 가격 보기 ›" }).first().click();
    await expect(page).toHaveURL(/\/items\/\d+\/districts\?gu=mapo$/);
    await page.getByRole("button", { name: "뒤로" }).click();
    await expect(page).toHaveURL(group.href);
  });

  test("주소로 바로 들어오면 우리 동네 화면으로 간다", async ({ page }) => {
    // Find a real item id first, then open a fresh tab straight on its districts page.
    await page.goto("/mapo");
    const group = await openFirstGroup(page);
    const href = await page.getByRole("link", { name: "구별 가격 보기 ›" }).first().getAttribute("href");

    const fresh = await openDirect(page, href!.split("?")[0]!);
    await fresh.getByRole("button", { name: "뒤로" }).click();
    await expect(fresh).toHaveURL(`/mapo/${group.slug}`);
  });
});
