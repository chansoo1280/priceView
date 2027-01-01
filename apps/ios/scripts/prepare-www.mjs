import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const escapeHtml = text => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function origin(value = process.env.PRICEVIEW_IOS_WEB_URL || "https://price-view.vercel.app") {
  const url = new URL(value);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
      !(url.origin === "https://price-view.vercel.app" ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname) && url.port))) {
    throw new Error("Invalid iOS development origin");
  }
  return url.origin;
}

export function prepareWebAssets(output = join(root, "www"), url = origin()) {
  url = origin(url);
  const webPublic = join(root, "../web/public");
  const licenses = ["ios.txt", "app-assets.txt"];
  const notices = licenses.map(file => readFileSync(join(webPublic, "licenses", file), "utf8")).join("\n\n");
  const source = readFileSync(join(webPublic, "offline.html"), "utf8");
  if (!source.includes('var HOME = "";') || !source.includes("<!-- ANDROID_LICENSE_NOTICES -->")) {
    throw new Error("Offline page contract changed");
  }
  const page = source.replace('var HOME = "";', `var HOME = ${JSON.stringify(url)};`)
    .replace("<!-- ANDROID_LICENSE_NOTICES -->", '<pre lang="en" data-ios-notices>' + escapeHtml(notices) + '</pre>')
    // Only iOS: resolve native state before deriving retry target or language. The plugin is
    // allowed on the local offline page only, and the network-independent fallback is "/".
    .replace("(function () {", "(async function () {")
    .replace('type="button" id="retry"', 'type="button" id="retry" disabled')
    .replace('function retry() {', 'async function retry() {')
    .replace('location.replace(target());', 'if (!saved) await readNativeState(); location.replace(target());')
    .replace('btn.addEventListener("click", retry);', 'btn.disabled = false; btn.addEventListener("click", retry);')
    .replace('window.addEventListener("online", retry);', `window.addEventListener("online", retry);
      // A real endpoint outage may not change navigator.onLine. Probe only the native trusted last page.
      // A slow WebKit/Capacitor bridge must not permanently lose the native last
      // path or autoReconnect flag. Re-acquire state on subsequent checks.
      var probe = async function() {
        if (!saved) await readNativeState();
        if (saved && !saved.autoReconnect) return;
        if (!busy && saved && plugin) {
          try { var result = await plugin.probeConnection(); if (result.reachable) { retry(); return; } } catch(e) {}
        }
        setTimeout(probe, 4000);
      };
      setTimeout(probe, 4000);`)
    .replace('var RETRY_KEY = "pv.retrying";', `var RETRY_KEY = "pv.retrying";
      var plugin, saved;
      // Bound each bridge wait so the manual offline UI remains available.
      // Read the plugin again if it was not injected/ready on the first call.
      async function readNativeState() {
        try {
          plugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PriceViewState;
          if (!plugin) return;
          var result = await Promise.race([
            plugin.getOfflineState(),
            new Promise(function(resolve){setTimeout(function(){resolve(null)},1500)})
          ]);
          if (result) saved = result;
        } catch(e) {}
      }
      await readNativeState();
      window.PriceViewApp = { lastPath: function(){return saved && saved.path || "/"} };
      `);
  mkdirSync(join(output, "licenses"), { recursive: true });
  writeFileSync(join(output, "offline.html"), page);
  writeFileSync(join(output, "index.html"), page);
  for (const file of licenses) copyFileSync(join(webPublic, "licenses", file), join(output, "licenses", file));
  console.log("iOS www ready (offline page + licenses)");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) prepareWebAssets();
