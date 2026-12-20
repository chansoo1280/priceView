import { expect, test } from "./fixtures";

test("브라우저에서는 앱 정책을 요청하지 않는다", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", r => { if (r.url().includes("/api/app-policy")) requests.push(r.url()); });
  await page.goto("/settings");
  await page.getByRole("button", { name: /도움을 주신 사람들/ }).click();
  await expect(page.getByText("현재 앱 버전")).toHaveCount(0);
  expect(requests).toEqual([]);
});

for (const scenario of ["legacy", "flexible", "immediate", "unavailable", "timeout", "ready"]) {
  test("Android 업데이트 " + scenario, async ({ page }) => {
    await page.addInitScript((scenario) => {
      const listen = async () => ({ remove: async () => {} });
      const App = { addListener: listen, getInfo: async () => ({ version: "1.0.2", build: "3" }) };
      const PlayUpdate = scenario === "legacy" ? undefined : {
        addListener: listen,
        check: async () => ({ code: 5, flexible: true, immediate: scenario !== "unavailable", ready: scenario === "ready" }),
        start: async ({ immediate }: { immediate: boolean }) => {
          localStorage.setItem("flow", immediate ? "immediate" : "flexible");
          if (immediate) throw Error("cancel");
        },
        complete: async () => localStorage.setItem("flow", "ready"),
      };
      Object.assign(window, { Capacitor: { isNativePlatform: () => true, Plugins: { App, PlayUpdate } } });
    }, scenario);
    let mode = "enforce";
    await page.route("**/api/app-policy/android", async route => {
      if (scenario === "timeout") return;
      await route.fulfill({ json: { schemaVersion: 1, minimumVersionCode: scenario === "flexible" ? 3 : 4,
        latestVersionCode: 5, latestVersionName: "1.0.4", mode } });
    });
    await page.goto("/settings");
    const dialog = page.getByRole("dialog");
    const check = page.getByRole("button", { name: "업데이트 확인" });
    await expect(page.getByText("1.0.2", { exact: true })).toBeVisible();
    if (["legacy", "unavailable", "timeout"].includes(scenario)) {
      await check.click();
      await expect(page.getByRole("status")).toContainText(/확인할 수 없어요|사용할 수 없어요/);
      await expect(dialog).toHaveCount(0);
      return;
    }
    if (scenario === "flexible") {
      await dialog.getByText("나중에").click();
      await page.reload();
      await expect(page.getByText("1.0.4", { exact: true })).toBeVisible();
      await expect(dialog).toHaveCount(0);
      await check.click();
    }
    await dialog.getByRole("button", { name: scenario === "ready" ? "다시 시작하여 설치" : "업데이트" }).click();
    expect(await page.evaluate(() => localStorage.getItem("flow"))).toBe(scenario);
    if (scenario === "immediate") {
      await expect(dialog.getByRole("alert")).toBeVisible();
      mode = "off";
      await dialog.getByText("다시 확인").click();
    }
    await expect(dialog).toHaveCount(0);
  });
}
