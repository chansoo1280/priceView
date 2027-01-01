import assert from "node:assert/strict";
import { test } from "node:test";
import { Validator } from "@seriousme/openapi-schema-validator";
import { Ajv2020 } from "ajv/dist/2020.js";
import { DISTRICTS } from "@priceview/shared/districts";
import { byMarket, EMPTY_STAT, monthSeries, summarizeHome, toStat, type StatRow } from "../model/compute";
import type { Stat } from "../model/types";
import { openApiDocument } from "./openapi";

const doc = openApiDocument();
const ajv = new Ajv2020({ strict: false, validateFormats: false, allErrors: true });
ajv.addSchema(doc, "doc");
const check = (schema: string, value: unknown) => {
  const validate = ajv.getSchema(`doc#/components/schemas/${schema}`)!;
  assert.ok(validate(value), `${schema}: ${ajv.errorsText(validate.errors)}`);
};

type Operation = { responses: Record<string, { content?: Record<string, { schema: object; example?: unknown }> }> };

test("openapi.json is a valid OpenAPI 3.1 document", async () => {
  const result = await new Validator().validate(doc as never);
  assert.ok(result.valid, JSON.stringify(result.errors, null, 2));
  assert.equal(doc.openapi, "3.1.0");
});

test("documents every endpoint of the spec inventory with an operationId", () => {
  assert.deepEqual(Object.keys(doc.paths).sort(), [
    "/api/basis",
    "/api/catalog",
    "/api/cpi",
    "/api/groups/{gu}/{groupSlug}",
    "/api/home/{gu}",
    "/api/items/{itemId}/districts",
  ]);
  for (const item of Object.values(doc.paths)) {
    for (const op of Object.values(item)) assert.ok((op as { operationId?: string }).operationId);
  }
});

test("gu enum is the 26 district slugs", () => {
  const gu = doc.paths["/api/home/{gu}"].get.parameters[0]!;
  assert.deepEqual(gu.schema.enum, DISTRICTS.map((d) => d.slug));
});

test("every response example matches its schema", () => {
  let n = 0;
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(item)) {
      for (const [status, res] of Object.entries((op as Operation).responses)) {
        const body = res.content?.["application/json"];
        if (!body || body.example === undefined) continue;
        const schema = JSON.parse(JSON.stringify(body.schema).replaceAll('"#/components', '"doc#/components'));
        const v = ajv.compile(schema);
        assert.ok(v(body.example), `${method} ${path} ${status}: ${ajv.errorsText(v.errors)}`);
        n++;
      }
    }
  }
  // Six public reads and three parameterized 404 examples; management is deliberately absent.
  assert.equal(n, 9);
});

test("what model/compute produces fits the schemas", () => {
  const row = (over: Partial<StatRow>): StatRow => ({
    item_id: 1,
    district_id: null,
    market_type_id: null,
    cur: "1066.6",
    cur_n: "8",
    prev: "1000",
    prev_n: "8",
    yoy: "800",
    usual: "1000",
    usual_n: "12",
    ...over,
  });
  check("Stat", toStat(row({})));
  check("Stat", EMPTY_STAT);
  check("Stat", toStat(row({ prev: null, yoy: null, usual_n: "3" })));
  const marketKey = new Map([[1, "traditional" as const], [2, "mart" as const]]);
  check("ByMarket", byMarket([row({}), row({ market_type_id: 2 })], marketKey));

  const stat = (pct: number, usualPct: number): Stat => ({ ...EMPTY_STAT, price: 1000, pct, usualPct, n: 8 });
  const items = [1, 2, 3, 4, 5].map((id) => ({ id, name: `i${id}`, groupSlug: "g" }));
  const byItem = new Map(items.map((i) => [i.id, stat(i.id * 2 - 5, -i.id * 10)]));
  check("HomeData", summarizeHome(items, byItem));

  const months = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}-01`);
  const lines = monthSeries([{ market_type_id: null, month: "2026-03-01", avg_price: "999.6" }], months, marketKey);
  check("MonthLines", lines);
});

test("rejects shapes the API must never send", () => {
  const validate = ajv.getSchema("doc#/components/schemas/ByMarket")!;
  assert.equal(validate({ all: EMPTY_STAT, traditional: EMPTY_STAT }), false); // a market key missing
  const stat = ajv.getSchema("doc#/components/schemas/Stat")!;
  assert.equal(stat({ ...EMPTY_STAT, price: 10.5 }), false); // won are whole numbers
});

test("contains no secrets", () => {
  const text = JSON.stringify(doc);
  for (const word of ["DATABASE_URL", "postgres", "neon.tech", "KOSIS_API_KEY", "openapi.seoul.go.kr"]) {
    assert.ok(!text.includes(word), word);
  }
});
