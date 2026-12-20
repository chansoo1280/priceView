/**
 * OpenAPI 3.1 document for the public read API (docs/specs/002-openapi).
 * Served at GET /api/openapi.json; AI assistants read it first, so every operation says when to
 * use it and what its numbers mean. Values quoted in descriptions come from ./rules, and the
 * examples reuse the fixtures of model/compute.test.ts (shape examples, not live data).
 */
import { CATEGORIES, DISTRICTS, MARKET_TYPES } from "@priceview/shared/districts";
import { CHART_MONTHS, FLAT_PCT, MOVER_COUNT, MOVER_MIN_SAMPLES, USUAL_MIN_MONTHS, USUAL_MONTHS, WINDOW_WEEKS } from "./rules";

export const OPENAPI_SITE_URL = "https://price-view.vercel.app";

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const nullable = (type: "integer" | "number" | "string") => ({ type: [type, "null"] });
const DATE = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } as const;
const MONTH = { type: "string", pattern: "^\\d{4}-\\d{2}-01$" } as const;

const districtList = DISTRICTS.map((d) => `\`${d.slug}\`=${d.name}`).join(", ");
const marketList = MARKET_TYPES.map((m) => `\`${m.key}\`=${m.name}`).join(", ");

// --- examples (shapes only) ------------------------------------------------------------------

const basisExample = { week: "2026-11-23", from: "2026-11-02", to: "2026-11-29" };
const statExample = { price: 1067, change: 67, pct: 6.7, n: 8, prevN: 8, usualPct: 7, yoyPct: 33 };
const emptyStat = { price: null, change: null, pct: null, n: 0, prevN: 0, usualPct: null, yoyPct: null };
const byMarketExample = { all: statExample, traditional: { ...statExample, price: 1000, change: 0, pct: 0 }, mart: emptyStat };
const exampleMonths = Array.from({ length: CHART_MONTHS }, (_, i) => {
  const d = new Date(Date.UTC(2025, 11 + i, 1));
  return d.toISOString().slice(0, 10);
});
const monthLine = (price: number | null) => exampleMonths.map((month, i) => ({ month, price: i === 3 ? null : price }));
const monthLinesExample = { all: monthLine(1067), traditional: monthLine(1000), mart: exampleMonths.map((month) => ({ month, price: null })) };
const appleItem = { id: 101, name: "사과(부사, 1개)", groupSlug: "apple" };
const appleGroup = { slug: "apple", name: "사과", category: "fruit", icon: "/icons/groups/apple.svg", items: [appleItem] };
const homeExample = {
  up: 3,
  down: 1,
  cheap: [{ itemId: appleItem.id, name: appleItem.name, groupSlug: "apple", stat: { ...statExample, usualPct: -20 } }],
  pricey: [],
};
const groupExample = {
  group: appleGroup,
  items: [{ id: appleItem.id, name: appleItem.name, stats: byMarketExample, months: monthLinesExample, seoulMonths: monthLinesExample }],
  partialMonth: null,
};
const itemDistrictsExample = {
  item: appleItem,
  rows: DISTRICTS.map((d) => ({ slug: d.slug, name: d.name, stats: d.slug === "seoul" ? byMarketExample : { all: statExample, traditional: emptyStat, mart: emptyStat } })),
};

// --- shared descriptions ---------------------------------------------------------------------

const BASIS_NOTE =
  `조사 기간은 응답의 \`basis\`(최근 ${WINDOW_WEEKS}주: \`from\`~\`to\`)예요. 답변할 때 이 기간을 함께 밝혀 주세요. ` +
  `가격은 이 ${WINDOW_WEEKS}주 평균이고, 변동(\`change\`, \`pct\`)은 바로 앞 ${WINDOW_WEEKS}주 평균과 비교한 값이에요.`;
const NULL_NOTE = "`price`가 null이면 0원이 아니라 그 기간에 조사되지 않았다는 뜻이에요. 없는 값을 추측하지 마세요.";

const notFound = {
  description: "찾을 수 없음: 자치구 slug, 품목군 slug, 품목 id가 없거나 형식이 틀림 (자치구를 먼저 검사). `error`는 `district not found`, `group not found`, `item not found` 중 하나예요.",
  content: { "application/json": { schema: ref("Error"), example: { error: "district not found" } } },
};
const serverError = {
  description: "서버 오류(데이터 없음·DB 접속 실패 등). 본문 형식은 보장되지 않아요(비어 있거나 HTML일 수 있음). 이때는 데이터를 조회할 수 없다고 답해야 해요.",
};
const tooMany = {
  description:
    "호출 제한 초과. 이 응답은 플랫폼(Vercel Firewall)이 앱 앞단에서 보낼 수 있으며, 이때 본문은 `{error}` 형식이 아닐 수 있어요. `Retry-After` 헤더가 있으면 그만큼 기다렸다가 다시 시도하세요.",
  headers: { "Retry-After": { schema: { type: "integer" }, description: "다시 시도할 때까지의 초" } },
};
const readErrors = { "429": tooMany, "500": serverError };

const json = (schema: object, example: unknown) => ({ "application/json": { schema, example } });

const guParam = {
  name: "gu",
  in: "path",
  required: true,
  description: `자치구 slug. \`seoul\`은 서울 전체예요. ${districtList}`,
  schema: { type: "string", enum: DISTRICTS.map((d) => d.slug) },
  example: "mapo",
};

// --- document --------------------------------------------------------------------------------

export function openApiDocument() {
  return {
    openapi: "3.1.0",
    info: {
      title: "알고싶은 서울물가 API",
      version: "1.0.0",
      summary: "서울시 생필품 농수축산물 가격(서울 열린데이터광장 OA-1170) 주간 조사를 집계한 읽기 전용 API",
      description: [
        "서울 전체와 25개 자치구의 생필품 가격을 전체·전통시장·대형마트별로 조회해요. 인증 없이 GET으로 호출해요.",
        "",
        "**AI 비서 사용 순서**",
        "1. 품목 이름으로 질문받으면 먼저 `GET /api/catalog`에서 품목 id와 품목군 slug를 찾아요.",
        "2. 질문에 맞는 API 하나를 골라 필요한 만큼만 호출해요 (아래 각 API 설명의 '언제 쓰나요').",
        "3. 응답에 있는 값만 근거로 답하고, 단위(원), 조사 기간(`basis`), 지역, 판매처 유형을 밝혀요.",
        "",
        `**단위와 표기**: 금액(\`price\`, \`change\`)은 원 단위 정수, \`pct\`는 소수 첫째 자리 %, \`usualPct\`·\`yoyPct\`는 정수 %. 날짜는 KST 기준 \`YYYY-MM-DD\`, 월은 \`YYYY-MM-01\`. 판매처 유형 키: ${marketList}.`,
        "",
        "**데이터 갱신**: 주 1회(수요일) 수집 후 갱신되고, 그 사이에는 같은 응답이 캐시에서 나가요.",
        "",
        "**호출 제한**: 자치구·품목을 차례로 훑는 대량 수집은 제한될 수 있어요. 질문에 필요한 데이터만 조회하세요.",
      ].join("\n"),
    },
    servers: [{ url: OPENAPI_SITE_URL }],
    tags: [
      { name: "기준", description: "조사 기간과 품목 목록" },
      { name: "가격", description: "가격 조사 데이터" },
      { name: "지표", description: "가격 조사와 별개인 통계 지표" },
      { name: "관리", description: "운영용 (일반 사용자·AI는 쓰지 않음)" },
    ],
    paths: {
      "/api/basis": {
        get: {
          operationId: "getBasis",
          tags: ["기준"],
          summary: "현재 가격 비교 기준 기간",
          description: `최근 ${WINDOW_WEEKS}주 비교 창을 알려 줘요. \`week\`는 마지막 완전 주차의 월요일, \`from\`~\`to\`가 조사 기간이에요. 가격 API 3종(home, groups, items)은 응답에 \`basis\`를 함께 주므로, 그걸 부를 거라면 이 API는 따로 부르지 않아도 돼요.`,
          responses: { "200": { description: "기준 기간", content: json(ref("Basis"), basisExample) }, ...readErrors },
        },
      },
      "/api/catalog": {
        get: {
          operationId: "getCatalog",
          tags: ["기준"],
          summary: "품목군·품목 목록 (가격 없음)",
          description:
            "지금 비교 기간에 서울 전체 가격이 있는 품목만 품목군·분류별로 돌려줘요. 가격은 없어요. 품목 이름으로 질문받았을 때 `items[].id`(→ `/api/items/{itemId}/districts`)와 `groupSlug`(→ `/api/groups/{gu}/{groupSlug}`)를 찾는 데 써요. 품목군이 없는 품목은 `etc`(기타)로 묶여요.",
          responses: {
            "200": {
              description: "품목 목록",
              content: json(ref("Catalog"), { groups: [appleGroup], categories: [{ key: "fruit", name: "과일", groups: [appleGroup] }] }),
            },
            ...readErrors,
          },
        },
      },
      "/api/home/{gu}": {
        get: {
          operationId: "getHome",
          tags: ["가격"],
          summary: "동네 물가 요약: 오른/내린 품목 수와 평소보다 싼/비싼 품목",
          description: [
            `한 지역의 요약이에요. ${BASIS_NOTE}`,
            "",
            `- \`up\`/\`down\`: 직전 ${WINDOW_WEEKS}주보다 오른/내린 품목 **개수**만 있어요 (±${FLAT_PCT}% 미만은 보합이라 세지 않음). 어떤 품목이 올랐는지 목록은 없어요. 품목별 등락이 필요하면 품목군 API의 \`stats.all.pct\`를 보세요.`,
            `- \`cheap\`/\`pricey\`: 등락 순위가 아니라 **평소 가격(최근 ${USUAL_MONTHS}개월 월평균) 대비** 가장 싸거나 비싼 품목 최대 ${MOVER_COUNT}개예요 (표본 ${MOVER_MIN_SAMPLES}개 이상, 평소 대비 ±${FLAT_PCT}% 이상). "오른 품목"과 섞어 말하지 마세요.`,
            "- 응답에 지역 이름이 없으니, 요청한 `gu`를 답변에 밝혀 주세요. 판매처 유형은 전체 기준이에요.",
          ].join("\n"),
          parameters: [guParam],
          responses: {
            "200": { description: "요약", content: json(ref("HomeResponse"), { basis: basisExample, data: homeExample }) },
            "404": notFound,
            ...readErrors,
          },
        },
      },
      "/api/groups/{gu}/{groupSlug}": {
        get: {
          operationId: "getGroupDetail",
          tags: ["가격"],
          summary: "한 지역의 품목군 가격: 판매처 유형별 4주 평균·변동과 최근 12개월 추이",
          description: [
            `한 지역에서 품목군(예: 사과) 안의 품목마다 전체·전통시장·대형마트 가격을 줘요. ${BASIS_NOTE}`,
            "",
            "- 특정 동네의 품목 가격, 전통시장 vs 대형마트 비교, 최근 4주 vs 직전 4주 비교, 가격 추이 질문에 써요.",
            `- \`months\`: 최근 ${CHART_MONTHS}개월 월평균 (조사 없는 달은 null). \`gu\`가 \`seoul\`이 아니면 같은 달의 서울 전체 선 \`seoulMonths\`도 와요.`,
            `- \`usualPct\`: 평소 가격(최근 ${USUAL_MONTHS}개월 월평균, ${USUAL_MIN_MONTHS}개월 이상 있을 때만) 대비 %. \`yoyPct\`: 52주 전 같은 ${WINDOW_WEEKS}주 대비 %.`,
            "- `partialMonth`: 아직 수집 중인 달이면 그 달(`YYYY-MM-01`). 그 달 월평균은 확정값이 아니에요.",
            `- ${NULL_NOTE}`,
            "- `groupSlug`는 `/api/catalog`의 `groups[].slug`예요. 응답이 가장 크니 필요한 품목군만 부르세요.",
          ].join("\n"),
          parameters: [
            guParam,
            {
              name: "groupSlug",
              in: "path",
              required: true,
              description: "품목군 slug (`/api/catalog`의 `groups[].slug`). 목록은 매주 바뀔 수 있어요.",
              schema: { type: "string" },
              example: "apple",
            },
          ],
          responses: {
            "200": { description: "품목군 가격", content: json(ref("GroupResponse"), { basis: basisExample, data: groupExample }) },
            "404": notFound,
            ...readErrors,
          },
        },
      },
      "/api/items/{itemId}/districts": {
        get: {
          operationId: "getItemByDistricts",
          tags: ["가격"],
          summary: "한 품목의 자치구별 가격 비교 (서울 전체 + 25개 구)",
          description: [
            `한 품목을 서울 전체와 25개 자치구에서 판매처 유형별로 비교해요. ${BASIS_NOTE}`,
            "",
            "- 자치구 간 가격 비교 질문에 써요. `rows`는 항상 26행(서울 전체 먼저, 그다음 구)이에요. 표로 정리하기 좋아요.",
            `- ${NULL_NOTE} 조사가 없는 구는 비교에서 빼고 그 사실을 말해 주세요.`,
            "- 추이(월별)는 없어요. 추이는 품목군 API를 쓰세요.",
          ].join("\n"),
          parameters: [
            {
              name: "itemId",
              in: "path",
              required: true,
              description: "품목 id (`/api/catalog`의 `items[].id`). 양의 정수가 아니거나 목록에 없으면 404예요.",
              schema: { type: "integer", minimum: 1 },
              example: appleItem.id,
            },
          ],
          responses: {
            "200": { description: "자치구별 가격", content: json(ref("ItemDistrictsResponse"), { basis: basisExample, data: itemDistrictsExample }) },
            "404": notFound,
            ...readErrors,
          },
        },
      },
      "/api/cpi": {
        get: {
          operationId: "getSeoulCpi",
          tags: ["지표"],
          summary: "서울 소비자물가지수 전년 동월 대비 (KOSIS)",
          description:
            "통계청 KOSIS의 서울 소비자물가지수가 1년 전 같은 달보다 몇 % 변했는지예요. 생필품 가격 조사와는 다른 지표이고, `month`는 지수의 기준 월이지 가격 조사 기간이 아니에요. 본문이 `null`이면 오류가 아니라 최근 데이터가 없다는 뜻이에요.",
          responses: {
            "200": { description: "전년 동월 대비 % 또는 null", content: json({ anyOf: [ref("CpiChange"), { type: "null" }] }, { month: "2026-11-01", pct: 2.5 }) },
            ...readErrors,
          },
        },
      },
      "/api/revalidate": {
        post: {
          operationId: "revalidate",
          tags: ["관리"],
          summary: "캐시 무효화 (주간 수집 후 운영용)",
          description: "주간 수집이 끝나면 호출해 사이트와 API 캐시를 비워요. 비밀 토큰이 필요하며 AI 비서는 쓰지 않아요.",
          security: [{ bearerAuth: [] }],
          responses: {
            "200": { description: "무효화 완료", content: json(ref("RevalidateResult"), { revalidated: true, at: "2026-12-16T08:53:00.000Z" }) },
            "401": { description: "토큰 불일치", content: json(ref("Error"), { error: "unauthorized" }) },
            "500": { description: "서버에 토큰이 설정되지 않음", content: json(ref("Error"), { error: "REVALIDATE_SECRET is not set" }) },
          },
        },
      },
    },
    components: {
      securitySchemes: { bearerAuth: { type: "http", scheme: "bearer" } },
      schemas: {
        Error: {
          type: "object",
          description: "앱이 만든 오류 응답. 플랫폼이 앞단에서 막은 응답에는 보장되지 않아요.",
          required: ["error"],
          properties: { error: { type: "string" } },
        },
        Basis: {
          type: "object",
          description: `최근 ${WINDOW_WEEKS}주 비교 창 (KST)`,
          required: ["week", "from", "to"],
          additionalProperties: false,
          properties: {
            week: { ...DATE, description: "마지막 완전 주차의 월요일" },
            from: { ...DATE, description: "조사 기간 시작일" },
            to: { ...DATE, description: "조사 기간 종료일" },
          },
        },
        CatalogItem: {
          type: "object",
          required: ["id", "name", "groupSlug"],
          additionalProperties: false,
          properties: {
            id: { type: "integer", minimum: 1, description: "품목 id" },
            name: { type: "string", description: "품목 이름 (규격 포함, 원본 표기)" },
            groupSlug: { type: "string", description: "속한 품목군 slug" },
          },
        },
        CatalogGroup: {
          type: "object",
          required: ["slug", "name", "category", "icon", "items"],
          additionalProperties: false,
          properties: {
            slug: { type: "string" },
            name: { type: "string", description: "품목군 이름 (예: 사과)" },
            category: { type: "string", description: "분류 키 (Category.key)" },
            icon: { type: "string", description: "아이콘 경로 (사이트 기준)" },
            items: { type: "array", items: ref("CatalogItem") },
          },
        },
        Category: {
          type: "object",
          required: ["key", "name", "groups"],
          additionalProperties: false,
          properties: {
            key: {
              type: "string",
              enum: [...CATEGORIES.map((c) => c.key), "etc"],
              description: `${CATEGORIES.map((c) => `\`${c.key}\`=${c.name}`).join(", ")}, \`etc\`=기타. 품목이 없는 분류는 빠져요.`,
            },
            name: { type: "string" },
            groups: { type: "array", items: ref("CatalogGroup") },
          },
        },
        Catalog: {
          type: "object",
          required: ["groups", "categories"],
          additionalProperties: false,
          properties: {
            groups: { type: "array", items: ref("CatalogGroup") },
            categories: { type: "array", items: ref("Category") },
          },
        },
        Stat: {
          type: "object",
          description: `최근 ${WINDOW_WEEKS}주 평균과 직전 ${WINDOW_WEEKS}주 비교. ${NULL_NOTE}`,
          required: ["price", "change", "pct", "n", "prevN", "usualPct", "yoyPct"],
          additionalProperties: false,
          properties: {
            price: { ...nullable("integer"), description: `최근 ${WINDOW_WEEKS}주 평균 가격, 원` },
            change: { ...nullable("integer"), description: `직전 ${WINDOW_WEEKS}주 평균 대비 변동액, 원` },
            pct: { ...nullable("number"), description: "직전 대비 변동률 %, 소수 첫째 자리" },
            n: { type: "integer", minimum: 0, description: "최근 창 표본 수" },
            prevN: { type: "integer", minimum: 0, description: "직전 창 표본 수" },
            usualPct: { ...nullable("integer"), description: `평소 가격(최근 ${USUAL_MONTHS}개월 월평균) 대비 %, 정수` },
            yoyPct: { ...nullable("integer"), description: "1년(52주) 전 같은 창 대비 %, 정수" },
          },
        },
        ByMarket: {
          type: "object",
          description: `판매처 유형별 통계. 세 키가 항상 있고, 조사 없는 유형은 price가 null이에요. ${marketList}`,
          required: ["all", "traditional", "mart"],
          additionalProperties: false,
          properties: { all: ref("Stat"), traditional: ref("Stat"), mart: ref("Stat") },
        },
        Mover: {
          type: "object",
          required: ["itemId", "name", "groupSlug", "stat"],
          additionalProperties: false,
          properties: {
            itemId: { type: "integer", minimum: 1 },
            name: { type: "string" },
            groupSlug: { type: "string" },
            stat: ref("Stat"),
          },
        },
        HomeData: {
          type: "object",
          required: ["up", "down", "cheap", "pricey"],
          additionalProperties: false,
          properties: {
            up: { type: "integer", minimum: 0, description: `직전 ${WINDOW_WEEKS}주보다 ${FLAT_PCT}% 이상 오른 품목 수` },
            down: { type: "integer", minimum: 0, description: `직전 ${WINDOW_WEEKS}주보다 ${FLAT_PCT}% 이상 내린 품목 수` },
            cheap: { type: "array", maxItems: MOVER_COUNT, items: ref("Mover"), description: "평소보다 가장 싼 품목 (등락 순위 아님)" },
            pricey: { type: "array", maxItems: MOVER_COUNT, items: ref("Mover"), description: "평소보다 가장 비싼 품목 (등락 순위 아님)" },
          },
        },
        MonthPoint: {
          type: "object",
          required: ["month", "price"],
          additionalProperties: false,
          properties: { month: MONTH, price: { ...nullable("integer"), description: "월평균 가격, 원. null = 그 달 조사 없음" } },
        },
        MonthLines: {
          type: "object",
          description: `판매처 유형별 최근 ${CHART_MONTHS}개월 월평균 (오래된 달부터)`,
          required: ["all", "traditional", "mart"],
          additionalProperties: false,
          properties: Object.fromEntries(
            MARKET_TYPES.map((m) => [m.key, { type: "array", minItems: CHART_MONTHS, maxItems: CHART_MONTHS, items: ref("MonthPoint") }]),
          ),
        },
        ItemDetail: {
          type: "object",
          required: ["id", "name", "stats", "months", "seoulMonths"],
          additionalProperties: false,
          properties: {
            id: { type: "integer", minimum: 1 },
            name: { type: "string" },
            stats: ref("ByMarket"),
            months: ref("MonthLines"),
            seoulMonths: { anyOf: [ref("MonthLines"), { type: "null" }], description: "서울 전체 선. gu가 seoul이면 null" },
          },
        },
        GroupDetail: {
          type: "object",
          required: ["group", "items", "partialMonth"],
          additionalProperties: false,
          properties: {
            group: ref("CatalogGroup"),
            items: { type: "array", items: ref("ItemDetail") },
            partialMonth: { anyOf: [MONTH, { type: "null" }], description: "아직 수집 중인 달, 없으면 null" },
          },
        },
        DistrictRow: {
          type: "object",
          required: ["slug", "name", "stats"],
          additionalProperties: false,
          properties: {
            slug: { type: "string", enum: DISTRICTS.map((d) => d.slug) },
            name: { type: "string", description: "자치구 이름 (서울 전체 포함)" },
            stats: ref("ByMarket"),
          },
        },
        ItemByDistricts: {
          type: "object",
          required: ["item", "rows"],
          additionalProperties: false,
          properties: {
            item: ref("CatalogItem"),
            rows: { type: "array", minItems: DISTRICTS.length, maxItems: DISTRICTS.length, items: ref("DistrictRow") },
          },
        },
        CpiChange: {
          type: "object",
          required: ["month", "pct"],
          additionalProperties: false,
          properties: { month: { ...MONTH, description: "지수 기준 월" }, pct: { type: "number", description: "전년 동월 대비 %, 소수 첫째 자리" } },
        },
        HomeResponse: wrapped("HomeData"),
        GroupResponse: wrapped("GroupDetail"),
        ItemDistrictsResponse: wrapped("ItemByDistricts"),
        RevalidateResult: {
          type: "object",
          required: ["revalidated", "at"],
          properties: { revalidated: { const: true }, at: { type: "string", format: "date-time" } },
        },
      },
    },
  };
}

function wrapped(data: string) {
  return {
    type: "object",
    description: "가격 조사 데이터와 그 조사 기간",
    required: ["basis", "data"],
    additionalProperties: false,
    properties: { basis: ref("Basis"), data: ref(data) },
  };
}
