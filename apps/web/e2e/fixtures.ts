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
