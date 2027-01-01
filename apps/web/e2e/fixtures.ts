import { test as base, expect, type Page } from "@playwright/test";

/** Every test fails on an uncaught error in the page (hydration mismatch, crashed client code). */
export const test = base.extend<{ pageErrors: Error[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: Error[] = [];
      page.on("pageerror", (e) => errors.push(e));
      await use(errors);
      expect(errors, "uncaught errors in the page").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Data-backed district routes may need an on-demand server response before the URL changes. */
export const DISTRICT_NAVIGATION_TIMEOUT = 15_000;

/** Start with 우리 동네 already saved (what a returning user has). */
export async function saveDistrict(page: Page, slug: string) {
  await page.addInitScript((value) => {
    if (!window.localStorage.getItem("pv.district")) window.localStorage.setItem("pv.district", value);
  }, slug);
}

export function stored(page: Page, key: string) {
  return page.evaluate((k) => window.localStorage.getItem(k), key);
}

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
/** The category grid on a home screen: tab panels of group tiles. */
export function groupTiles(page: Page) {
  return page.getByRole("region", { name: "품목 분류" }).getByRole("link");
}

/**
 * Open the first group of the first category from a home screen. The slug comes from the
 * page, never from the test, so new or renamed groups don't break anything.
 */
export async function openFirstGroup(page: Page, options?: { timeout: number }) {
  await expect(page.getByRole("tab", { selected: true }).first()).toBeVisible();
  const panel = page.getByRole("region", { name: "품목 분류" }).getByRole("tabpanel").getByRole("list");
  const tile = panel.getByRole("link").first();
  const href = await tile.getAttribute("href");
  const name = (await tile.innerText()).trim();
  await tile.click();
  await expect(page).toHaveURL(href!, options);
  return { href: href!, name, slug: href!.split("/").pop()! };
}

/**
 * Open `path` in a new tab whose history starts there, like a link shared from a chat app
 * or the Android app's first load. (`newPage()` + `goto` keeps an about:blank entry before it,
 * so `history.length` would be 2.)
 */
export async function openDirect(from: Page, path: string): Promise<Page> {
  const [popup] = await Promise.all([
    from.context().waitForEvent("page"),
    from.evaluate((url) => window.open(url, "_blank", "noopener"), path),
  ]);
  await popup.waitForLoadState();
  return popup;
}

/** First run (spec 006): turn the intro cards with 다음 to the last one, where 우리 동네 is picked. */
export async function toDistrictCard(page: Page, lang: "ko" | "en" = "ko") {
  const t =
    lang === "ko"
      ? { first: "서울 생필품 물가를 한눈에", next: "다음", second: "지금 살 때인지 알려 드려요, 2 / 3", third: "우리 동네부터 볼까요?, 3 / 3" }
      : { first: "Seoul grocery prices at a glance", next: "Next", second: "Know when to buy, 2 / 3", third: "Start with your area?, 3 / 3" };
  await expect(page.getByRole("heading", { name: t.first })).toBeVisible();
  await page.getByRole("button", { name: t.next, exact: true }).click();
  await expect(page.getByText(t.second)).toBeAttached();
  await page.getByRole("button", { name: t.next, exact: true }).click();
  await expect(page.getByText(t.third)).toBeAttached();
}
