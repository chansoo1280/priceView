import { expect, groupTiles, saveDistrict, stored, test } from "./fixtures";

// Scenario 4: home `/[gu]`.

test.beforeEach(async ({ page }) => {
  await saveDistrict(page, "mapo");
});

test("홈에 동네 이름, 기준 주, 품목군 아이콘이 보인다", async ({ page }) => {
  await page.goto("/mapo");
  await expect(page.getByRole("heading", { name: "우리 동네 물가" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "동네 선택" })).toHaveValue("mapo");
  await expect(page.getByText("직전 4주 대비")).toBeVisible();
  await expect(page.getByText(/오른 품목 \d+개/)).toBeVisible();
  expect(await groupTiles(page).count()).toBeGreaterThan(0);
});

test("카테고리 탭을 누르면 그 탭이 선택되고 품목군이 보인다", async ({ page }) => {
  await page.goto("/mapo");
  const tabs = page.getByRole("region", { name: "품목 분류" }).getByRole("tab");
  const count = await tabs.count();
  // 즐겨찾기 + at least two categories
  expect(count).toBeGreaterThanOrEqual(3);
  // The first real category (after 즐겨찾기) starts selected.
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");

  const last = tabs.nth(count - 1);
  const name = (await last.innerText()).trim();
  await last.click();
  await expect(last).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "false");
  const panel = page.getByRole("list", { name, exact: true });
  await expect(panel.getByRole("link").first()).toBeInViewport();
});

test("즐겨찾기가 비어 있으면 안내 문구를 보여 준다", async ({ page }) => {
  await page.goto("/mapo");
  await page.getByRole("tab", { name: "★ 즐겨찾기" }).click();
  await expect(page.getByText("품목 화면에서 ☆를 누르면 여기에 모여요.")).toBeInViewport();
});

test("탭을 누르면 선택된 탭만 aria-selected가 true이고 중간 탭은 훑지 않는다", async ({ page }) => {
  await page.goto("/mapo");
  const tabs = page.getByRole("region", { name: "품목 분류" }).getByRole("tab");
  const count = await tabs.count();
  expect(count).toBeGreaterThanOrEqual(3);

  const last = tabs.nth(count - 1);
  await last.click();

  // 누른 탭만 선택되어야 함
  await expect(last).toHaveAttribute("aria-selected", "true");

  // 다른 모든 탭은 선택되지 않아야 함 (스크롤 중 중간 탭을 훑지 않음)
  for (let i = 0; i < count; i++) {
    if (i !== count - 1) {
      await expect(tabs.nth(i)).toHaveAttribute("aria-selected", "false");
    }
  }

  // 연결된 패널이 뷰포트에 보여야 함
  const name = (await last.innerText()).trim();
  const panel = page.getByRole("list", { name, exact: true });
  await expect(panel.getByRole("link").first()).toBeInViewport();
});

test("동네 선택을 바꾸면 그 동네 홈으로 가고 우리 동네로 저장된다", async ({ page }) => {
  await page.goto("/mapo");
  await page.getByRole("combobox", { name: "동네 선택" }).selectOption("songpa");
  await expect(page).toHaveURL("/songpa");
  await expect(page.getByRole("combobox", { name: "동네 선택" })).toHaveValue("songpa");
  expect(await stored(page, "pv.district")).toBe("songpa");
});

test("서울 전체 홈도 열린다", async ({ page }) => {
  await page.goto("/seoul");
  await expect(page.getByRole("combobox", { name: "동네 선택" })).toHaveValue("seoul");
  expect(await groupTiles(page).count()).toBeGreaterThan(0);
});

test("설정 버튼으로 설정 화면에 간다", async ({ page }) => {
  await page.goto("/mapo");
  await page.getByRole("link", { name: "설정" }).click();
  await expect(page).toHaveURL("/settings");
  await expect(page.getByRole("heading", { name: "설정" })).toBeVisible();
});
