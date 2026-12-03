// Debug helper: prints what the app's WebView is showing (URL, viewport meta, injected insets).
//   node e2e/lib/probe.mjs        (app must be running)
import { connectWebView } from "./cdp.mjs";

const wv = await connectWebView();
console.log(
  await wv.evaluate(`JSON.stringify({
    href: location.href,
    viewport: document.querySelector("meta[name=viewport]")?.content,
    insets: document.documentElement.getAttribute("style"),
    innerHeight, dpr: devicePixelRatio,
    online: navigator.onLine,
  }, null, 2)`),
);
wv.close();
