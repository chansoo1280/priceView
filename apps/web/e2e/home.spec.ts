import type { Page } from "@playwright/test";
import { expect, groupTiles, saveDistrict, stored, test } from "./fixtures";

/**
 * Wait for the selected, visible category panel to align after hydration or district navigation.
 * No click or storage mutation: an incorrect default selection remains a test failure.
 */
export async function expectActiveCategory(page: Page, regionName: string, category: string) {
  const region = page.getByRole("region", { name: regionName });
  const tab = region.getByRole("tab", { name: category, exact: true });
  const panel = region.getByRole("tabpanel", { name: category, exact: true });
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByRole("link").first()).toBeInViewport();
  await expect.poll(() => panel.evaluate(el => {
    const track = el.parentElement!;
    const selected = track.parentElement?.querySelector('[role="tab"][aria-selected="true"]');
    return {
      selectedMatches: selected?.getAttribute("aria-controls") === el.id,
      aligned: Math.abs(el.getBoundingClientRect().left - track.getBoundingClientRect().left) < 1,
      heightMatches: Math.abs(track.clientHeight - (el as HTMLElement).offsetHeight) < 2,
      scrollLeft: track.scrollLeft,
      trackWidth: track.clientWidth,
      panelLeft: el.getBoundingClientRect().left,
      trackLeft: track.getBoundingClientRect().left,
      panelHeight: (el as HTMLElement).offsetHeight,
      trackHeight: track.clientHeight,
    };
  }), { message: "expected active category is aligned and owns the visible track" }).toMatchObject({
    selectedMatches: true, aligned: true, heightMatches: true,
  });
  await expect(tab).toHaveAttribute("aria-selected", "true");
}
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
  const favorite = page.getByRole("tab", { name: "즐겨찾기" });
  await expect(favorite).toHaveText("");
  await expect(favorite).toHaveAccessibleName("즐겨찾기");
  await favorite.click();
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

test("첫 진입과 동네 변경 후에는 첫 실제 카테고리인 채소와 품목군이 일치한다", async ({ page }) => {
  await page.goto("/mapo");
  await expectActiveCategory(page, "품목 분류", "채소");
  await page.getByRole("combobox", { name: "동네 선택" }).selectOption({ label: "서울 전체" });
  await expect(page).toHaveURL("/seoul");
  await expectActiveCategory(page, "품목 분류", "채소");
});
test.describe("동작 줄이기: 지역 이동 전후 첫 카테고리와 실제 패널 정렬", () => {
  test.use({ reducedMotion: "reduce", deviceScaleFactor: 1 });
  for (const profile of [
    { prefix: "", region: "품목 분류", category: "채소", district: "동네 선택", seoul: "서울 전체" },
    { prefix: "/en", region: "Categories", category: "Vegetables", district: "Choose a district", seoul: "All of Seoul" },
    { prefix: "/ja", region: "カテゴリー", category: "野菜", district: "区を選ぶ", seoul: "ソウル全体" },
  ]) {
    for (const width of [320, 390, 1280]) {
      test.describe(`${profile.prefix || "/ko"} · ${width}px`, () => {
        test.use({ viewport: { width, height: width === 320 ? 568 : 844 }, isMobile: width !== 1280, hasTouch: width !== 1280 });
        test("첫 카테고리 정렬 유지", async ({ page }) => {
          await page.goto(profile.prefix + "/mapo");
          await expectActiveCategory(page, profile.region, profile.category);
          await page.getByRole("combobox", { name: profile.district }).selectOption({ label: profile.seoul });
          await expect(page).toHaveURL(profile.prefix + "/seoul");
          await expectActiveCategory(page, profile.region, profile.category);
        });
      });
    }
  }
});
test("가로 스와이프 후에는 다음 품목 카테고리가 선택된다", async ({ page }) => {
  await page.goto("/mapo");
  await expectActiveCategory(page, "품목 분류", "채소");
  const panel = page.getByRole("tabpanel", { name: "채소" });
  const box = (await panel.boundingBox())!;
  const y = Math.round(Math.min(box.y + 90, (page.viewportSize()?.height ?? 844) - 25));
  const startX = Math.round(box.x + box.width * 0.86);
  const endX = Math.round(box.x + box.width * 0.12);
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: startX, y }] });
    for (let step = 1; step <= 8; step++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove", touchPoints: [{ x: Math.round(startX + (endX - startX) * step / 8), y }],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expectActiveCategory(page, "품목 분류", "과일");
  } finally {
    await cdp.detach();
  }
});
test("선택 탭과 실제 스냅 위치는 일치하고 화면 크기를 바꿔도 유지된다", async ({ page }) => {
  await page.goto("/mapo");
  await expectActiveCategory(page, "품목 분류", "채소");
  const region = page.getByRole("region", { name: "품목 분류" });
  const fruit = region.getByRole("tab", { name: "과일" });
  const frames = region.evaluate(async el => {
    const track = el.querySelector('[role="tabpanel"]')!.parentElement!;
    const samples: { left: number; width: number; selected: string | null }[] = [];
    const start = performance.now();
    await new Promise<void>(resolve => {
      const sample = () => {
        samples.push({
          left: track.scrollLeft, width: track.clientWidth,
          selected: el.querySelector('[role="tab"][aria-selected="true"]')?.textContent ?? null,
        });
        if (performance.now() - start < 850) requestAnimationFrame(sample);
        else resolve();
      };
      requestAnimationFrame(sample);
    });
    return samples;
  });
  await fruit.click();
  const samples = await frames;
  expect(samples.some(frame => frame.left > frame.width + 2 && frame.left < frame.width * 2 - 2)).toBe(true);
  expect(samples.filter(frame => frame.selected === "과일" && Math.abs(frame.left - frame.width * 2) > 2)).toEqual([]);
  await expectActiveCategory(page, "품목 분류", "과일");
  for (const width of [320, 390, 480]) {
    await page.setViewportSize({ width, height: 844 });
    await expectActiveCategory(page, "품목 분류", "과일");
  }
});
test("초기 JS 로딩 전후에도 채소가 실제 첫 화면에 표시된다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let resumeScripts!: () => void;
  const hydrationGate = new Promise<void>(resolve => { resumeScripts = resolve; });
  await page.route("**/_next/static/chunks/**", async route => {
    if (route.request().resourceType() === "script") await hydrationGate;
    await route.continue();
  });
  const region = page.getByRole("region", { name: "품목 분류" });
  try {
    // Real server-rendered first state, while the app's own script chunks are pending.
    await page.goto("/mapo", { waitUntil: "commit" });
    await expect(region.getByRole("tab", { name: "채소", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(region.getByRole("tabpanel", { name: "채소" }).getByRole("link").first()).toBeInViewport();
  } finally {
    resumeScripts();
  }
  await page.waitForLoadState("load");
  await expectActiveCategory(page, "품목 분류", "채소");
  await expect.poll(() => region.getByRole("tabpanel", { name: "채소" }).evaluate(panel => {
    const track = panel.parentElement!;
    return { aligned: Math.abs(track.scrollLeft - track.clientWidth) <= 2 };
  })).toMatchObject({ aligned: true });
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

test("품목 검색은 이름에 직접 일치하는 결과가 먼저이고 방향키와 Enter로 이동한다", async ({ page }) => {
  await page.goto("/mapo");
  const search = page.getByRole("searchbox", { name: "품목 검색" });
  await search.fill("고구마");
  const first = page.getByRole("search").getByRole("link").first();
  await expect(first).toContainText(/고구마/);
  const href = await first.getAttribute("href");
  await search.press("ArrowDown");
  await expect(first).toBeFocused();
  await first.press("ArrowUp");
  await expect(search).toBeFocused();
  await search.press("Enter");
  await expect(page).toHaveURL(href!);
});

test("검색 Escape는 결과를 숨기고 키보드 포커스를 검색창으로 돌려준다", async ({ page }) => {
  await page.goto("/mapo");
  const search = page.getByRole("searchbox", { name: "품목 검색" });
  await search.fill("고구마");
  await search.press("ArrowDown");
  const first = page.getByRole("search").getByRole("link").first();
  await expect(first).toBeFocused();
  await first.press("Escape");
  await expect(search).toBeFocused();
  await expect(page.getByRole("search").getByRole("link")).toHaveCount(0);
});

test("품목 분류 탭의 방향키 전환과 빈 즐겨찾기에는 긴 여백이 없다", async ({ page }) => {
  await page.goto("/mapo");
  const region = page.getByRole("region", { name: "품목 분류" });
  const category = region.getByRole("tab", { name: "채소", exact: true });
  const fruits = region.getByRole("tab", { name: "과일", exact: true });
  await category.focus();
  await category.press("ArrowRight");
  await expect(fruits).toHaveAttribute("aria-selected", "true");
  await expect(fruits).toBeFocused();
  await expect(region.getByRole("tabpanel")).toHaveCount(1);
  await expect(region.getByRole("tabpanel")).toHaveAccessibleName("과일");
  await fruits.press("Home");
  const favorites = region.getByRole("tab", { name: "즐겨찾기" });
  await expect(favorites).toHaveAttribute("aria-selected", "true");
  const empty = page.getByText("품목 화면에서 ☆를 누르면 여기에 모여요.");
  await expect(empty).toBeInViewport();
  const panel = region.getByRole("tabpanel");
  const size = await panel.boundingBox();
  expect(size?.height).toBeLessThan(240);
  await expect.poll(() => panel.evaluate((el) => Math.max(0, document.documentElement.scrollHeight - Math.max(innerHeight, el.getBoundingClientRect().bottom + scrollY)))).toBeLessThan(24);
});

test("가격 동향 모달에서 닫기와 Escape 후 원래 버튼으로 돌아온다", async ({ page }) => {
  await page.goto("/mapo");
  const trigger = page.getByRole("button", { name: "가격 동향" });
  const dialog = page.getByRole("dialog", { name: "가격 동향" });
  await expect(page.getByRole("heading", { name: /지금 (싼|비싼) 품목/ })).toHaveCount(0);
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "지금 싼 품목 · 평소 대비" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "지금 비싼 품목 · 평소 대비" })).toBeVisible();
  const close = dialog.getByRole("button", { name: "닫기" });
  await expect(close).toBeFocused();
  await close.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await close.click();
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("상단 조작은 고정되고 통계는 스크롤에 따라 자연스럽게 지나가며 품목 리스트는 밀리지 않는다", async ({ page }) => {
  await page.goto("/mapo");
  const header = page.getByRole("banner");
  const main = page.getByRole("main");
  const search = page.getByRole("searchbox", { name: "품목 검색" });
  const trends = page.getByRole("button", { name: "가격 동향" });
  await expect(trends).toBeInViewport();
  const geometry = () => main.evaluate(el => ({
    documentTop: el.getBoundingClientRect().top + scrollY,
    viewportTop: el.getBoundingClientRect().top,
    documentHeight: document.documentElement.scrollHeight,
    y: scrollY,
  }));
  const before = await geometry();
  const headerHeight = (await header.boundingBox())!.height;

  await page.mouse.move(180, 700);
  await page.mouse.wheel(0, 300);
  await expect.poll(async () => (await geometry()).y).toBeGreaterThan(150);
  await expect(trends).not.toBeInViewport();
  await expect(search).toBeInViewport();
  await expect(page.getByRole("heading", { name: "우리 동네 물가" })).toBeInViewport();
  await expect(page.getByRole("combobox", { name: "동네 선택" })).toBeInViewport();
  await expect(page.getByRole("button", { name: "내 위치로 동네 찾기" })).toBeInViewport();
  await expect(page.getByRole("link", { name: "설정" })).toBeInViewport();

  // Sample during the former 220ms animation window, not just after it.
  const stable = await main.evaluate(async (el) => {
    const rows: { top: number; height: number }[] = [];
    const start = performance.now();
    await new Promise<void>(resolve => {
      const frame = () => {
        rows.push({ top: el.getBoundingClientRect().top + scrollY, height: document.documentElement.scrollHeight });
        if (performance.now() - start < 300) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
    return rows;
  });
  expect(stable.every(row => Math.abs(row.top - before.documentTop) < 1 && row.height === before.documentHeight)).toBe(true);
  expect(Math.abs((await header.boundingBox())!.height - headerHeight)).toBeLessThan(1);

  const down = await geometry();
  await page.mouse.wheel(0, -25);
  await expect.poll(async () => (await geometry()).y).toBeLessThan(down.y - 10);
  const up = await geometry();
  // A small upward drag may move the content only by its scroll delta; it does not reopen a spacer.
  expect(Math.abs(up.documentTop - down.documentTop)).toBeLessThan(1);
  expect(Math.abs((up.viewportTop - down.viewportTop) + (up.y - down.y))).toBeLessThan(1);
  expect(up.documentHeight).toBe(before.documentHeight);
  await expect(trends).not.toBeInViewport();

  await page.mouse.wheel(0, 6000);
  const bottom = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await expect.poll(async () => (await geometry()).y).toBe(bottom);
  expect((await geometry()).documentHeight).toBe(before.documentHeight);

  // A keyboard user can still reach the naturally scrolled-away statistics button.
  await search.focus();
  await search.press("Tab");
  await expect(trends).toBeFocused();
  await expect.poll(async () => (await trends.boundingBox())!.y).toBeGreaterThanOrEqual(headerHeight);

  await page.mouse.wheel(0, -6000);
  await expect.poll(async () => (await geometry()).y).toBe(0);
  await expect(trends).toBeInViewport();
  await trends.click();
  await expect(page.getByRole("dialog", { name: "가격 동향" })).toBeVisible();
  await page.getByRole("button", { name: "닫기" }).click();
  await expect(trends).toBeFocused();
});

test("검색어를 빠르게 바꿔도 즉시 현재 검색 결과를 표시하고 가짜 로딩 상태가 없다", async ({ page }) => {
  await page.goto("/mapo");
  const search = page.getByRole("searchbox", { name: "품목 검색" });
  const links = page.getByRole("search").getByRole("link");
  const loadingStates = search.evaluate(async input => {
    const states: string[] = [];
    const observer = new MutationObserver(() => states.push(input.getAttribute("aria-busy") ?? "false"));
    observer.observe(input, { attributes: true, attributeFilter: ["aria-busy"] });
    await new Promise<void>(resolve => setTimeout(resolve, 850));
    observer.disconnect();
    return states;
  });
  await search.fill("고구마");
  await expect(links.first()).toContainText("고구마");
  await expect(search).not.toHaveAttribute("aria-busy", "true");
  await search.fill("사과");
  await expect(links.first()).toContainText("사과");
  await expect(search).not.toHaveAttribute("aria-busy", "true");
  await search.clear();
  await expect(links).toHaveCount(0);
  expect(await loadingStates).not.toContain("true");
});
test("Android 뒤로가기 이벤트는 가격 동향 모달만 닫고 종료를 예약하지 않는다", async ({ page }) => {
  await page.addInitScript(() => {
    const handlers: Array<(e: { canGoBack: boolean }) => void> = [];
    const App = {
      addListener: async (name: string, fn: (e: { canGoBack: boolean }) => void) => {
        if (name === "backButton") handlers.push(fn);
        return { remove: async () => { const i = handlers.indexOf(fn); if (i >= 0) handlers.splice(i, 1); } };
      },
      getInfo: async () => ({ version: "1.0.4", build: "5" }),
      exitApp: async () => { sessionStorage.setItem("exited", "true"); },
    };
    Object.assign(window, {
      Capacitor: { isNativePlatform: () => true, Plugins: { App } },
      simulateNativeBack: () => handlers.forEach(fn => fn({ canGoBack: true })),
    });
  });
  await page.route("**/api/app-policy/android", route => route.fulfill({ json: { schemaVersion: 1, minimumVersionCode: 1, latestVersionCode: 5, latestVersionName: "1.0.4", mode: "off" } }));
  await page.goto("/mapo");
  await page.getByRole("button", { name: "가격 동향" }).click();
  const dialog = page.getByRole("dialog", { name: "가격 동향" });
  await expect(dialog).toBeVisible();
  await page.evaluate(() => (window as unknown as { simulateNativeBack: () => void }).simulateNativeBack());
  await expect(dialog).not.toBeVisible();
  await expect(page).toHaveURL("/mapo");
  expect(await page.evaluate(() => sessionStorage.getItem("exited"))).toBeNull();
  await expect(page.getByText(/한 번 더.*종료/)).toHaveCount(0);
});

test("카테고리 슬라이드 중 이전 품목이 잘리지 않고 도착 후 빈 패널 높이에 맞춘다", async ({ page }) => {
  await page.goto("/mapo");
  const region = page.getByRole("region", { name: "품목 분류" });
  const vegetables = region.getByRole("tab", { name: "채소", exact: true });
  const favorites = region.getByRole("tab", { name: "즐겨찾기", exact: true });
  await expect(vegetables).toHaveAttribute("aria-selected", "true");

  const capture = async (click: () => Promise<void>) => {
    // Inspect the rendered panel geometry over the real user-visible slide, not internal state.
    const samples = region.evaluate(async (element) => {
      const track = element.querySelector('[role="tabpanel"]')?.parentElement;
      if (!track) throw Error("category track missing");
      const rows: { left: number; width: number; clipped: boolean; height: number; visibleHeight: number }[] = [];
      const start = performance.now();
      await new Promise<void>((resolve) => {
        const frame = () => {
          const width = track.clientWidth;
          const left = track.scrollLeft;
          const height = track.getBoundingClientRect().height;
          const visible = Array.from(track.children).filter((_, i) =>
            Math.min((i + 1) * width, left + width) - Math.max(i * width, left) > 1,
          );
          const visibleHeight = Math.max(...visible.map((panel) => (panel as HTMLElement).offsetHeight));
          rows.push({ left, width, height, visibleHeight, clipped: visibleHeight > height + 1 });
          if (performance.now() - start < 850) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      });
      return rows;
    });
    await click();
    const frames = await samples;
    expect(frames.some((f) => f.left > 2 && f.left < f.width - 2)).toBe(true);
    expect(frames.filter((f) => f.clipped)).toEqual([]);
    const final = frames.at(-1)!;
    expect(Math.abs(final.height - final.visibleHeight)).toBeLessThan(2);
  };
  await capture(() => favorites.click());
  await expect(favorites).toHaveAttribute("aria-selected", "true");
  await expect(region.getByRole("tabpanel")).toHaveAccessibleName("즐겨찾기");
  await capture(() => vegetables.click());
  await expect(vegetables).toHaveAttribute("aria-selected", "true");
});
