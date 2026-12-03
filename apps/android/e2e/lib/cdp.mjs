// Talks to the app's WebView over the Chrome DevTools protocol (debug builds enable
// WebView debugging). Used where the checks need the page's own view: computed styles,
// element positions, localStorage.
import { adb, PKG, shell, waitFor } from "./adb.mjs";

const PORT = 9333;

/** Connects to the WebView page of the running app. */
export async function connectWebView() {
  const pid = await waitFor(() => shell(`pidof ${PKG}`), { what: "app process" });
  adb(["forward", `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`]);
  const target = await waitFor(
    async () => {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      return list.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    },
    { what: "WebView page target" },
  );
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("WebView DevTools connection failed"));
  });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message));
    else p.resolve(msg.result);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  /** Evaluates an expression in the page and returns its JSON value. */
  async function evaluate(expression) {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }

  return {
    evaluate,
    /** Waits until `expression` is truthy in the page. */
    waitFor: (expression, opts) => waitFor(() => evaluate(expression), { what: expression, ...opts }),
    close() {
      ws.close();
      adb(["forward", "--remove", `tcp:${PORT}`]);
    },
  };
}
