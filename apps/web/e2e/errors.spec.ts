import { expect, test } from "./fixtures";

// Scenario 9: unknown addresses are a 404, not a crash or an empty page.

for (const path of ["/nowhere", "/seoul/nowhere", "/nowhere/apple", "/items/0/districts", "/items/abc/districts", "/items/99999999/districts"]) {
  test(`${path} 는 404`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(404);
  });
}
