// Talks to the app's WebView over the Chrome DevTools protocol (debug builds enable
// WebView debugging). Used where the checks need the page's own view: computed styles,
// element positions, localStorage.
import { adb, PKG, shell, waitFor } from "./adb.mjs";

const PORT = 9333;
/** Longest wait for one DevTools call (a slow CI emulator answers within a few seconds). */
const CALL_TIMEOUT = 15_000;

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
    const timer = setTimeout(() => reject(new Error("WebView DevTools connection timed out")), CALL_TIMEOUT);
    ws.onopen = () => (clearTimeout(timer), resolve());
    ws.onerror = () => (clearTimeout(timer), reject(new Error("WebView DevTools connection failed")));
    ws.onclose = () => (clearTimeout(timer), reject(new Error("WebView DevTools connection closed")));
  });
  let id = 0;
  const pending = new Map();
  // A dropped socket left every pending call unsettled: with nothing else keeping Node alive
  // the checks exited mid-test ("unsettled top-level await", run 47214850043 attempt 2), or a
  // call the page never answered hung the job until its 45-minute limit (attempt 1). Fail the
  // calls instead, so waitFor retries and a test reports what it was waiting for.
  let closed = null;
  const failAll = (error) => {
    closed = error;
    for (const p of pending.values()) p.reject(error);
    pending.clear();
  };
  ws.onclose = () => failAll(new Error("WebView DevTools connection closed"));
  ws.onerror = () => failAll(new Error("WebView DevTools connection failed"));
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
      if (closed) return reject(closed);
      const callId = ++id;
      const timer = setTimeout(() => {
        pending.delete(callId);
        reject(new Error(`WebView did not answer ${method} within ${CALL_TIMEOUT / 1000}s`));
      }, CALL_TIMEOUT);
      pending.set(callId, {
        resolve: (v) => (clearTimeout(timer), resolve(v)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      ws.send(JSON.stringify({ id: callId, method, params }));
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
