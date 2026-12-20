/**
 * Swagger UI for the public API (docs/specs/002-openapi FR-05). A static shell: the browser
 * loads Swagger UI from jsDelivr (pinned, with SRI) and reads /api/openapi.json; no DB here.
 * next.config.ts allows that CDN in this route's Content-Security-Policy.
 */
export const dynamic = "force-static";

const SWAGGER = "https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.36.0";

const HTML = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>알고싶은 서울물가 API 문서</title>
<link rel="stylesheet" href="${SWAGGER}/swagger-ui.css" integrity="sha384-z/AtSaOHGn5MJ5auAHXUypohywlIWLBZo1jeGmhdpVIbCnFhxAH92cwdV41oyINc" crossorigin="anonymous">
</head>
<body>
<div id="swagger-ui"></div>
<script src="${SWAGGER}/swagger-ui-bundle.js" integrity="sha384-fUpRgC19yPykTqzdrUbdAg8NTiu16NEKf9U12J+IJWCg8/1mEI8f2+PEIz60Wyd+" crossorigin="anonymous"></script>
<script>
window.ui = SwaggerUIBundle({ url: "/api/openapi.json", dom_id: "#swagger-ui", deepLinking: true, tryItOutEnabled: true });
</script>
</body>
</html>`;

export function GET() {
  return new Response(HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
