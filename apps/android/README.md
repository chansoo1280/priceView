# priceView Android (Capacitor)

Loads the deployed web app (`WEB_URL` in `capacitor.config.ts`); only the offline page is bundled.
Package: `io.github.chansoo1280.priceview`. Native feature: Geolocation plugin for "내 위치로 찾기".

- `pnpm sync` — copy `apps/web/public/offline.html` into `www/` and sync the Android project
- Debug: `cd android && gradlew assembleDebug` (needs `ANDROID_HOME`)
- Release: `gradlew bundleRelease` — signs with the upload key from `~/.priceview/keystore.properties`
  (or `PRICEVIEW_KEYSTORE_PROPERTIES`). The key is never committed; back it up.
