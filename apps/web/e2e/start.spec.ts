import { expect, saveDistrict, stored, test } from "./fixtures";

// Scenarios 1-3: first visit, picking a district, 내 위치로 찾기 (browser path).

const MAPO = { latitude: 37.5638, longitude: 126.9084 }; // 마포구청 부근
const BUSAN = { latitude: 35.1796, longitude: 129.0756 };

test("첫 방문이면 동네 선택 화면에 25개 구와 서울 전체가 보인다", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "우리 동네를 골라 주세요" })).toBeVisible();
  const districts = page.getByRole("main").getByRole("list").getByRole("link");
  await expect(districts).toHaveCount(26);
  await expect(districts.filter({ hasText: "서울 전체" })).toHaveCount(1);
  await expect(districts.filter({ hasText: "마포구" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "내 위치로 찾기" })).toBeVisible();
});

test("구를 고르면 그 동네 홈으로 가고, 다음에 열면 바로 그 동네로 간다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "마포구" }).click();
  await expect(page).toHaveURL("/mapo");
  await expect(page.getByRole("heading", { name: "우리 동네 물가" })).toBeVisible();
  expect(await stored(page, "pv.district")).toBe("mapo");

  await page.goto("/");
  await expect(page).toHaveURL("/mapo");
});

test("저장된 동네가 잘못된 값이면 선택 화면을 보여 준다", async ({ page }) => {
  await saveDistrict(page, "nowhere");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "우리 동네를 골라 주세요" })).toBeVisible();
});

test.describe("내 위치로 찾기", () => {
  test("서울 안이면 해당 구로 이동한다", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(MAPO);
    await page.goto("/");
    await page.getByRole("button", { name: "내 위치로 찾기" }).click();
    await expect(page).toHaveURL("/mapo");
    expect(await stored(page, "pv.district")).toBe("mapo");
  });

  test("서울 밖이면 안내 문구를 보여 준다", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(BUSAN);
    await page.goto("/");
    await page.getByRole("button", { name: "내 위치로 찾기" }).click();
    await expect(page.getByRole("status")).toHaveText("서울 안에서만 자동으로 고를 수 있어요.");
    await expect(page).toHaveURL("/");
  });

  test("위치 권한이 없으면 직접 고르라고 안내한다", async ({ page, context }) => {
    await context.clearPermissions();
    await page.goto("/");
    await page.getByRole("button", { name: "내 위치로 찾기" }).click();
    await expect(page.getByRole("status")).toHaveText("위치 권한이 없어요. 동네를 직접 골라 주세요.");
  });

  test("홈 화면의 위치 버튼도 같은 규칙으로 동네를 바꾸고 저장한다", async ({ page, context }) => {
    await saveDistrict(page, "gangnam");
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(MAPO);
    await page.goto("/gangnam");
    await page.getByRole("button", { name: "내 위치로 동네 찾기" }).click();
    await expect(page).toHaveURL("/mapo");
    expect(await stored(page, "pv.district")).toBe("mapo");
  });
});

test.describe("위치 버튼 로딩 상태", () => {
  test("클릭 직후 버튼이 비활성화되고 busy 속성과 상태 메시지가 보인다", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(MAPO);

    // 지오로케이션 응답을 1500ms 지연시켜 React가 busy=true로 렌더링할 시간을 줌
    await page.addInitScript(() => {
      const orig = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
      (navigator.geolocation as any).getCurrentPosition = (
        success: any,
        error: any,
        opts: any,
      ) => {
        setTimeout(() => orig(success, error, opts), 1500);
      };
    });

    await page.goto("/");

    // busy 상태일 때는 버튼 텍스트가 "위치 찾는 중…"로 변경되므로 정규표현식으로 매칭
    const button = page.getByRole("button", {
      name: /내 위치로 찾기|위치 찾는 중/,
    });
    await button.click();

    await expect(button).toBeDisabled();
    await expect(page.locator('.spinner')).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("내 위치를 찾는 중이에요…");

    await expect(page).toHaveURL("/mapo");
  });

  test("로딩 중에는 버튼이 비활성화되어 중복 클릭을 방지한다", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(MAPO);

    // 지오로케이션 응답을 1500ms 지연시켜 React가 busy=true로 렌더링할 시간을 줌
    await page.addInitScript(() => {
      const orig = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
      (navigator.geolocation as any).getCurrentPosition = (
        success: any,
        error: any,
        opts: any,
      ) => {
        setTimeout(() => orig(success, error, opts), 1500);
      };
    });

    await page.goto("/");

    const button = page.getByRole("button", {
      name: /내 위치로 찾기|위치 찾는 중/,
    });
    await button.click();

    await expect(button).toBeDisabled();
    await expect(page.locator('.spinner')).toBeVisible();

    await expect(page).toHaveURL("/mapo");
  });
});
