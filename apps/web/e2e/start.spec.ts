import { expect, saveDistrict, stored, test, toDistrictCard } from "./fixtures";

// Scenarios 1-3 (spec 006): first-run intro cards, picking a district, 내 위치로 찾기 (browser path).

const MAPO = { latitude: 37.5638, longitude: 126.9084 }; // 마포구청 부근
const BUSAN = { latitude: 35.1796, longitude: 129.0756 };

test("첫 방문이면 소개 카드 3장을 다음과 이전으로 넘겨 본다", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "서울 생필품 물가를 한눈에" })).toBeVisible();
  await expect(page.getByRole("button", { name: "이전" })).toHaveCount(0);
  await expect(page.getByText(/서울 생필품 물가를 한눈에, 1 \/ 3/)).toBeAttached();
  await toDistrictCard(page);
  await expect(page.getByText(/우리 동네부터 볼까요\?, 3 \/ 3/)).toBeAttached();
  await expect(page.getByRole("button", { name: "건너뛰기" })).toHaveCount(0);
  await page.getByRole("button", { name: "이전" }).click();
  await expect(page.getByRole("button", { name: "다음" })).toBeVisible();
  await expect(page.getByText(/지금 살 때인지 알려 드려요, 2 \/ 3/)).toBeAttached();
});

test("마지막 장에 위치 버튼과 서울 전체·25개 구 셀렉트가 있다", async ({ page }) => {
  await page.goto("/");
  await toDistrictCard(page);
  await expect(page.getByRole("button", { name: "내 위치로 찾기" })).toBeVisible();
  const select = page.getByRole("combobox", { name: "직접 고르기" });
  await expect(select.locator("option")).toHaveCount(26);
  await expect(select.locator("option", { hasText: "마포구" })).toHaveCount(1);
});

test("셀렉트로 구를 고르고 시작을 누르면 그 동네 홈으로 가고, 다음에 열면 바로 그 동네로 간다", async ({ page }) => {
  await page.goto("/");
  await toDistrictCard(page);
  await expect(page.getByRole("combobox", { name: "직접 고르기" })).toHaveValue("seoul");
  await page.getByRole("combobox", { name: "직접 고르기" }).selectOption({ label: "마포구" });
  // Picking only marks the district; the card's 시작 button moves.
  await expect(page).toHaveURL("/");
  expect(await stored(page, "pv.district")).toBeNull();
  await page.getByRole("button", { name: "시작", exact: true }).click();
  await expect(page).toHaveURL("/mapo");
  await expect(page.getByRole("heading", { name: "우리 동네 물가" })).toBeVisible();
  expect(await stored(page, "pv.district")).toBe("mapo");

  await page.goto("/");
  await expect(page).toHaveURL("/mapo");
});

test("건너뛰기를 누르면 서울 전체로 시작하고 다음부터 소개가 나오지 않는다", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await expect(page).toHaveURL("/seoul");
  expect(await stored(page, "pv.district")).toBe("seoul");
  await page.goto("/");
  await expect(page).toHaveURL("/seoul");
});

test("마지막 장에서 아무것도 안 고르고 시작을 누르면 서울 전체 홈으로 간다", async ({ page }) => {
  await page.goto("/");
  await toDistrictCard(page);
  await page.getByRole("button", { name: "시작", exact: true }).click();
  await expect(page).toHaveURL("/seoul");
  expect(await stored(page, "pv.district")).toBe("seoul");
});

test("저장된 동네가 잘못된 값이면 소개 카드를 보여 준다", async ({ page }) => {
  await saveDistrict(page, "nowhere");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "서울 생필품 물가를 한눈에" })).toBeVisible();
});

test.describe("내 위치로 찾기", () => {
  test("서울 안이면 해당 구로 이동한다", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(MAPO);
    await page.goto("/");
    await toDistrictCard(page);
    await page.getByRole("button", { name: "내 위치로 찾기" }).click();
    await expect(page).toHaveURL("/mapo");
    expect(await stored(page, "pv.district")).toBe("mapo");
  });

  test("서울 밖이면 안내 문구를 보여 준다", async ({ page, context }) => {
    await context.grantPermissions(["geolocation"]);
    await context.setGeolocation(BUSAN);
    await page.goto("/");
    await toDistrictCard(page);
    await page.getByRole("button", { name: "내 위치로 찾기" }).click();
    await expect(page.getByRole("status")).toHaveText("서울 안에서만 자동으로 고를 수 있어요.");
    await expect(page).toHaveURL("/");
  });

  test("위치 권한이 없으면 직접 고르라고 안내한다", async ({ page, context }) => {
    await context.clearPermissions();
    await page.goto("/");
    await toDistrictCard(page);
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
    await toDistrictCard(page);

    // busy 상태일 때는 버튼 텍스트가 "위치 찾는 중…"로 변경되므로 정규표현식으로 매칭
    const button = page.getByRole("button", {
      name: /내 위치로 찾기|위치 찾는 중/,
    });
    await button.click();

    await expect(button).toBeDisabled();
    // busy 상태가 DOM에 반영될 시간을 줌 (CI 환경 대응)
    await page.waitForTimeout(500);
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
    await toDistrictCard(page);

    const button = page.getByRole("button", {
      name: /내 위치로 찾기|위치 찾는 중/,
    });
    await button.click();

    await expect(button).toBeDisabled();

    await expect(page).toHaveURL("/mapo");
  });
});

// Privacy policy: raw location stays on the device, while the selected district is sent in the page URL.
test("location lookup transmits only the selected district, not raw coordinates", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  const latitude = 37.5638191, longitude = 126.9084123;
  await context.setGeolocation({ latitude, longitude });
  const requests: string[] = [];
  page.on("request", request => requests.push(request.url() + " " + (request.postData() ?? "")));
  await page.goto("/");
  await toDistrictCard(page);
  await page.getByRole("button", { name: "내 위치로 찾기" }).click();
  await expect(page).toHaveURL("/mapo");
  expect(requests.some(r => r.includes("/geo/seoul-districts.json"))).toBe(true);
  expect(requests.some(r => new URL(r.split(" ")[0]!).pathname === "/mapo")).toBe(true);
  expect(requests.every(r => !r.includes(String(latitude)) && !r.includes(String(longitude)))).toBe(true);
});
