import { expect, test, saveDistrict } from "./fixtures";

// Production-only Link prefetch can regenerate cold ISR routes even if the user
// never opens them. Keep list browsing cheap without replacing real links.
test("목록 둘러보기는 상세·구별 가격을 미리 조회하지 않고 선택한 화면만 연다", async ({ page }) => {
  await saveDistrict(page, "mapo");
  const prefetches: string[] = [];
  page.on("request", request => {
    const headers = request.headers();
    if (!headers["next-router-prefetch"] && !headers["next-router-segment-prefetch"]) return;
    const url = new URL(request.url());
    // Home, back and settings links may still prefetch. Data-backed details must not.
    if (/^\/(?:en\/|ja\/)?(?:items\/\d+\/districts|(?:[a-z]+)\/[a-z-]+)$/.test(url.pathname) &&
        !url.pathname.includes("/settings/")) prefetches.push(url.pathname);
  });
  await page.goto("/mapo");
  const region = page.getByRole("region", { name: "품목 분류" });
  const vegetables = region.getByRole("tab", { name: "채소", exact: true });
  const fruit = region.getByRole("tab", { name: "과일", exact: true });
  await expect(vegetables).toHaveAttribute("aria-selected", "true");
  await fruit.click();
  await expect(region.getByRole("list", { name: "과일", exact: true }).getByRole("link").first()).toBeInViewport();
  await vegetables.click();
  const search = page.getByRole("searchbox", { name: "품목 검색" });
  await search.fill("고구마");
  await expect(page.getByRole("search").getByRole("link").first()).toContainText("고구마");
  await page.waitForTimeout(1000);
  await search.press("Escape");
  // The negative observation window includes delayed production background
  // prefetch. A visibility-only assertion would pass before Next's scheduler.
  await page.waitForTimeout(1500);
  expect.soft([...prefetches], "홈 목록 탐색 시 상세 사전 요청").toEqual([]);
  prefetches.length = 0;
  const tile = region.getByRole("link").first();
  const href = await tile.getAttribute("href");
  const title = (await tile.innerText()).trim();
  await tile.click();
  await expect(page).toHaveURL(href!);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const compare = page.getByRole("link", { name: "구별 가격 보기 ›" }).first();
  await expect(compare).toBeVisible();
  const item = (await page.getByRole("article").first().getByRole("heading", { level: 2 }).innerText()).trim();
  await page.waitForTimeout(1500);
  expect.soft([...prefetches], "품목 화면에서 구별 가격 사전 요청").toEqual([]);
  prefetches.length = 0;
  await compare.click();
  await expect(page).toHaveURL(/\/items\/\d+\/districts\?gu=mapo$/);
  await expect(page.getByRole("heading", { level: 1, name: item })).toBeVisible();
  await expect(page).toHaveTitle(`${item} 구별 가격 · 알고싶은 물가`);
  const table = page.getByRole("region", { name: "구별 가격 비교" });
  const selected = table.getByRole("rowheader").first().getByRole("link");
  await expect(selected).toBeVisible();
  await page.waitForTimeout(1500);
  expect.soft([...prefetches], "25개 구 목록에서 상세 사전 요청").toEqual([]);
  const detailHref = await selected.getAttribute("href");
  await selected.click();
  await expect(page).toHaveURL(detailHref!);
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
});
