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
  android: {
    allowMixedContent: false,
  },
};

export default config;
