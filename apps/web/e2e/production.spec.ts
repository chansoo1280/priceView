import { expect, openFirstGroup, test, toDistrictCard } from "./fixtures";
import { validPolicy } from "../src/shared/lib/app-policy";

test("운영 정책과 지역 선택 및 상세 조회", async ({ request, page }) => {
  if (process.env.EXPECTED_DEPLOYMENT) {
    const response = await request.get("/api/app-policy/android");
    expect(response.ok()).toBeTruthy();
    expect(response.headers()["x-web-revision"]).toBe(process.env.EXPECTED_REVISION ?? process.env.GITHUB_SHA);
    expect(response.headers()["x-deployment"]).toBe(process.env.EXPECTED_DEPLOYMENT);
    expect(validPolicy(await response.json())).toBe(true);
  }
  await page.goto("/");
  await toDistrictCard(page);
  await page.getByRole("combobox", { name: "직접 고르기" }).selectOption({ label: "마포구" });
  await page.getByRole("button", { name: "시작", exact: true }).click();
  await expect(page).toHaveURL("/mapo");
  await openFirstGroup(page);
  await expect(page.getByRole("article").first()).toBeVisible();
});
