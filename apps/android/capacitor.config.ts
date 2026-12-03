import type { CapacitorConfig } from "@capacitor/cli";

/** The deployed web app the shell loads (docs/renewal-plan.md 3-7). Changing it needs an app update. */
export const WEB_URL = "https://price-view.vercel.app";

const config: CapacitorConfig = {
  appId: "io.github.chansoo1280.priceview",
  appName: "알고싶은 물가",
  // Only the offline page is bundled; everything else comes from WEB_URL.
  webDir: "www",
  server: {
    url: WEB_URL,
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
