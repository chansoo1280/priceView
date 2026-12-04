# priceView Android (Capacitor)

Loads the deployed web app (`WEB_URL` in `capacitor.config.ts`); only the offline page is bundled.
Package: `io.github.chansoo1280.priceview`. Native feature: Geolocation plugin for "내 위치로 찾기"
(approximate location only: `ACCESS_COARSE_LOCATION`).

App behaviour that lives in the web code (`apps/web/components/NativeBridge.tsx`, active only inside
the app, so it ships with a web deploy): back button (on home, press twice within 2s to exit),
remembering the last page for the offline retry. Edge-to-edge: SystemBars `insetsHandling: "css"`
injects `--safe-area-inset-*`, the web pads its headers and paints `#ecedef` behind the status bar;
bar icons are dark. The bundled offline page (`apps/web/public/offline.html`) has its own retry,
auto-retry on reconnect and press-twice-to-exit. Portrait only.

- `pnpm sync` — copy `apps/web/public/offline.html` into `www/` and sync the Android project
- Debug: `cd android && gradlew assembleDebug` (needs `ANDROID_HOME`)
- Release: `gradlew bundleRelease` — signs with the upload key from `~/.priceview/keystore.properties`
  (or `PRICEVIEW_KEYSTORE_PROPERTIES`). The key is never committed; back it up.
