import type { CapacitorConfig } from "@capacitor/cli";

/** The deployed web app the shell loads (docs/renewal-plan.md 3-7). Changing it needs an app update. */
export const WEB_URL = "https://price-view.vercel.app";

/**
 * E2E only (docs/android-native-e2e-plan.md 2): `PRICEVIEW_WEB_URL=http://10.0.2.2:3200 pnpm sync`
 * points a debug build at a local web build on the host machine (10.0.2.2 is the host as seen
 * from the emulator; unlike `adb reverse` it goes through the emulator's network, so airplane
 * mode cuts it like a real connection). Only https or http://10.0.2.2 / localhost are accepted;
 * release builds refuse a synced config that is not WEB_URL (android/app/build.gradle), and only
 * debug builds allow cleartext, to those hosts only.
 */
function serverUrl(): string {
  const override = process.env.PRICEVIEW_WEB_URL?.replace(/\/+$/, "");
  if (!override) return WEB_URL;
  if (!/^(https:\/\/[^/]+|http:\/\/(10\.0\.2\.2|localhost|127\.0\.0\.1)(:\d+)?)$/.test(override)) {
    throw new Error(`PRICEVIEW_WEB_URL must be an https origin or http://10.0.2.2[:port] / http://localhost[:port], got ${override}`);
  }
  return override;
}

const config: CapacitorConfig = {
  appId: "io.github.chansoo1280.priceview",
  appName: "알고싶은 물가",
  // Only the offline page is bundled; everything else comes from WEB_URL.
  webDir: "www",
  server: {
    url: serverUrl(),
    errorPath: "offline.html",
    androidScheme: "https",
  },
  // Web page background, shown instead of white until the remote page paints (android-e2e-plan 1-5).
  backgroundColor: "#e4e6e9",
  android: {
    allowMixedContent: false,
  },
  plugins: {
    // Edge-to-edge (android-e2e-plan 1-3): the web pads itself with --safe-area-inset-*
    // and paints its header colour behind the status bar. LIGHT = dark icons on a light bar.
    SystemBars: {
      insetsHandling: "css",
      initialViewportFitValueHint: "cover",
      style: "LIGHT",
    },
  },
};

export default config;
