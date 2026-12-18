import { expect, openFirstGroup, test } from "./fixtures";
import { validPolicy } from "../src/shared/lib/app-policy";

test("운영 정책과 지역 선택 및 상세 조회", async ({ request, page }) => {
  if (process.env.EXPECTED_DEPLOYMENT) {
    const response = await request.get("/api/app-policy/android");
    expect(response.ok()).toBeTruthy();
    expect(response.headers()["x-web-revision"]).toBe(process.env.GITHUB_SHA);
    expect(response.headers()["x-deployment"]).toBe(process.env.EXPECTED_DEPLOYMENT);
    expect(validPolicy(await response.json())).toBe(true);
  }
  await page.goto("/");
  await page.getByRole("link", { name: "마포구" }).click();
  await expect(page).toHaveURL("/mapo");
  await openFirstGroup(page);
  await expect(page.getByRole("article").first()).toBeVisible();
});
