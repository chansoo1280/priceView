import { DISTRICT_NAVIGATION_TIMEOUT, expect, openDirect, openFirstGroup, stored, test } from "./fixtures";
import type { Page } from "@playwright/test";

const summary = (page: Page) => page.getByRole("region", { name: "구별 가격 비교" });
const comparisonLink = (page: Page) => page.getByRole("link", { name: "구별 가격 보기 ›" }).first();

async function expectSeoulFull(page: Page) {
  const link = summary(page).getByRole("link", { name: /^서울 전체/ });
  await expect(link).toBeVisible();
  await expect(summary(page).locator('[aria-current="true"]')).toHaveCount(0);
  await expect.poll(() => link.evaluate((el) =>
    Math.abs(el.getBoundingClientRect().width - el.parentElement!.getBoundingClientRect().width)
  )).toBeLessThan(1);
  await expect(summary(page).getByRole("table").getByRole("rowheader")).toHaveCount(25);
}

test("직접 진입 시 저장한 구를 쓰고, 서울 전체 또는 미설정에서는 서울 카드가 가로 전체를 차지한다", async ({ page }) => {
  await page.goto("/seoul");
  await openFirstGroup(page);
  const href = (await comparisonLink(page).getAttribute("href"))!.split("?")[0]!;
  expect(await stored(page, "pv.district")).toBe("seoul");
  await page.goto(href);
  await expectSeoulFull(page);

  await page.evaluate(() => localStorage.removeItem("pv.district"));
  await page.reload();
  await expectSeoulFull(page);
  expect(await stored(page, "pv.district")).toBeNull();

  // Choose a real district via the existing home picker, not via comparison screen.
  await page.goto("/seoul");
  await page.getByRole("combobox", { name: "동네 선택" }).selectOption("mapo");
  await expect(page).toHaveURL("/mapo");
  await page.goto(href);
  await expect(summary(page).getByRole("link", { name: /^마포구/ })).toHaveCount(2);
  await expect(summary(page).locator('[aria-current="true"]')).toContainText("우리 동네");
  expect(await stored(page, "pv.district")).toBe("mapo");

  await page.goto(href + "?gu=invalid");
  await expect(summary(page).locator('[aria-current="true"]')).toContainText("마포구");
  await page.goto(href + "?gu=seoul");
  await expectSeoulFull(page);
  expect(await stored(page, "pv.district")).toBe("mapo");
});

test("품목군의 현재 조회 구를 비교에 이어 주되 저장한 우리 동네는 변경하지 않는다", async ({ page }) => {
  // This flow has several data-backed transitions, each with its own URL assertion.
  test.setTimeout(90_000);
  await page.goto("/mapo");
  const group = await openFirstGroup(page, { timeout: DISTRICT_NAVIGATION_TIMEOUT });
  await page.getByRole("combobox", { name: "동네 선택" }).selectOption("jongno");
  await expect(page).toHaveURL(`/jongno/${group.slug}`, { timeout: DISTRICT_NAVIGATION_TIMEOUT });
  await page.getByRole("tab", {name:"대형마트"}).click();
  await comparisonLink(page).click();
  await expect(page).toHaveURL(/\/items\/\d+\/districts\?gu=jongno$/, { timeout: DISTRICT_NAVIGATION_TIMEOUT });
  await expect(summary(page).getByRole("link", { name: /^종로구/ })).toHaveCount(2);
  await expect(summary(page).locator('[aria-current="true"]')).toContainText("조회 지역");
  await expect(summary(page).getByRole("tab")).toHaveCount(0); // market tabs remain outside comparison
  await expect(page.getByRole("tab", { name: "대형마트" })).toHaveAttribute("aria-selected", "true");
  expect(await stored(page, "pv.district")).toBe("mapo");

  await page.reload();
  await expect(summary(page).locator('[aria-current="true"]')).toContainText("종로구");
  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(page).toHaveURL(`/jongno/${group.slug}`);

  await page.getByRole("combobox", { name: "동네 선택" }).selectOption("seoul");
  await expect(page).toHaveURL(`/seoul/${group.slug}`, { timeout: DISTRICT_NAVIGATION_TIMEOUT });
  await comparisonLink(page).click();
  await expect(page).toHaveURL(/\/items\/\d+\/districts\?gu=seoul$/, { timeout: DISTRICT_NAVIGATION_TIMEOUT });
  await expectSeoulFull(page);
  expect(await stored(page, "pv.district")).toBe("mapo");

  // Freshly opened shared URL with explicit context returns to that district on back.
  const contextual = new URL(page.url());
  contextual.searchParams.set("gu", "jongno");
  const fresh = await openDirect(page, contextual.pathname + contextual.search);
  await expect(summary(fresh).locator('[aria-current="true"]')).toContainText("종로구");
  await fresh.getByRole("button", { name: "뒤로" }).click();
  await expect(fresh).toHaveURL(`/jongno/${group.slug}`);
  expect(await stored(fresh, "pv.district")).toBe("mapo");
});
