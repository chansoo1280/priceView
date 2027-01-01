// Native bridge-only local fixture. Do not claim that it exercises the production web UI.
import http from "node:http";
const port = Number(process.env.PRICEVIEW_FIXTURE_PORT || 3215);
const outageMs = Number(process.env.PRICEVIEW_FIXTURE_OUTAGE_MS || 25000);
const fixture = name => `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{padding:calc(16px + env(safe-area-inset-top)) 16px 24px;font:17px system-ui}button,a{display:block;padding:16px;margin:8px}</style></head><body>
<h1>네이티브 연결 시험</h1><p>${name}</p>
<a href="/mapo">지역 상세 열기</a>
<button id="save">환경설정 저장</button><p id="result" role="status"></p>
<button id="outside">허용하지 않는 이동 시도</button>
<a href="/error">서버 오류 열기</a>
<a href="/transport">연결 끊김 시험</a>
<a href="/items/42/districts?gu=jongno">조회 구 비교 열기</a>
<a href="/transport-relaunch">앱 재시작 연결 끊김 시험</a>
<a href="https://example.com/" target="_blank" rel="noreferrer">외부 브라우저 열기</a>
<script>
const plugin = () => window.Capacitor.Plugins.PriceViewState;
document.getElementById("save").onclick = async () => {
  try {
    await plugin().setPreference({key:"pv.district",value:"mapo"});
    const { values } = await plugin().getPreferences();
    document.getElementById("result").textContent = values["pv.district"] === "mapo" ? "저장 확인" : "저장 오류";
  } catch { document.getElementById("result").textContent = "저장 오류"; }
};
document.getElementById("outside").onclick = () => { location.href = "data:text/html,blocked"; };
</script></body></html>`;
const server = http.createServer((req,res) => {
  if (req.url === "/transport" || req.url === "/transport-relaunch") {
    const retryPort = server.address().port;
    // A real socket outage rather than an HTTP response or browser mock. Close the listener
    // and all existing connections, then restart automatically on the same loopback port.
    res.socket.destroy();
    server.closeAllConnections();
    server.close(() => setTimeout(() => server.listen(retryPort, "127.0.0.1"), req.url === "/transport-relaunch" ? Math.max(180000, outageMs) : outageMs));
    return;
  }
  if (req.url === "/error") { res.writeHead(503); return res.end("Unavailable"); }
  if (req.url === "/" || req.url === "/mapo") { res.writeHead(200, {"content-type":"text/html; charset=utf-8","cache-control":"no-store"}); return res.end(fixture(req.url === "/mapo" ? "마포구 연결 시험" : "홈 연결 시험")); }
  const url = new URL(req.url, "http://127.0.0.1");
  if (url.pathname === "/items/42/districts") {
    res.writeHead(200, {"content-type":"text/html; charset=utf-8","cache-control":"no-store"});
    return res.end(fixture(url.searchParams.get("gu") === "jongno" ? "종로구 조회 비교" : "조회 구 정보 분실"));
  }
  res.writeHead(404); res.end();
});
server.listen(port, "127.0.0.1", () => console.log("Native bridge fixture listening on loopback:" + server.address().port));
