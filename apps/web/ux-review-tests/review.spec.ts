import { test, expect, saveDistrict } from "../e2e/fixtures";
import { writeFileSync } from "node:fs";
import type { Page, Locator } from "@playwright/test";

const citrus = "귤(제주산) 10개";
const pumpkin = "고구마(호박고구마) 1kg";
const basisA = "최근 4주(11/16~12/13) 평균";
const basisB = "최근 4주(11/23~12/20) 평균";
const byItem = (page: Page, name: string) => page.getByRole("article").filter({ has: page.getByRole("heading", { name, exact: true }) });
const mover = (page: Page) => page.getByRole("link", { name: new RegExp("귤\\(제주산\\) 10개") });

test.beforeEach(async ({ page }) => {
  await saveDistrict(page, "mapo");
});

test("UX-02 홈의 전체 추천 가격을 클릭하면 같은 시장 범위와 금액을 확인할 수 있다", async ({ page }) => {
  await page.goto("/mapo/potato");
  await page.getByRole("tab", { name: "대형마트" }).click();
  await expect(page.getByRole("tab", { name: "대형마트" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("link", { name: "홈으로" }).click();
  await expect(page.getByRole("heading", { name: "우리 동네 물가" })).toBeVisible();
  const row = mover(page);
  await expect(row).toContainText("4,579원");
  // Either return the matching scope from this link, or identify the home scope
  // explicitly before retaining a different selected market; do not prescribe a fix.
  const homeScopeText = await page.locator("body").innerText();
  const homeScopeIdentified = /전체\s*시장\s*기준|시장\s*유형[:：]?\s*전체/.test(homeScopeText);
  await row.click();
  const card = byItem(page, citrus);
  await expect(card).toBeVisible();
  // Recommendation comes from the all-market stat. A previous unrelated mart
  // preference must not silently give a different scope for a specific recommendation.
  const actual = { market: await page.getByRole("tab", { selected: true }).innerText(), text: await card.innerText() };
  console.log("UX-02 actual:", { ...actual, homeScopeIdentified });
  const sameScopeAndAmount = actual.market === "전체" && actual.text.includes("4,579원");
  expect(sameScopeAndAmount || homeScopeIdentified, "홈 추천 가격과 동일 범위/금액이 연결되거나 홈 전체 시장 범위가 명확히 표시된다").toBeTruthy();
});

test("UX-03 상세의 등락에 직전 4주 기준이 화면에 보인다", async ({ page }) => {
  await page.goto("/mapo/potato");
  await expect(byItem(page, pumpkin)).toContainText("+1.3%");
  await expect(byItem(page, pumpkin)).toContainText("평소보다 2% 저렴");
  await expect(page.getByRole("main")).toContainText(basisA);
  await expect(page.getByRole("main"), "등락은 직전 4주 대비임을 명시").toContainText("직전 4주 대비");
});

test("UX-03 구별 비교 목록의 등락 열에 직전 4주 기준이 보인다", async ({ page }) => {
  await page.goto("/items/11/districts");
  await expect(page.getByRole("heading", { name: citrus, exact: true })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("-10.3%");
  await expect(page.getByRole("main")).toContainText(basisA);
  await expect(page.getByRole("main"), "구별 가격 우측 등락률 기준").toContainText("직전 4주 대비");
});

test("UX-04 직접 품목명 검색 일치가 그룹만 일치하는 감자보다 우선한다", async ({ page }) => {
  await page.goto("/mapo");
  await page.getByRole("searchbox", { name: "품목 검색" }).fill("고구마");
  const results = page.getByRole("search").getByRole("link");
  await expect(results).toHaveCount(3);
  const names = await results.allTextContents();
  console.log("UX-04 search results:", names);
  expect(names[0], "직접 일치 품목명 우선").toMatch(/^고구마\(/);
});

test("UX-04 개별 검색 결과를 클릭하면 선택한 호박고구마를 다시 스크롤하며 찾을 필요가 없다", async ({ page }) => {
  await page.goto("/mapo");
  await page.getByRole("searchbox", { name: "품목 검색" }).fill("고구마");
  await page.getByRole("search").getByRole("link", { name: /고구마\(호박고구마\) 1kg/ }).click();
  const card = byItem(page, pumpkin);
  // All the items are rendered without ambiguous selectors; assert the actual
  // requested card is in view (not hidden off-screen behind unrelated cards).
  await expect(card).toBeAttached();
  await expect(page.getByRole("heading", { name: "감자·고구마", exact: true })).toBeVisible();
  const geom = await card.evaluate(e => ({ top: e.getBoundingClientRect().top, bottom: e.getBoundingClientRect().bottom, viewport: innerHeight, scrollY }));
  console.log("UX-04 target geometry:", geom);
  await expect(card, "클릭한 품목의 카드가 읽을 수 있는 위치에 온다").toBeInViewport({ ratio: 0.8 });
});

test("UX-04 검색 팝오버 외부 클릭이 검색 결과를 닫는다", async ({ page }) => {
  await page.goto("/mapo");
  const search = page.getByRole("searchbox", { name: "품목 검색" });
  await search.fill("고구마");
  const list = page.getByRole("listbox");
  await expect(list).toBeVisible();
  await page.getByRole("heading", { name: "우리 동네 물가" }).click();
  await expect(list, "사용자가 입력 영역을 벗어나면 결과 목록이 닫힌다").toBeHidden();
});

test("UX-04 검색 결과의 방향키 탐색이 실제 결과 선택 또는 포커스로 이어진다", async ({ page }) => {
  await page.goto("/mapo");
  const search = page.getByRole("searchbox", { name: "품목 검색" });
  await search.fill("고구마");
  await expect(page.getByRole("listbox")).toBeVisible();
  await search.press("ArrowDown");
  const activeResult = await search.evaluate(input => {
    const popup = document.getElementById(input.getAttribute("aria-controls") ?? "");
    const activeId = input.getAttribute("aria-activedescendant");
    return !!(popup && (popup.contains(document.activeElement) || (activeId && popup.contains(document.getElementById(activeId)))));
  });
  expect(activeResult, "방향키가 활성 검색 결과를 지정하거나 결과에 포커스를 준다").toBeTruthy();
});

test("UX-05 짧은 생활용품 패널 끝에 다른 탭 높이만큼 빈 공간이 남지 않는다", async ({ page }) => {
  await page.goto("/mapo");
  await page.getByRole("tab", { name: "생활용품" }).click();
  await expect(page.getByRole("tab", { name: "생활용품" })).toHaveAttribute("aria-selected", "true");
  const panel = page.getByRole("list", { name: "생활용품", exact: true });
  await expect(panel.getByRole("link")).toHaveCount(3);
  // Reading geometric bottom padding verifies the panel itself rather than
  // failing because a phone's screen is smaller or an element is temporarily moving.
  const gap = await panel.evaluate(e => {
    const rect = e.getBoundingClientRect();
    const last = Math.max(...[...e.querySelectorAll("a")].map(a => a.getBoundingClientRect().bottom));
    return { panel: rect.height, blank: rect.bottom - last, padding: parseFloat(getComputedStyle(e).paddingBottom) };
  });
  console.log("UX-05 short panel:", gap);
  expect(gap.blank, "마지막 타일 아래에 실질적인 다른 탭의 공백이 남지 않는다").toBeLessThanOrEqual(gap.padding + 80);
});

test("UX-05 비선택 분류 링크는 접근성 탐색 대상에서 제외된다", async ({ page }) => {
  await page.goto("/mapo");
  const region = page.getByRole("region", { name: "품목 분류" });
  await expect(region.getByRole("tab", { name: "채소" })).toHaveAttribute("aria-selected", "true");
  await expect(region.getByRole("link", { name: "감자·고구마" })).toBeVisible();
  // getByRole excludes inaccessible nodes by default, so this is a real role exposure check.
  await expect(region.getByRole("link", { name: "귤·오렌지", exact: true }), "선택하지 않은 과일 패널 링크를 읽거나 방문하지 않는다").toHaveCount(0);
});

test("UX-05 채소 탭에서 오른쪽 방향키를 누르면 다음 탭 과일로 포커스 또는 선택이 이동한다", async ({ page }) => {
  await page.goto("/mapo");
  const veg = page.getByRole("tab", { name: "채소" });
  const next = page.getByRole("tab", { name: "과일" });
  await expect(veg).toHaveAttribute("aria-selected", "true");
  await veg.press("ArrowRight");
  const actual = await next.evaluate(e => ({ focused: e === document.activeElement, selected: e.getAttribute("aria-selected") === "true" }));
  console.log("UX-05 tab navigation:", actual);
  expect(actual.focused || actual.selected, "탭 방향키 탐색").toBeTruthy();
});

async function contrast(locator: Locator) {
  return locator.evaluate(el => {
    function rgb(value: string): [number, number, number, number] {
      const match = value.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/);
      if (!match) throw new Error("unexpected computed color: " + value);
      return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])];
    }
    const fg = rgb(getComputedStyle(el).color);
    let bg = [255, 255, 255, 1];
    // Public component's colors in this fixture are opaque or transparent;
    // composite ancestor solid backgrounds rather than assuming a named token.
    const ancestors: Element[] = [];
    for (let e: Element | null = el; e; e = e.parentElement) ancestors.unshift(e);
    for (const e of ancestors) {
      const c = rgb(getComputedStyle(e).backgroundColor);
      bg = c.slice(0, 3).map((v, i) => v * c[3] + bg[i]! * (1 - c[3])).concat([1]);
    }
    const l = (v: number[]) => v.slice(0, 3).map(x => x / 255).map(x => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4).reduce((n, x, i) => n + x * [0.2126, 0.7152, 0.0722][i]!, 0);
    const a = l(fg), b = l(bg);
    return { fg, bg, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), size: getComputedStyle(el).fontSize };
  });
}

test("UX-06 홈 기준 기간의 실제 표시 텍스트 대비는 일반 문자 4.5:1 이상이다", async ({ page }) => {
  await page.goto("/mapo");
  const label = page.getByText(/최근 4주\(11\/16~12\/13\) 평균 · 직전 4주 대비/);
  await expect(label).toBeVisible();
  const actual = await contrast(label);
  console.log("UX-06 basis contrast:", actual);
  expect(actual.ratio, "일반 텍스트 대비 (WCAG 2.2 SC 1.4.3)").toBeGreaterThanOrEqual(4.5);
});

test("UX-06 홈 비쌈 퍼센트의 실제 표시 텍스트 대비는 일반 문자 4.5:1 이상이다", async ({ page }) => {
  await page.goto("/mapo");
  const label = page.getByText("20% 비쌈", { exact: true });
  await expect(label).toBeVisible();
  const actual = await contrast(label);
  console.log("UX-06 up contrast:", actual);
  expect(actual.ratio, "일반 텍스트 대비 (WCAG 2.2 SC 1.4.3)").toBeGreaterThanOrEqual(4.5);
});

test("UX-01 주간 A→B 갱신 후 같은 품목과 시장의 홈·상세·구별 가격은 같은 기간과 금액이다", async ({ page, browser, request }) => {
  const state = process.env.PV_UX_FIXTURE_STATE!;
  const secret = process.env.REVALIDATE_SECRET!;
  await page.goto("/mapo");
  await expect(page.getByText(new RegExp(basisA.replace(/[()]/g, "\\$&")))).toBeVisible();
  await expect(mover(page)).toContainText("4,579원");
  await mover(page).click();
  await expect(byItem(page, citrus)).toContainText("4,579원");
  await byItem(page, citrus).getByRole("link", { name: "구별 가격 보기 ›" }).click();
  await expect(page.getByRole("heading", { name: citrus, exact: true })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: /^마포구/ })).toContainText("4,579원");
  // The real Next route invalidates the caches after the single fixture data
  // generation changes. No request interception, no path-specific stale fixture.
  writeFileSync(state, "B");
  try {
    const invalidate = await request.post("/api/revalidate", { headers: { Authorization: "Bearer " + secret } });
    expect(invalidate.ok(), "실제 로컬 revalidate route").toBeTruthy();
    expect(await invalidate.json()).toMatchObject({ revalidated: true });
    const context = await browser.newContext({ locale: "ko-KR", viewport: { width: 390, height: 844 } });
    const fresh = await context.newPage();
    try {
      // Wait for a real B home, the prerequisite observed in the review; stale
      // while-revalidate can serve A once. No direct regeneration of detail.
      await expect.poll(async () => {
        await fresh.goto("/mapo");
        return fresh.locator("header").innerText();
      }, { timeout: 30_000, intervals: [250, 500, 1000] }).toContain(basisB);
      await expect(mover(fresh)).toContainText("4,694원");
      await mover(fresh).click();
      const card = byItem(fresh, citrus);
      await expect(card).toBeAttached();
      await expect(fresh.getByRole("tab", { name: "전체" })).toHaveAttribute("aria-selected", "true");
      const detail = { basis: await fresh.getByRole("main").innerText(), card: await card.innerText() };
      console.log("UX-01 post-rotation detail:", detail);
      expect.soft(detail.basis, "B home → detail basis").toContain(basisB);
      expect.soft(detail.card, "B home → detail price").toContain("4,694원");
      await card.getByRole("link", { name: "구별 가격 보기 ›" }).click();
      await expect(fresh.getByRole("heading", { name: citrus, exact: true })).toBeVisible();
      const district = fresh.getByRole("main").getByRole("link", { name: /^마포구/ });
      await expect(district).toBeAttached();
      console.log("UX-01 post-rotation districts:", { basis: await fresh.locator("main p").innerText(), mapo: await district.innerText() });
      await expect.soft(fresh.getByRole("main"), "B home → districts basis").toContainText(basisB);
      await expect.soft(district, "B home → districts price").toContainText("4,694원");
    } finally { await context.close(); }
  } finally {
    writeFileSync(state, "A");
    await request.post("/api/revalidate", { headers: { Authorization: "Bearer " + secret } });
  }
});
