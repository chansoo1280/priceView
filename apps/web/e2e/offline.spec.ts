import { expect, saveDistrict, test } from "./fixtures";

// Scenarios 10-11. The offline page exists now; the in-app "connection lost" band and the
// safe-area padding come with the native-features work (docs/android-e2e-plan.md 1-2, 1-3)
// and are marked fixme until then.

test("오프라인 안내 화면이 열리고 다시 시도 버튼이 있다", async ({ page }) => {
  await page.goto("/offline.html");
  await expect(page.getByRole("heading", { name: "인터넷에 연결되어 있지 않아요" })).toBeVisible();
  await expect(page.getByRole("button", { name: "다시 시도" })).toBeVisible();
});

test("이미 연 화면은 연결이 끊겨도 그대로 보인다", async ({ page, context }) => {
  await saveDistrict(page, "mapo");
  await page.goto("/mapo");
  await expect(page.getByRole("heading", { name: "우리 동네 물가" })).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("tab", { name: "★ 즐겨찾기" }).click();
  await expect(page.getByRole("heading", { name: "우리 동네 물가" })).toBeVisible();
  await context.setOffline(false);
});

test.fixme("사용 중 연결이 끊기면 안내 띠가 나오고, 연결되면 사라진다", async ({ page, context }) => {
  await saveDistrict(page, "mapo");
  await page.goto("/mapo");
  await context.setOffline(true);
  await expect(page.getByText("인터넷 연결이 끊겼어요")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("인터넷 연결이 끊겼어요")).toBeHidden();
});

test.fixme("safe area 값만큼 헤더가 내려온다", async ({ page }) => {
  await saveDistrict(page, "mapo");
  await page.addInitScript(() => {
    document.documentElement.style.setProperty("--safe-area-inset-top", "40px");
  });
  await page.goto("/mapo");
  const header = page.locator("header").first();
  const paddingTop = await header.evaluate((el) => getComputedStyle(el).paddingTop);
  expect(parseFloat(paddingTop)).toBeGreaterThanOrEqual(40);
});
