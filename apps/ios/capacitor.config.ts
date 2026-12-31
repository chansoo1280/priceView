import type { CapacitorConfig } from "@capacitor/cli";

export const WEB_URL = "https://price-view.vercel.app";

/** Development-only shell. Only exact production HTTPS and explicit loopback HTTP are accepted. */
export function serverUrl(override = process.env.PRICEVIEW_IOS_WEB_URL): string {
  if (!override) return WEB_URL;
  const url = new URL(override);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("PRICEVIEW_IOS_WEB_URL must identify an origin");
  }
  if (url.origin === WEB_URL) return WEB_URL;
  if (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname) && url.port) return url.origin;
  throw new Error("Only the deployed web origin or explicit HTTP loopback port is allowed");
}

const config: CapacitorConfig = {
  appId: "io.github.chansoo1280.priceview",
  appName: "알고싶은 물가",
  webDir: "www",
  server: { url: serverUrl(), errorPath: "offline.html", allowNavigation: [] },
  backgroundColor: "#e4e6e9",
  ios: { contentInset: "never", preferredContentMode: "mobile", scrollEnabled: true },
  plugins: {
    SystemBars: { insetsHandling: "css", initialViewportFitValueHint: "cover", style: "LIGHT" },
    CapacitorHttp: { enabled: false },
    CapacitorCookies: { enabled: false },
  },
};

export default config;
