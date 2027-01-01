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
  await expect(page.getByText("GitHub 이슈로 접수합니다. 글은 누구나 볼 수 있으므로 개인정보는 기재하지 마십시오.")).toBeVisible();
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
  await expect(dialog.getByText("초기 디자인", { exact: true })).toBeVisible();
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
  expect(copied).toMatch(/^'알고싶은 서울물가' 앱의 서울시 생필품 가격 데이터를 조회하는 방법입니다\./);
  expect(copied).toContain("https://price-view.vercel.app/api/openapi.json");
  expect(copied).not.toContain("AI 비서야");
  await dialog.getByRole("button", { name: "확인" }).click();
  await expect(dialog).toBeHidden();
});

test("사용자 가이드에서 앱 소개를 다시 보고, 셀렉트는 저장된 동네에서 시작하며 시작을 누르면 그 홈으로 간다", async ({ page }) => {
  await saveDistrict(page, "mapo");
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "사용자 가이드" })).toBeVisible();
  await page.getByRole("link", { name: /앱 소개 보기/ }).click();
  await expect(page).toHaveURL("/settings/intro");
  await expect(page.getByRole("heading", { name: "서울 생필품 물가를 한눈에" })).toBeVisible();
  await page.getByRole("button", { name: "다음" }).click();
  await page.getByRole("button", { name: "다음" }).click();
  await expect(page.getByRole("heading", { name: "우리 동네부터 볼까요?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "내 위치로 찾기" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "직접 고르기" })).toHaveValue("mapo");
  await page.getByRole("button", { name: "시작", exact: true }).click();
  await expect(page).toHaveURL("/mapo");
  expect(await page.evaluate(() => window.localStorage.getItem("pv.district"))).toBe("mapo");
});


test("설정 앱 소개의 언어 선택은 안전영역 아래에 여백을 두며 하단 버튼은 그대로 유지한다", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("link", { name: "앱 소개 보기" }).click();
  await expect(page).toHaveURL("/settings/intro");
  const language = page.getByRole("combobox", { name: "언어 / Language" });
  const next = page.getByRole("button", { name: "다음", exact: true });
  await expect(language).toBeVisible();
  for (const [width, height, top, bottom] of [[320, 568, 0, 0], [390, 844, 0, 0], [1280, 844, 0, 0], [390, 844, 24, 24], [390, 844, 59, 34]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(([safeTop, safeBottom]) => {
      document.documentElement.style.setProperty("--safe-area-inset-top", safeTop + "px");
      document.documentElement.style.setProperty("--safe-area-inset-bottom", safeBottom + "px");
    }, [top, bottom]);
    await expect(language).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(language).toHaveCSS("border-top-width", "0px");
    await expect(language).toHaveCSS("color", "rgb(7, 7, 7)");
    await expect.poll(async () => (await language.boundingBox())!.y - top).toBeGreaterThanOrEqual(12);
    expect((await language.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect.poll(async () => {
      const rect = (await next.boundingBox())!;
      return Math.round(height - rect.y - rect.height - bottom);
    }).toBe(16);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  }
  await next.click();
  await next.click();
  await expect(page.getByRole("button", { name: "시작", exact: true })).toBeVisible();
  await expect(language).toBeVisible();
  await language.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(language).toBeFocused();
  await expect(language).toHaveCSS("outline-width", "2px");
  await language.selectOption({ label: "English" });
  await expect(page).toHaveURL("/en/settings/intro");
  await expect(page.getByRole("combobox", { name: "언어 / Language" })).toHaveValue("en");
});

test("설정에서 연 앱 소개의 건너뛰기도 설정으로 돌아온다", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("link", { name: /앱 소개 보기/ }).click();
  await page.getByRole("button", { name: "건너뛰기" }).click();
  await expect(page).toHaveURL("/settings");
});

test("설정에서 연 앱 소개 3장에서 동네를 고르고 시작을 누르면 우리 동네로 저장하고 그 홈으로 간다", async ({ page }) => {
  await saveDistrict(page, "mapo");
  await page.goto("/settings");
  await page.getByRole("link", { name: /앱 소개 보기/ }).click();
  await page.getByRole("button", { name: "다음" }).click();
  await page.getByRole("button", { name: "다음" }).click();
  await page.getByRole("combobox", { name: "직접 고르기" }).selectOption({ label: "노원구" });
  await expect(page).toHaveURL("/settings/intro");
  await page.getByRole("button", { name: "시작", exact: true }).click();
  await expect(page).toHaveURL("/nowon");
  expect(await page.evaluate(() => window.localStorage.getItem("pv.district"))).toBe("nowon");
});

for (const [lang, path] of [["ko", "/settings"], ["en", "/en/settings"], ["ja", "/ja/settings"]] as const) {
  test(`설정: ${lang} 모바일·데스크톱에서도 메뉴 네 개와 출처 표를 읽고 조작한다`, async ({ page }) => {
    await page.goto(path);
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const tiles = page.locator("section[aria-labelledby='settings-actions-heading'] ul");
      const controls = tiles.locator(":scope > li > :is(a,button)");
      await expect(controls).toHaveCount(4);
      await expect(page.getByRole("combobox")).toHaveValue(lang);
      const rects = await controls.evaluateAll(els => els.map(el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return { x, y, width, height, fits: el.scrollWidth <= el.clientWidth + 1 };
      }));
      expect(rects.every(rect => rect.fits && rect.width >= 44 && rect.height >= 44)).toBe(true);
      const [first, second, third, fourth] = rects;
      if (!first || !second || !third || !fourth) throw new Error("Expected all four action tiles");
      expect(first.y).toBe(second.y);
      expect(third.y).toBe(fourth.y);
      expect(first.x).toBe(third.x);
      expect(second.x).toBe(fourth.x);
      expect(second.x).toBeGreaterThan(first.x + first.width);
      expect(third.y).toBeGreaterThan(first.y + first.height);
      const data = page.getByRole("table");
      await expect(data.getByRole("rowheader")).toHaveCount(5);
      await expect(data.getByRole("link")).toHaveCount(4);
      expect(await data.getByRole("cell").evaluateAll(els => els.every(el => el.clientWidth + 1 >= el.scrollWidth))).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    const credits = page.locator("section[aria-labelledby='settings-actions-heading'] button").first();
    await credits.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(credits).toBeFocused();
  });
}

for (const width of [320, 390, 1280]) {
  test(`설정의 언어 선택은 ${width}px에서 바깥 행에만 포커스를 표시한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/settings");
    const select = page.getByRole("combobox");
    const row = select.locator("..");
    await expect(row).toHaveCSS("outline-style", "none");
    await page.getByRole("button", { name: "뒤로" }).focus();
    await page.keyboard.press("Tab");
    const expectSingleFocusOutline = async () => {
      await expect(select).toBeFocused();
      await expect(select).toHaveCSS("outline-style", "none");
      await expect(select).toHaveCSS("border-width", "0px");
      await expect(select).toHaveCSS("box-shadow", "none");
      await expect(row).toHaveCSS("outline-style", "solid");
      await expect(row).toHaveCSS("outline-width", "2px");
    };
    await expectSingleFocusOutline();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "앱 소개 보기" })).toBeFocused();
    await expect(row).toHaveCSS("outline-style", "none");
    await select.click();
    await expectSingleFocusOutline();
    await page.keyboard.press("Escape");
  });
}

const SPONSOR_URL = "https://github.com/sponsors/chansoo1280";
for (const [path,label,heading] of [["/mapo","개발 후원","설정"],["/en/mapo","Support development","Settings"],["/ja/mapo","開発を支援","設定"]] as const) {
  test(`후원 링크 ${path}: 설정을 통해 접근하고 별도 탭으로만 정확한 주소를 연다`, async ({ page, context }) => {
    // Prevent real payment-page requests; assert the exact first navigation and headers.
    let firstRequest: {url:string;referer?:string} | undefined;
    await context.route("https://github.com/sponsors/**", async route => {
      firstRequest = {url:route.request().url(), referer:route.request().headers()["referer"]};
      await route.fulfill({status:200,contentType:"text/html",body:"<title>GitHub Sponsors destination fixture</title>"});
    });
    await page.goto(path);
    await page.getByRole("link",{name:heading,exact:true}).click();
    await expect(page.getByRole("heading",{name:heading,level:1})).toBeVisible();
    const link=page.getByRole("link",{name:new RegExp(label)});
    await expect(link).toHaveCount(1); await expect(link).toHaveAttribute("href",SPONSOR_URL);
    await expect(link).toHaveAttribute("target","_blank");
    await expect(link).toHaveAttribute("rel",/noopener noreferrer/);
    await expect(link).toHaveAttribute("aria-describedby","sponsor-note");
    for(const width of [320,390,1280]) {
      await page.setViewportSize({width,height:844});
      await expect(link).toBeVisible();
      const rect=await link.boundingBox();expect(rect?.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    await link.focus(); await expect(link).toBeFocused();
    const [popup]=await Promise.all([context.waitForEvent("page"),link.press("Enter")]);
    await popup.waitForLoadState(); await expect(popup).toHaveURL(SPONSOR_URL);
    expect(firstRequest).toEqual({url:SPONSOR_URL,referer:undefined});
    expect(await popup.evaluate(()=>window.opener)).toBeNull();
    await expect(page.getByRole("heading",{name:heading,level:1})).toBeVisible();
    await popup.close();
  });
}

test("Android는 후원 링크를 네이티브 외부 URL 처리 경로로 보낸다", async ({ page }) => {
  await page.addInitScript(() => Object.assign(window,{Capacitor:{isNativePlatform:()=>true,getPlatform:()=>"android",Plugins:{}}}));
  await page.goto("/mapo"); await page.getByRole("link",{name:"설정",exact:true}).click();
  const link=page.getByRole("link",{name:/개발 후원/});
  await expect(link).toHaveAttribute("href",SPONSOR_URL); await expect(link).toHaveAttribute("target","_self");
  await expect(link).toHaveAttribute("rel","noopener noreferrer");
});
