// Node checks for what Maestro can't judge (docs/android-native-e2e-plan.md 3-1, 3-2, 3-5):
// status bar pixels and safe-area layout (N-01..N-05), requested permissions (N-10) and the
// portrait lock (N-40). Reads the page through the WebView's DevTools socket (debug builds).
//
//   node e2e/checks/native.mjs [filter]       e.g. `node e2e/checks/native.mjs N-0`
import { dismissErrorDialogs, isForeground, launch, PKG, screencap, setAirplane, shell, sleep, statusBarHeight, waitFor } from "../lib/adb.mjs";
import { connectWebView } from "../lib/cdp.mjs";
import { assert, run, test } from "../lib/harness.mjs";
import { decodePng } from "../lib/png.mjs";

const SURFACE = [0xec, 0xed, 0xef]; // header colour painted behind the status bar
const BG = [0xe4, 0xe6, 0xe9]; // page background (동네 선택 화면)

const near = (a, b, tol = 3) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
const luma = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Opens `path` of the loaded site in a fresh app with 우리 동네 = 마포구 (unless `district` is null). */
async function openScreen(path, { district = "mapo", heading }) {
  await launch();
  const wv = await connectWebView();
  await wv.waitFor(`!!document.querySelector("h1")`);
  const origin = await wv.evaluate("location.origin");
  if (district) await wv.evaluate(`localStorage.setItem("pv.district", ${JSON.stringify(district)})`);
  else await wv.evaluate(`localStorage.removeItem("pv.district")`);
  await wv.evaluate(`location.href = ${JSON.stringify(origin + path)}`);
  await sleep(500);
  await wv.waitFor(`document.querySelector("h1")?.textContent?.trim() === ${JSON.stringify(heading)}`);
  await waitForInsets(wv);
  return wv;
}

/** SystemBars injects --safe-area-inset-top shortly after each page load. */
async function waitForInsets(wv) {
  try {
    // 30s: a cold CI emulator took over 10s on the first page and on the offline page.
    await wv.waitFor(`parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--safe-area-inset-top")) > 0`, {
      timeout: 30_000,
    });
  } catch {
    const meta = await wv.evaluate(`document.querySelector('meta[name=viewport]')?.content`);
    throw new Error(`--safe-area-inset-top stayed 0: the WebView is not edge-to-edge (viewport meta: "${meta}", needs viewport-fit=cover)`);
  }
}

async function warmUp() {
  try {
    await launch();
    const wv = await connectWebView();
    await wv.waitFor(`!!document.querySelector("h1")`, { timeout: 90_000 });
    wv.close();
    await sleep(3000);
  } catch (e) {
    console.log(`  warm-up did not finish: ${e.message}`);
  }
}

/** N-01/N-02: status bar background colour and icon brightness from a screenshot. */
async function checkStatusBar(expected) {
  // The CI emulator (software GPU) sometimes captures a black or half-drawn frame, or still
  // the launch splash on the first cold start (run 47072268588): keep trying for ~20s.
  let error;
  for (let attempt = 0; attempt < 10; attempt++) {
    await sleep(attempt ? 2000 : 600); // let the header shadow and toast-free frame settle
    // An error dialog's dim turns the status bar grey (rgb(94,95,96), run 47651938146).
    if (attempt) dismissErrorDialogs();
    try {
      return statusBarFrame(expected);
    } catch (e) {
      error = e;
    }
  }
  throw error;
}

function statusBarFrame(expected) {
  const img = decodePng(screencap());
  const h = statusBarHeight();
  let bg = 0, dark = 0, white = 0, total = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < img.width; x++) {
      const px = img.rgb(x, y);
      total++;
      if (near(px, expected)) bg++;
      else if (luma(px) < 90) dark++;
      else if (px.every((v) => v >= 250)) white++;
    }
  }
  const sample = img.rgb(Math.round(img.width / 2), Math.round(h / 2));
  assert(bg / total > 0.75, `status bar is not #${expected.map((v) => v.toString(16)).join("")}: ${(100 * bg / total).toFixed(0)}% match, centre pixel rgb(${sample})`);
  assert(dark > 150, `status bar icons are not dark (${dark} dark pixels)`);
  assert(white < dark / 4, `status bar has light icons (${white} white vs ${dark} dark pixels)`);
}

/** N-04: the heading starts below the status bar, and the header is padded by the inset. */
async function checkBelowStatusBar(wv, container) {
  const h = statusBarHeight();
  const { top, dpr, inset, pad } = await wv.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(container)});
    return {
      top: document.querySelector("h1").getBoundingClientRect().top,
      dpr: devicePixelRatio,
      inset: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--safe-area-inset-top")),
      pad: parseFloat(getComputedStyle(el).paddingTop),
    };
  })()`);
  assert(Math.abs(inset * dpr - h) <= dpr * 1.5, `--safe-area-inset-top ${inset}px × ${dpr} ≠ status bar ${h}px`);
  assert(top * dpr >= h, `heading top ${(top * dpr).toFixed(0)}px is under the status bar (${h}px)`);
  assert(pad >= inset, `${container} padding-top ${pad}px is less than the inset ${inset}px`);
}

for (const [id, name, path, heading, container, colour, district] of [
  ["N-01", "홈", "/mapo", "우리 동네 물가", "header", SURFACE, "mapo"],
  ["N-05a", "설정", "/settings", "설정", "header", SURFACE, "mapo"],
  ["N-05b", "첫 실행 소개", "/", "알고싶은 물가 소개", "main", BG, null],
]) {
  test(`${id} ${name}: 상태바 색과 어두운 아이콘, 헤더가 상태바 아래`, async () => {
    const wv = await openScreen(path, { district, heading });
    try {
      await checkStatusBar(colour);
      await checkBelowStatusBar(wv, container);
    } finally {
      wv.close();
    }
  });
}

test("N-03 다크 모드에서도 상태바 아이콘이 어둡다", async () => {
  shell("cmd uimode night yes");
  try {
    const wv = await openScreen("/mapo", { heading: "우리 동네 물가" });
    wv.close();
    await checkStatusBar(SURFACE);
  } finally {
    shell("cmd uimode night no");
  }
});

test("N-05c 오프라인 화면: 상태바 색과 헤더 위치", async () => {
  const wv = await openScreen("/mapo", { heading: "우리 동네 물가" });
  try {
    setAirplane(true);
    await sleep(1500);
    const origin = await wv.evaluate("location.origin");
    await wv.evaluate(`location.href = ${JSON.stringify(origin + "/settings")}`).catch(() => {});
    await wv.waitFor(`document.querySelector("h1")?.textContent?.trim() === "인터넷에 연결되어 있지 않아요"`);
    await waitForInsets(wv);
    await checkStatusBar(SURFACE);
    await checkBelowStatusBar(wv, "header");
  } finally {
    setAirplane(false);
    wv.close();
  }
});

// N-20..N-23, N-25: the exit toast lasts 2s, and on a slow CI emulator one Maestro `back` alone
// took 3s, so these run here: adb key events, the toast read from the DOM.
const TOAST = "한 번 더 누르면 종료됩니다";
const toastShown = `[...document.querySelectorAll('[role=status]')].some((e) => !e.hidden && e.textContent.includes(${JSON.stringify(TOAST)}))`;
const heading = (h) => `document.querySelector("h1")?.textContent?.trim() === ${JSON.stringify(h)}`;
const pressBack = () => shell("input keyevent KEYCODE_BACK");

/**
 * The server-rendered h1 shows before React hydrates and NativeBridge registers its back
 * listener. NativeBridge's first effect writes pv.lastPath; the listener follows right after.
 * Then wait for the page to go quiet: a back key goes to the page first, and while the page was
 * still loading the CI emulator took 2.5-4s to hand each key on to the app (run 47604327969,
 * "spent 4075ms processing KeyEvent"), so two presses never landed within the 2s window.
 */
async function bridgeReady(wv) {
  await wv.waitFor(`localStorage.getItem("pv.lastPath") === location.pathname`, { timeout: 30_000 });
  await wv.waitFor(`document.readyState === "complete"`, { timeout: 30_000 });
  await pageIdle(wv);
  await sleep(500);
}

/** Resolves once the page has run no long task (>50ms) for 2s, or after 12s at most. */
function pageIdle(wv) {
  return wv
    .evaluate(`new Promise((resolve) => {
      const start = performance.now();
      let last = start;
      let obs;
      try {
        obs = new PerformanceObserver(() => { last = performance.now(); });
        obs.observe({ type: "longtask" });
      } catch {}
      const tick = () => {
        const now = performance.now();
        if (now - last > 2000 || now - start > 12000) { obs?.disconnect(); resolve(Math.round(now - start)); }
        else setTimeout(tick, 200);
      };
      tick();
    })`)
    .catch(() => sleep(1_000));
}

/**
 * Second press while the toast is up must close the app. On a slow CI emulator a key can be
 * handled seconds after it was sent, after the 2s window (runs 47134037172, 47604327969): the app
 * then shows the toast again instead of closing. When that happens (the first toast went away
 * and a new one appears), press again at once, up to twice.
 */
async function expectExit(wv) {
  pressBack();
  const deadline = Date.now() + 20_000;
  let extra = 0;
  let hidden = false;
  while (Date.now() < deadline) {
    if (!isForeground()) {
      wv.close();
      return;
    }
    // null: the page is going away with the app.
    const shown = await wv.evaluate(toastShown).catch(() => null);
    if (shown === false) hidden = true;
    else if (shown === true && hidden && extra < 2) {
      console.warn("       second back press landed after the 2s window, pressing again");
      extra++;
      hidden = false;
      pressBack();
    }
    await sleep(300);
  }
  wv.close();
  throw new Error(`Timed out waiting for app to close on the second back press (${extra} extra presses)`);
}

test("N-23 첫 실행 소개 1장: 뒤로 한 번은 토스트, 2초 안 한 번 더는 종료", async () => {
  await launch();
  const wv = await connectWebView();
  await wv.waitFor(heading("알고싶은 물가 소개"));
  await bridgeReady(wv);
  pressBack();
  // Right after a cold start the slow CI emulator took over 1.8s to deliver the key and render
  // the toast (run 47098313474). The 2s window starts when the app handles the press, i.e. when
  // the toast appears, so waiting longer for it is safe; press again as soon as it shows.
  await wv.waitFor(toastShown, { timeout: 5_000 });
  await expectExit(wv);
});

test("N-20~N-22, N-25 홈: 기록이 있어도 토스트, 2초 뒤엔 다시 토스트, 2초 안엔 종료", async () => {
  const wv = await openScreen("/mapo", { heading: "우리 동네 물가" });
  const origin = await wv.evaluate("location.origin");
  await wv.evaluate(`location.href = ${JSON.stringify(origin + "/settings")}`);
  await wv.waitFor(heading("설정"));
  await bridgeReady(wv);
  pressBack(); // 설정 → 홈, no toast
  await wv.waitFor(heading("우리 동네 물가"));
  assert(!(await wv.evaluate(toastShown)), "toast shown when going back from 설정");
  await bridgeReady(wv); // history.back may have loaded /mapo afresh
  pressBack(); // N-20, N-25: home with history behind it
  await wv.waitFor(toastShown, { timeout: 1_800 });
  assert(await wv.evaluate(heading("우리 동네 물가")), "went back instead of showing the toast");
  await wv.waitFor(`!(${toastShown})`, { timeout: 5_000 }); // N-22
  await sleep(300);
  pressBack();
  await wv.waitFor(toastShown, { timeout: 1_800 }); // toast again, app still open
  await expectExit(wv); // N-21
});

test("N-34 오프라인 화면: 뒤로 한 번은 토스트, 2초 안 한 번 더는 종료", async () => {
  // The offline page has no Capacitor bridge; MainActivity handles back there.
  setAirplane(true);
  try {
    await launch();
    const wv = await connectWebView();
    await wv.waitFor(heading("인터넷에 연결되어 있지 않아요"), { timeout: 30_000 });
    await wv.waitFor(`document.readyState === "complete"`, { timeout: 30_000 });
    await pageIdle(wv);
    pressBack();
    await wv.waitFor(toastShown, { timeout: 1_800 });
    await expectExit(wv);
  } finally {
    setAirplane(false);
  }
});

test("N-10 위치 권한은 정확한 위치와 대략적 위치를 함께 요청한다", async () => {
  // docs/specs/005-precise-location FR-01: Android 12+ needs both declared to offer precise location.
  const out = shell(`dumpsys package ${PKG}`);
  const requested = out.split("requested permissions:")[1]?.split(/\n\s*\S+ permissions:|\n\s*User \d+:/)[0] ?? "";
  assert(requested.includes("android.permission.ACCESS_COARSE_LOCATION"), "ACCESS_COARSE_LOCATION is not requested");
  assert(requested.includes("android.permission.ACCESS_FINE_LOCATION"), "ACCESS_FINE_LOCATION is not requested");
});

test("N-40 기기를 가로로 돌려도 세로로 유지된다", async () => {
  const before = shell("settings get system accelerometer_rotation");
  shell("settings put system accelerometer_rotation 0");
  shell("settings put system user_rotation 1");
  try {
    const wv = await openScreen("/mapo", { heading: "우리 동네 물가" });
    wv.close();
    await sleep(1500);
    const img = decodePng(screencap());
    assert(img.width < img.height, `screen is ${img.width}×${img.height}, not portrait`);
    assert(shell(`dumpsys activity activities`).includes(PKG), "app is not running");
  } finally {
    shell("settings put system user_rotation 0");
    shell(`settings put system accelerometer_rotation ${before === "null" ? 1 : before}`);
  }
});

// Real touch input is needed here: the native navigation policy intentionally rejects
// untrusted JS navigation without a user gesture. No payment or login is attempted.
test("N-26 개발 후원은 정확한 HTTPS 주소를 앱 외부에서 열고 복귀 시 설정을 유지한다", async () => {
  const wv = await openScreen("/mapo", { heading: "우리 동네 물가" });
  const tapLink = async (label) => {
    const data = await wv.evaluate(`(() => {
      const link = [...document.querySelectorAll('a')].find(el => (el.getAttribute('aria-label') || el.textContent.trim()).startsWith(${JSON.stringify(label)}));
      if (!link) return null;
      link.scrollIntoView({block:'center'});
      const r = link.getBoundingClientRect();
      return { href: link.href, target: link.target, x: Math.round((r.left+r.width/2)*devicePixelRatio), y: Math.round((r.top+r.height/2)*devicePixelRatio) };
    })()`);
    assert(data, `missing link ${label}`);
    return data;
  };
  const url="https://github.com/sponsors/chansoo1280";
  try {
    const settings=await tapLink("설정"); shell(`input tap ${settings.x} ${settings.y}`);
    await wv.waitFor(heading("설정"));
    await wv.waitFor(`[...document.querySelectorAll('a')].some(e=>e.textContent.includes("개발 후원"))`);
    const sponsor=await tapLink("개발 후원");
    assert(sponsor.href===url && sponsor.target==="_self", "Incorrect sponsor URL or native target");
    await sleep(500); shell(`input tap ${sponsor.x} ${sponsor.y}`);
    await waitFor(() => !isForeground(), { timeout: 20_000, what: "external browser activity" });
    // The app itself must not load the foreign origin into the native bridge.
    assert(await wv.evaluate(`location.pathname === "/settings"`), "Sponsor loaded into privileged WebView");
    // Resume the original app task even if the browser shows first-launch onboarding.
    shell(`am start -W -n ${PKG}/.MainActivity`);
    await waitFor(isForeground,{ timeout:20_000, what:"app foreground after returning" });
    await wv.waitFor(heading("설정"));
  } finally { wv.close(); }
});
// The first cold start after install (WebView init, dexopt) can keep the splash on screen for
// over 20s on a slow CI emulator (runs 47594513905: N-01 saw the green splash, then no <h1>
// in 20s). Warm the app up once, untimed, so N-01 measures the app and not the install.
await warmUp();

process.exitCode = (await run({ only: process.argv[2] })) ? 1 : 0;
shell(`am force-stop ${PKG}`);
