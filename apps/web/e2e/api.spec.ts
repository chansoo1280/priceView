import { expect, test } from "@playwright/test";
import { Ajv2020 } from "ajv/dist/2020.js";

// Public read API (docs/specs/002-openapi FR-07): real responses match /api/openapi.json.
// Ids and slugs come from /api/catalog, never from the test, and no price is asserted.

type Doc = { paths: Record<string, Record<string, { responses: Record<string, { content?: Record<string, { schema: object }> }> }>> };

test("읽기 API 응답이 OpenAPI 명세와 일치한다", async ({ request }) => {
  const specRes = await request.get("/api/openapi.json");
  expect(specRes.status()).toBe(200);
  expect(specRes.headers()["access-control-allow-origin"]).toBe("*");
  const doc = (await specRes.json()) as Doc;
  const ajv = new Ajv2020({ strict: false, validateFormats: false, allErrors: true });
  ajv.addSchema(doc, "doc");
  const schemaOf = (path: string, status = "200") => {
    const schema = doc.paths[path]!.get!.responses[status]!.content!["application/json"]!.schema;
    return ajv.compile(JSON.parse(JSON.stringify(schema).replaceAll('"#/components', '"doc#/components')));
  };
  const expectMatch = async (url: string, path: string, status = 200) => {
    const res = await request.get(url);
    expect(res.status(), url).toBe(status);
    expect(res.headers()["access-control-allow-origin"], url).toBe("*");
    const body = await res.json();
    const validate = schemaOf(path, String(status));
    expect(validate(body), `${url}: ${ajv.errorsText(validate.errors)}`).toBe(true);
    return body;
  };

  await expectMatch("/api/basis", "/api/basis");
  await expectMatch("/api/cpi", "/api/cpi");
  const catalog = (await expectMatch("/api/catalog", "/api/catalog")) as { groups: { slug: string; items: { id: number }[] }[] };
  const group = catalog.groups[0]!;
  await expectMatch("/api/home/seoul", "/api/home/{gu}");
  await expectMatch("/api/home/mapo", "/api/home/{gu}");
  await expectMatch(`/api/groups/mapo/${group.slug}`, "/api/groups/{gu}/{groupSlug}");
  await expectMatch(`/api/groups/seoul/${group.slug}`, "/api/groups/{gu}/{groupSlug}");
  await expectMatch(`/api/items/${group.items[0]!.id}/districts`, "/api/items/{itemId}/districts");

  for (const url of [
    "/api/home/nowhere",
    "/api/groups/nowhere/nowhere",
    `/api/groups/nowhere/${group.slug}`,
    "/api/groups/seoul/nowhere",
    "/api/items/0/districts",
    "/api/items/abc/districts",
    "/api/items/99999999/districts",
  ]) {
    const path = url.startsWith("/api/home") ? "/api/home/{gu}" : url.startsWith("/api/groups") ? "/api/groups/{gu}/{groupSlug}" : "/api/items/{itemId}/districts";
    await expectMatch(url, path, 404);
  }
});

test("API 문서 페이지가 명세를 불러오는 Swagger UI를 준다", async ({ request }) => {
  const res = await request.get("/api/docs");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/html");
  expect(res.headers()["content-security-policy"]).toContain("https://cdn.jsdelivr.net");
  expect(await res.text()).toContain('url: "/api/openapi.json"');
});
