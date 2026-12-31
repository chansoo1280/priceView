"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DISTRICTS } from "@priceview/shared/districts";
import { splitLangPath, useI18n } from "@/shared/i18n";
import { isNativeApp, nativePlatform, LAST_PATH_KEY, nativePlugin, RETRY_KEY, type NativeApp } from "@/shared/lib/native";
import { KEYS, readStored, writeStored, restoreNativeStorage } from "@/shared/lib/storage";

/** How long the "press again" window stays open (android-e2e-plan 1-4). */
const EXIT_WINDOW_MS = 2000;

/** 동네 선택 `/` and 우리 동네 홈 `/[gu]`, in any language (`/en/mapo`): back asks twice and then closes the app. */
function isHome(pathname: string): boolean {
  const { path } = splitLangPath(pathname);
  if (path === "/") return true;
  const slug = path.slice(1);
  return DISTRICTS.some((d) => d.slug === slug);
}

/**
 * App-only behaviour, rendered once in the root layout. In a normal browser it renders
 * nothing and registers nothing.
 * - Hardware/gesture back: on home, a first press shows a toast and a second press within
 *   2s exits; elsewhere it goes back, or to 우리 동네 home when there is no history.
 * - Remembers the current page so the bundled offline page can return to it.
 */
export function NativeBridge() {
  const router = useRouter();
  const { t, path } = useI18n();
  // `?? ""`: the root pages/ guard folder makes Next type this as nullable; in the App Router it is always set.
  const pathname = usePathname() ?? "";
  const pathRef = useRef(pathname);
  const lastPress = useRef(0);
  const [toast, setToast] = useState(false);

  useEffect(() => {
    pathRef.current = pathname;
    if (isNativeApp()) writeStored(LAST_PATH_KEY, pathname);
    if (nativePlatform() === "ios") {
      void restoreNativeStorage();
      // The native side derives the path from the current trusted WKWebView URL.
      void nativePlugin<{ rememberPath(): Promise<void> }>("PriceViewState")?.rememberPath().catch(() => {});
    }
  }, [pathname]);

  useEffect(() => {
    // The site loaded, so a retry from the offline page (if any) worked.
    try {
      window.sessionStorage.removeItem(RETRY_KEY);
    } catch {
      // Storage unavailable: nothing to clear.
    }
  }, []);

  useEffect(() => {
    if (nativePlatform() !== "android") return;
    const app = nativePlugin<NativeApp>("App");
    if (!app) return;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    const handle = app.addListener("backButton", ({ canGoBack }) => {
      // The update dialog owns navigation until dismissed or the policy is checked again.
      if (document.querySelector("dialog[data-update-dialog][open]")) return;
      // Price trends uses a native dialog. Hardware Back dismisses it without arming exit.
      const trends = document.querySelector<HTMLDialogElement>("dialog[data-home-trends-dialog][open]");
      if (trends) {
        lastPress.current = 0;
        clearTimeout(hideTimer);
        setToast(false);
        trends.close();
        return;
      }
      // Intro cards (spec 006): back turns to the previous card while there is one.
      const introPrev = document.querySelector<HTMLButtonElement>("button[data-intro-prev]");
      if (introPrev) {
        lastPress.current = 0;
        introPrev.click();
        return;
      }
      if (isHome(pathRef.current)) {
        const now = Date.now();
        if (now - lastPress.current < EXIT_WINDOW_MS) {
          void app.exitApp();
          return;
        }
        lastPress.current = now;
        setToast(true);
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => setToast(false), EXIT_WINDOW_MS);
        return;
      }
      lastPress.current = 0;
      if (canGoBack) router.back();
      else router.replace(path(`/${readStored(KEYS.district) ?? "seoul"}`));
    });
    return () => {
      clearTimeout(hideTimer);
      void handle.then((h) => h.remove());
    };
  }, [router, path]);

  if (!toast) return null;
  return (
    // Both sit above the navigation/gesture bar (safe area, android-e2e-plan 1-3).
    <div
      className="pointer-events-none fixed bottom-[calc(72px+var(--sab))] left-1/2 z-101 max-w-[calc(100%-40px)] -translate-x-1/2 rounded-pill bg-black/80 px-5 py-3 text-15 font-semibold whitespace-nowrap text-on-active shadow-toast"
      role="status"
    >
      {t.native.pressAgainToExit}
    </div>
  );
}

/**
 * "인터넷 연결이 끊겼어요" bar while the device is offline; disappears when the connection
 * comes back. Shown in the app and in browsers alike.
 */
export function ConnectionBanner() {
  const { t } = useI18n();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div
      className="fixed bottom-0 left-1/2 z-100 w-full max-w-app -translate-x-1/2 bg-ink px-5 pt-3 pb-[calc(12px+var(--sab))] text-center text-15 font-semibold text-on-active"
      role="alert"
    >
      {t.native.offline}
    </div>
  );
}
