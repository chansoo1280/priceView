import { expect, test, toDistrictCard } from "./fixtures";

test("iOS 앱에서 동네를 찾고 설정에는 현재 버전만 표시한다", async ({ page }) => {
  const androidRequests: string[] = [];
  page.on("request", req => { if(req.url().includes("/api/app-policy/android")) androidRequests.push(req.url()); });
  await page.addInitScript(() => {
    const App = {
      getInfo: async () => ({version: "1.0", build:"1"}),
      addListener: async () => { throw new Error("Android back listener must not run on iOS"); },
      exitApp: async () => { throw new Error("Android exit must not run on iOS"); },
    };
    const Geolocation = {
      requestPermissions: async ({permissions}: {permissions: string[]}) => {
        if (permissions.join(",") !== "location") throw new Error("iOS only requests when-in-use location");
        return {location: "granted"};
      },
      getCurrentPosition: async () => ({coords:{latitude:37.5638,longitude:126.9084}}),
    };
    const PriceViewState = {
      getPreferences: async () => ({values: {}}),
      setPreference: async ({key,value}: {key:string;value:string}) => sessionStorage.setItem("native:"+key,value),
      rememberPath: async () => {},
    };
    Object.assign(window, {Capacitor:{isNativePlatform:()=>true,getPlatform:()=>"ios",Plugins:{App,Geolocation,PriceViewState}}});
  });
  await page.goto("/");
  await toDistrictCard(page);
  await page.getByRole("button", {name:"내 위치로 찾기"}).click();
  await expect(page).toHaveURL("/mapo");
  await expect(page.getByRole("heading",{name:"우리 동네 물가"})).toBeVisible();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("native:pv.district"))).toBe("mapo");
  await page.getByRole("link",{name:"설정"}).click();
  await expect(page.getByText("현재 앱 버전")).toBeVisible();
  await expect(page.getByRole("link", {name:/개발 후원/})).toHaveCount(0);
  await expect(page.locator('a[href="https://github.com/sponsors/chansoo1280"]')).toHaveCount(0);
  await expect(page.getByText("1.0",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"업데이트 확인"})).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(androidRequests).toEqual([]);
});

test("iOS 네이티브 저장값이 있으면 재시작 때 소개를 다시 띄우지 않는다", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, {Capacitor:{isNativePlatform:()=>true,getPlatform:()=>"ios", Plugins: {
      App:{getInfo:async()=>({version:"1.0",build:"1"})},
      PriceViewState:{
        getPreferences:async()=>({values:{"pv.district":"mapo","pv.lang":"ko"}}),
        setPreference:async()=>{},rememberPath:async()=>{},
      },
    }}});
  });
  await page.goto("/");
  await expect(page).toHaveURL("/mapo");
  await expect(page.getByRole("heading",{name:"우리 동네 물가"})).toBeVisible();
  await expect(page.getByRole("button",{name:"건너뛰기"})).toHaveCount(0);
});
