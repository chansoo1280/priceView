import { expect, openDirect, saveDistrict, test } from "./fixtures";

// Scenario 8: settings and privacy policy.

test("설정 화면의 외부 링크는 새 창으로 열린다", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1, name: "설정" })).toBeVisible();
  const external = page.locator('main a[href^="http"]');
  expect(await external.count()).toBeGreaterThanOrEqual(3);
  for (const link of await external.all()) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noreferrer/);
  }
});

test("문의하기·버그 제보는 GitHub 이슈 양식으로 연결된다", async ({ page }) => {
  await page.goto("/settings");
  const issues = "https://github.com/chansoo1280/priceView/issues/new?template=";
  await expect(page.getByRole("link", { name: /문의하기/ })).toHaveAttribute("href", `${issues}question.yml`);
  await expect(page.getByRole("link", { name: /버그 제보/ })).toHaveAttribute("href", `${issues}bug_report.yml`);
});

test("도움을 주신 사람들 팝업이 열리고 닫힌다", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: /도움을 주신 사람들/ }).click();
  const dialog = page.getByRole("dialog", { name: "도움을 주신 사람들" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("개발")).toBeVisible();
  await expect(dialog.getByText("디자인")).toBeVisible();
  await dialog.getByRole("button", { name: "확인" }).click();
  await expect(dialog).toBeHidden();
});

test("개인정보처리방침이 열리고 뒤로 버튼으로 설정에 돌아온다", async ({ page }) => {
  await saveDistrict(page, "mapo");
  await page.goto("/settings");
  await page.getByRole("link", { name: /개인정보처리방침/ }).click();
  await expect(page).toHaveURL("/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "개인정보처리방침" })).toBeVisible();
  await expect(page.getByText(/^시행일:/)).toBeVisible();
  await page.getByRole("button", { name: "뒤로" }).click();
  await expect(page).toHaveURL("/settings");
});

test("설정에 주소로 바로 들어와 뒤로를 누르면 우리 동네 홈으로 간다", async ({ page }) => {
  await saveDistrict(page, "mapo");
  await page.goto("/mapo");
  const fresh = await openDirect(page, "/settings");
  await fresh.getByRole("button", { name: "뒤로" }).click();
  await expect(fresh).toHaveURL("/mapo");
});

test("AI 비서 연결하기 팝업에서 프롬프트를 보고 복사한다", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/settings");
  await page.getByRole("button", { name: /AI 비서 연결하기/ }).click();
  const dialog = page.getByRole("dialog", { name: "AI 비서 연결하기" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/price-view\.vercel\.app\/api\/openapi\.json/)).toBeVisible();
  await dialog.getByRole("button", { name: "프롬프트 복사" }).click();
  await expect(dialog.getByRole("status")).toHaveText("프롬프트를 복사했어요.");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/^너는 '알고싶은 서울물가' 앱의 데이터를 활용하는 AI 비서야\./);
  expect(copied).toContain("조회한 것처럼 답변하지 마.");
  await dialog.getByRole("button", { name: "확인" }).click();
  await expect(dialog).toBeHidden();
});

test("사용자 가이드에서 앱 소개를 다시 보고 닫으면 설정으로 돌아온다 (저장된 동네는 그대로)", async ({ page }) => {
  await saveDistrict(page, "mapo");
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "사용자 가이드" })).toBeVisible();
  await page.getByRole("link", { name: /앱 소개 보기/ }).click();
  await expect(page).toHaveURL("/settings/intro");
  await expect(page.getByRole("heading", { name: "서울 생필품 물가를 한눈에" })).toBeVisible();
  await page.getByRole("button", { name: "다음" }).click();
  await page.getByRole("button", { name: "다음" }).click();
  await expect(page.getByRole("heading", { name: "우리 동네부터 볼까요?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "내 위치로 찾기" })).toHaveCount(0);
  await page.getByRole("button", { name: "닫기" }).click();
  await expect(page).toHaveURL("/settings");
  expect(await page.evaluate(() => window.localStorage.getItem("pv.district"))).toBe("mapo");
});

test("설정에서 연 앱 소개의 건너뛰기도 설정으로 돌아온다", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("link", { name: /앱 소개 보기/ }).click();
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await expect(page).toHaveURL("/settings");
});
