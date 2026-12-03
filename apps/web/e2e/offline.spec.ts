import type { Page } from "@playwright/test";
import { expect, saveDistrict, test } from "./fixtures";

// Scenarios 10-11 (docs/android-e2e-plan.md 1-2, 1-3, 2-3).

test.describe("오프라인 안내 화면", () => {
  test("열리고 다시 시도 버튼이 있다", async ({ page }) => {
    await page.goto("/offline.html");
    await expect(page.getByRole("heading", { name: "인터넷에 연결되어 있지 않아요" })).toBeVisible();
    await expect(page.getByRole("button", { name: "다시 시도" })).toBeEnabled();
  });

  test("아직 끊겨 있으면 다시 시도 후 안내 한 줄을 보여 준다", async ({ page, context }) => {
    await page.goto("/offline.html");
    await context.setOffline(true);
    await page.getByRole("button", { name: "다시 시도" }).click();
    await expect(page.getByText("아직 연결되지 않았어요")).toBeVisible();
    await expect(page.getByRole("button", { name: "다시 시도" })).toBeEnabled();
    await expect(page).toHaveURL("/offline.html");
  });
});

test("사용 중 연결이 끊기면 안내 띠가 나오고, 연결되면 사라진다", async ({ page, context }) => {
  await saveDistrict(page, "mapo");
  await page.goto("/mapo");
  await expect(page.getByRole("heading", { name: "우리 동네 물가" })).toBeVisible();
  const banner = page.getByRole("alert").filter({ hasText: "인터넷 연결이 끊겼어요" });
  await expect(banner).toBeHidden();

  await context.setOffline(true);
  await expect(banner).toBeVisible();
  // The screen already shown stays usable.
  await page.getByRole("tab", { name: "★ 즐겨찾기" }).click();
  await expect(page.getByRole("heading", { name: "우리 동네 물가" })).toBeVisible();

  await context.setOffline(false);
  await expect(banner).toBeHidden();
});

/** What the Android app's SystemBars plugin does: set --safe-area-inset-* on <html>. */
async function setInsets(page: Page, top: number, bottom: number) {
  await page.evaluate(
    ([t, b]) => {
      document.documentElement.style.setProperty("--safe-area-inset-top", `${t}px`);
      document.documentElement.style.setProperty("--safe-area-inset-bottom", `${b}px`);
    },
    [top, bottom],
  );
}

function paddingTop(page: Page, selector: string) {
  return page.locator(selector).first().evaluate((el) => parseFloat(getComputedStyle(el).paddingTop));
}

test.describe("safe area", () => {
  test.beforeEach(async ({ page }) => {
    await saveDistrict(page, "mapo");
  });

  for (const [name, path, selector] of [
    ["홈 헤더", "/mapo", "header"],
    ["하위 화면 헤더", "/settings", "header"],
    ["동네 선택 화면", "/", "main"],
  ] as const) {
    test(`${name}는 상태바 높이만큼 내려온다`, async ({ page }) => {
      if (path === "/") await page.addInitScript(() => window.localStorage.removeItem("pv.district"));
      await page.goto(path);
      await expect(page.locator(selector).first()).toBeVisible();
      // In a browser without system bars nothing changes.
      const before = await paddingTop(page, selector);
      await setInsets(page, 40, 0);
      expect(await paddingTop(page, selector)).toBeCloseTo(before + 40, 0);
    });
  }

  test("연결 끊김 띠는 내비게이션 바 위로 올라온다", async ({ page, context }) => {
    await page.goto("/mapo");
    await expect(page.getByRole("heading", { name: "우리 동네 물가" })).toBeVisible();
    await context.setOffline(true);
    const banner = page.getByRole("alert").filter({ hasText: "인터넷 연결이 끊겼어요" });
    await expect(banner).toBeVisible();
    const before = await banner.evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
    await setInsets(page, 0, 24);
    expect(await banner.evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom))).toBeCloseTo(before + 24, 0);
    await context.setOffline(false);
  });
});
