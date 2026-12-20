# OpenAPI 명세 (서울 물가 조회 API) Specification

> 상태: **구현됨 (2026-12-20)** — 구현에서 정한 사항은 §10 구현 메모
> 실측 기준일: 2026-12-15, 브랜치 `develop`
> 관련 스펙: `docs/specs/collector-observability/specification.md`, `docs/specs/001-fsd-gradual-adoption/specification.md`
> 관련 문서: `docs/architecture/fsd-layers.md`, `docs/web-plan.md`

## 1. Goal

현재 서버 함수(`entities/price/api/*`)가 돌려주는 가격 데이터를 **추측 없이 실제 구현 그대로** OpenAPI 3.1 명세로 정의하고, `/api/openapi.json`으로 제공하며 `/api/docs`의 Swagger UI에서 직접 테스트할 수 있게 한다. 기존 페이지·DB 조회 로직·아키텍처는 변경하지 않는다.

### 1.1 목적 — AI 비서의 데이터 조회 기반 (2026-12-15 추가)

**이 스펙의 1차 목표는, 사용자의 AI 비서가 앱 데이터를 조회해 답변할 수 있게 하는 것이다.** 사람이 Swagger UI로 확인하는 것은 2차 목적이다.

- AI 비서는 먼저 `https://price-view.vercel.app/api/openapi.json`을 읽어 사용 가능한 API와 요청 방법을 파악하고, 질문에 맞는 API를 선택해 **실제로 조회한 데이터만 근거로** 답변한다. 데이터에 없는 내용은 추측하지 않는다.
- 따라서 명세는 인간용 참조 문서가 아니라 **AI가 도구(tool)를 선택·호출하는 기계 가독 인터페이스**로 설계한다: 무인증 읽기, 안정적인 경로, 명시적 enum, operation별 사용 시점 설명과 예시, 한국어 단위·기간·지역·판매처 유형 표기 (FR-09~FR-12).
- 사용자가 AI 비서와의 대화에 붙여 넣는 연결 프롬프트는 부록 A에 원문 그대로 보존하고, 설정 화면의 "AI 비서 연결하기" 항목(FR-18)에서 사용자가 확인·복사할 수 있게 제공한다. 이 프롬프트는 **소비자(AI 비서) 측 계약**이며, 본 스펙은 그 프롬프트가 안내하는 능력(부록 A "조회할 수 있는 정보")을 API·명세가 실제로 충족하는지를 검증 대상으로 삼는다.

### 1.2 AI 활용 기능 → API 매핑과 지원 한계 (실측 근거)

부록 A의 활용 기능 6종이 현재 6개 서버 함수로 어디까지 가능한지를 정직하게 기술한다. 지원되지 않거나 부분적인 것은 명세 설명에 한계로 명시해 AI가 없는 데이터를 지어내지 않게 한다 (FR-12).

| AI 활용 기능 (프롬프트 원문) | 근거 API·데이터 | 지원 범위와 한계 |
|------------------------------|-----------------|-----------------|
| 서울 전체 및 자치구별 생필품 가격 조회 | `HomeData`(요약), `GroupDetail.items[].stats`(품목·유형별 `Stat`) | 품목 가격·변동·표본 수까지 제공. 다만 `HomeData` 자체에는 품목별 가격이 없음 (싼/비싼 상위 3개와 오른/내린 개수만) |
| 자치구 간 품목별 가격 비교 | `ItemByDistricts.rows` (26개: 서울 전체 + 25구, 항상 전부 반환) | 완전 지원. 단 품목명 → `itemId` 해석은 카탈로그에서 해야 함 (FR-11) |
| 전통시장과 대형마트 가격 비교 | `ByMarket{all, traditional, mart}`의 `Stat`, `months`/`seoulMonths` 시계열 | 완전 지원. 데이터 없는 유형은 `EMPTY_STAT`(가격 `null`)으로 반환되며, AI는 이를 "조사 없음"으로 답해야 함 |
| 품목별 최근 가격 추이 분석 | `ItemDetail.months`/`seoulMonths` (최근 12개월, `YYYY-MM-01` × 가격) | 완전 지원 (12개월 한도, 미조사 월은 `null` 간격) |
| 최근 4주 평균과 직전 4주 평균 비교 | `Stat{price, change, pct, n, prevN}`, 창 정의는 `Basis{from, to}` + `rules.ts` (`WINDOW_DAYS=28`, `WINDOW_WEEKS=4`) | 완전 지원. 조사 데이터 응답에는 `basis`가 함께 실려 오므로(OQ-2 결정) AI가 추가 호출 없이 조사 기간을 병기할 수 있음 |
| 가격 상승·하락 품목 분석 | `HomeData{up, down}` 개수, `cheap`/`pricey` | **부분 지원 — 주의.** `up`/`down`은 개수뿐이고 품목 목록이 아니다. `cheap`/`pricey`는 등락 순위가 아니라 **평소 가격 대비** 상위 3개(`MOVER_COUNT`)이며 표본 4개 이상 조건이 붙는다. 전 품목 등락 목록이 필요하면 품목군별 `Stat.pct`를 전수 조회해야 하며, 명세 설명은 이 차이를 명시해야 한다 (FR-12) |

---

## 2. Current State (실측 — 2026-12-15 코드 기준)

### 2.1 HTTP API는 1개뿐이다

`apps/web/app/api/` 아래 Route Handler는 `revalidate/route.ts` 하나뿐이며, 읽기용 HTTP API는 존재하지 않는다. 페이지(RSC)가 서버 함수를 직접 호출한다.

| HTTP API | 위치 | 실측 동작 |
|----------|------|-----------|
| `POST /api/revalidate` | `apps/web/app/api/revalidate/route.ts` | `Authorization: Bearer <REVALIDATE_SECRET>` 필수. `REVALIDATE_SECRET` 미설정 → `500 {"error":"REVALIDATE_SECRET is not set"}`. 토큰 불일치(길이 상이 포함, `timingSafeEqual`) → `401 {"error":"unauthorized"}`. 성공 → `200 {"revalidated": true, "at": "<ISO 8601>"}` (`revalidatePath("/", "layout")`로 전체 무효화) |

읽기 데이터는 전부 아래 서버 함수가 공급한다. **OpenAPI가 문서화할 대상은 이 함수들의 반환값이며, 신규 HTTP 엔드포인트는 이 함수들을 감싸는 얇은 Route Handler로 정의한다** (함수·SQL·계산 로직 변경 없음).

### 2.2 공개 서버 함수 인벤토리 (문서화 대상)

진입점: `apps/web/src/entities/price/index.server.ts` (`import "server-only"`). 전부 `entities/price/api/*.ts`에 있다.

| # | 함수 | 시그니처 | 반환값 (실측 타입) | 실패 시 실측 동작 |
|---|------|---------|-------------------|-------------------|
| F-1 | `getBasis` | `(): Promise<Basis>` (`api/basis.ts`) | `{week, from, to}` — `YYYY-MM-DD` 문자열. `week`=마지막 완전 주차 월요일, `from`=창 시작일, `to`=창 종료일 | `agg_weekly_prices`가 비어 있으면 `pickBasis`가 `Error("agg_weekly_prices is empty")` throw (`model/compute.ts:30`) |
| F-2 | `getCatalog` | `(): Promise<{groups, categories}>` (`api/catalog.ts`) | 현재 창에 서울 전체 가격이 있는 품목만 포함. 그룹 없음 품목은 `etc/기타` 그룹으로 묶임 | F-1 실패가 전파됨 |
| F-3 | `getHome` | `(gu: string): Promise<HomeData>` (`api/pages.ts`) | `{up, down, cheap[], pricey[]}` — `cheap`/`pricey`는 각 최대 3개 (`MOVER_COUNT`) | `resolveDistrict`가 DB에 없는 slug면 `Error("unknown district <slug>")` throw |
| F-4 | `getGroupDetail` | `(gu: string, slug: string): Promise<GroupDetail \| undefined>` | `{group, items[], partialMonth}`. `undefined`=카탈로그에 없는 품목군 slug | 구 ≠ `seoul`일 때 `seoulMonths` 제공, 구 slug가 DB에 없으면 throw (품목군 조회가 먼저라, 품목군 없음이 우선) |
| F-5 | `getItemByDistricts` | `(itemId: number): Promise<ItemByDistricts \| undefined>` | `{item, rows[]}` — `rows`는 항상 26개 (서울 전체 + 25구, `DISTRICTS` 순서) | 카탈로그에 없는 품목이면 `undefined`. 숨김 품목·현재 창에 서울 전체 가격이 없는 품목도 카탈로그에서 제외되므로 `undefined` |
| F-6 | `getSeoulCpi` | `(): Promise<CpiChange \| null>` (`api/cpi.ts`) | `{month: "YYYY-MM-01", pct}` (소수 첫째 자리) 또는 `null` | **throw하지 않음**: 테이블 없음·오래됨(3개월 초과)·12개월 전 쌍 없음 등 모든 실패를 catch해서 `null` 반환 (홈 화면을 깨지 않기 위함) |

문서화 **대상 아님** (내부 함수): `getLookups`, `resolveDistrict`, `getGroup`, `recentStats` (SQL fragment를 받음), `rows`/`days`/`districtFilter`/`idList` (`shared/api/db.ts`).

### 2.3 페이지 → 함수 매핑 (엔드포인트 설계의 근거)

| 페이지 경로 | 호출 함수 | 검증·404 규칙 (실측) |
|-------------|-----------|----------------------|
| `/[gu]` (`src/pages/home/ui/HomePage.tsx`) | `getHome(gu)`, `getBasis()`, `getCatalog()`, `getSeoulCpi()` | `districtBySlug(gu)` 실패 → `notFound()` (404) |
| `/[gu]/[group]` (`src/pages/group/ui/GroupPage.tsx`) | `getGroupDetail(gu, group)`, `getBasis()` | 구 slug 실패 → 404가 먼저. 그다음 품목군 없음(`undefined`) → 404 |
| `/items/[itemId]/districts` (`src/pages/item-districts/ui/ItemDistrictsPage.tsx`) | `getItemByDistricts(id)`, `getBasis()` | `Number.isInteger(id) && id > 0`이 아니면 조회 없이 `undefined` → 404. 없는 품목도 404 |

404 규칙의 E2E 근거: `apps/web/e2e/errors.spec.ts` (`/nowhere`, `/seoul/nowhere`, `/items/0/districts`, `/items/abc/districts`, `/items/99999999/districts` 전부 404).

**핵심 제약**: 페이지들은 `getBasis()`를 별도로 호출해 기준 주간 문구를 만든다. 즉 화면 단위 데이터 = 함수 반환값 + `Basis`다. HTTP로는 OQ-2 결정대로 **조사 데이터 응답 3종(`home`/`groups`/`items`)만 `{basis, data}`로 래핑**하고 나머지는 래핑하지 않는다.

### 2.4 응답 스키마의 실측 규칙 (`entities/price/model/types.ts`, `model/compute.ts`)

- `Stat`: `{price, change, pct, n, prevN, usualPct, yoyPct}`. 금액·변동액·률은 전부 **원 단위 정수**로 반올림(`Math.round`), `pct`만 소수 첫째 자리. 조사 없음/비교 기준 없음이면 `null`. `usualPct`는 최근 12개월 월평균 중 10개월 이상 있어야 산출(`USUAL_MIN_MONTHS`), `yoyPct`는 52주 전 창 기준 정수 %.
- `ByMarket`: `{all, traditional, mart}` 세 키가 **항상** 존재. 데이터 없는 유형은 `EMPTY_STAT`(`price: null, n: 0, ...`)로 채워짐. `all`=전체(`market_type_id IS NULL`).
- `MonthPoint[]`: 최근 12개월(`CHART_MONTHS`)의 `YYYY-MM-01` × 가격(`number | null`, 미조사 월은 `null`).
- `GroupDetail.partialMonth`: 기준 월이 현재 월(KST) 이상이면 그 월(`YYYY-MM-01`), 아니면 `null`.
- `Category.key`: `vegetable | fruit | meat | fish | grocery | household` + 카탈로그가 덧붙이는 `etc` (빈 분류는 제외됨).
- `HomeData.up/down`: ±1% 미만(`FLAT_PCT`)은 보합으로 미계수. `cheap/pricey` 선별은 `n >= 4`(`MOVER_MIN_SAMPLES`) + `|usualPct| >= 1`인 품목만.
- 날짜는 전부 `YYYY-MM-DD` 문자열(`month`는 `YYYY-MM-01`). KST 기준(`@priceview/shared/dates`).

### 2.5 실행·아키텍처 제약 (스펙이 지켜야 할 것들)

- 페이지는 `revalidate = false` 정적 생성이며 DB는 **빌드/첫 방문 시에만** 읽는다 (`shared/api/db.ts`: "runs while a page is built, never per visitor"). 신규 읽기 API는 요청 시점에 실행되는 첫 경로가 되므로, 캐시 정책을 명세에 명시해야 한다 (OQ-5).
- DB 연결은 Neon WebSocket Pool (`createWebDb`, `max: 3`, `packages/db/src/client.ts`). HTTP 조회로 바꾸지 않는다 (주석 명시: Next `fetch` 캐시와 충돌).
- FSD 규칙: 루트 `app/`의 `route.ts`는 라우팅만 담당하고 데이터 가공을 넣지 않는다. 서버 조회는 `@/entities/price/index.server` 공개 API로만 가져온다 (`docs/architecture/fsd-layers.md`, steiger 검사).
- 규칙 상수는 `entities/price/config/rules.ts` 한 곳 (창 4주, 보합 1%, 평소 12개월, CPI 표시 기한 3개월 등). 명세는 이 값들을 설명 문구로 인용하되 값을 복제해 별도 진실로 만들지 않는다.
- 안드로이드 앱은 배포된 웹(`https://price-view.vercel.app`)을 로드한다 (Capacitor). API 추가가 기존 페이지 동작에 영향을 주면 안 된다.
- 보안 현황 (2026-12-15 실측): `apps/web`에 middleware·Rate Limit·CORS·`Cache-Control` 헤더가 **전무**하다. 배포는 Vercel(`apps/web/vercel.json`의 `regions: ["sin1"]`만 존재)이며 Firewall/WAF 설정은 저장소가 아닌 플랫폼 측 설정이다. 공개 가격 데이터이므로 로그인으로 숨기지 않되, 대량 무단 수집·비용 폭증 방어는 신규 API에서 처음 갖추는 영역이다 (§5.1).

---

## 3. Desired State (어떻게 되어야 하는가)

### 3.1 제공되는 것

1. **`GET /api/openapi.json`** — OpenAPI **3.1** JSON 문서. `Content-Type: application/json`. 명세 안에는 DB 접속 정보·`REVALIDATE_SECRET` 등 비밀값이 절대 포함되지 않는다.
2. **`GET /api/docs`** — Swagger UI 페이지. 위 명세를 로드해 전 엔드포인트를 **Try it out**으로 직접 호출할 수 있고, `POST /api/revalidate`용 Bearer 토큰을 Authorize로 입력할 수 있다 (토큰은 사용자가 직접 입력하는 값이며 서버에 저장·주입되지 않는다).
3. **읽기 엔드포인트들** — §2.2의 6개 공개 함수를 HTTP로 노출한다. 파라미터·응답·오류는 아래 FR대로 명세에 정의하고, 실제 응답이 명세와 일치하는지 테스트로 검증한다.
4. **기존 `POST /api/revalidate`** 를 명세에 포함한다 (현재 동작 그대로: 200/401/500과 `{error}` 응답 포함).
5. **설정 화면 "AI 비서 연결하기" 항목** — `/settings`에서 팝업으로 부록 A 프롬프트 전문을 표시하고 복사할 수 있게 한다 (FR-18).

### 3.2 엔드포인트 인벤토리 (OQ-1 확정: A. 함수 1:1 평면 매핑)

아래 경로가 확정안이다 (2026-12-15 사용자 결정, §6 OQ-1). 대응 관계는 서버 함수와 1:1이다.

| 엔드포인트 | 대응 함수 | 파라미터 | 성공 응답 (200) 스키마 |
|-------------------|-----------|---------|------------------------|
| `GET /api/basis` | F-1 `getBasis` | 없음 | `Basis` |
| `GET /api/catalog` | F-2 `getCatalog` | 없음 | `{groups: CatalogGroup[], categories: Category[]}` |
| `GET /api/home/{gu}` | F-3 `getHome` | 경로 `gu` — §4.1의 26개 slug enum | `{basis: Basis, data: HomeData}` (OQ-2 래핑) |
| `GET /api/groups/{gu}/{groupSlug}` | F-4 `getGroupDetail` | 경로 `gu` enum, 경로 `groupSlug` (카탈로그 slug) | `{basis: Basis, data: GroupDetail}` (OQ-2 래핑) |
| `GET /api/items/{itemId}/districts` | F-5 `getItemByDistricts` | 경로 `itemId` — 양의 정수 | `{basis: Basis, data: ItemByDistricts}` (OQ-2 래핑) |
| `GET /api/cpi` | F-6 `getSeoulCpi` | 없음 | `CpiChange` 또는 `null` (OQ-3 확정: 본문 `null` = 데이터 없음) |
| `POST /api/revalidate` | 기존 Route Handler | 헤더 `Authorization: Bearer …`, 본문 없음 | `{revalidated: true, at: string(date-time)}` |

명세의 `components/schemas`는 `types.ts`의 타입명(`Basis`, `CatalogGroup`, `CatalogItem`, `Category`, `Stat`, `ByMarket`, `Mover`, `HomeData`, `MonthPoint`, `ItemDetail`, `GroupDetail`, `DistrictRow`, `ItemByDistricts`, `CpiChange`)을 그대로 사용한다. 예시값은 `compute.test.ts`의 실측 픽스처(예: CPI `{"month":"2026-11-01","pct":2.5}`, 기준 주간 예시)에서 가져오며, 실제 DB를 조회해 만든 것처럼 꾸미지 않는다.

**래핑 범위 (OQ-2 결정)**: `{basis, data}` 래핑은 가격 조사 데이터 응답 3종에만 적용한다. `basis`·`catalog`·`cpi`·`revalidate`는 래핑 없이 기존 반환 형태 그대로다. 래핑 응답의 예시도 래퍼가 포함된 실제 형태여야 한다 (FR-09).

### 3.3 오류 응답 (실측 동작을 HTTP 상태로 매핑)

| 상황 (실측 근거) | HTTP | 명세에 정의할 응답 |
|------------------|------|-------------------|
| `gu`가 26개 slug에 없음 (페이지 `districtBySlug` → 404, E2E 실측) | **404** | 공용 `Error` 스키마 `{error: string}` (OQ-4 확정) |
| `groupSlug`가 카탈로그에 없음 (`getGroupDetail` → `undefined`) | **404** | 오류 스키마 |
| `itemId`가 양의 정수가 아님 / 카탈로그에 없는 품목 (`getItemByDistricts` → `undefined`, 페이지 가드) | **404** (400 아님 — 페이지 실동작을 그대로 따른다) | 오류 스키마 |
| 검증 순서 | — | 구 slug 검증을 품목군·품목 검증보다 **먼저** 한다 (페이지 `GroupPage`의 순서와 동일) |
| `agg_weekly_prices` 비어 있음 등 `getBasis` throw, DB 접속 실패(`DATABASE_URL` 미설정 포함) | **500** | 오류 스키마. 500 본문에 내부 오류 메시지·SQL·스택을 노출하지 않는다 |
| `POST /api/revalidate` 토큰 불일치 / 시크릿 미설정 | **401 / 500** | 기존 실측 응답 그대로 문서화: `{"error":"unauthorized"}`, `{"error":"REVALIDATE_SECRET is not set"}` |
| CPI 데이터 없음·오래됨·테이블 없음 | **200 + `null`** (F-6가 throw하지 않음) | OQ-3 확정 표현. 오류 응답이 아님을 명세 설명에 명시 (FR-12) |
| 호출 제한 초과 (§5.1 FR-14) | **429 Too Many Requests** | **앱이 생성하는 응답**: 공용 `Error` 스키마 `{error: string}` (OQ-4 확정) + `Retry-After` 헤더. **플랫폼(Vercel Firewall)이 차단한 응답**: 앱 코드에 도달하지 않을 수 있으며 형식은 `{error}`와 일치하지 않을 수 있다 — 명세에서는 플랫폼 차단 응답을 앱 오류와 구분해 설명하고, `{error}` 스키마를 플랫폼 응답에 보장하지 않는다 (OQ-9 확정) |

---

## 4. Functional Requirements

- **FR-01** 명세는 OpenAPI 3.1 JSON으로 `GET /api/openapi.json`에서 제공되어야 한다. 명세에 `/api/docs`·`/api/openapi.json` 자체를 operation으로 포함할지는 §5.1의 노출 정책(OQ-6)과 함께 Plan에서 확정한다 (포함한다면 읽기 전용 항목으로 기술).
- **FR-02** 명세는 §3.2 인벤토리의 모든 엔드포인트를 포함하고, 각 엔드포인트마다 파라미터(경로/헤더), 성공 응답 스키마, 오류 응답(해당 상태코드), 설명을 정의해야 한다. 추측으로 만든 파라미터·필드는 금지 — §2의 실측만 근거로 삼는다.
- **FR-03** 응답 스키마는 §2.4의 실측 규칙을 반영해야 한다: `ByMarket` 3키 상존과 `EMPTY_STAT` 채움, `MonthPoint` 12개월 길이와 `null` 허용, `Stat`의 `null` 가능 필드와 반올림 단위(정수 원, `pct` 소수 첫째 자리), `Category.key` enum(6개 + `etc`), 날짜 형식 `YYYY-MM-DD` / `month`의 `YYYY-MM-01`.
- **FR-04** `gu` 파라미터는 §4.1의 26개 slug enum으로 정의한다. `groupSlug`는 카탈로그가 동적이므로 enum으로 고정하지 않고 설명으로 기술한다 (예시: `apple` — `scripts/try-queries.ts` 실측). `itemId`는 `integer, minimum: 1`로 정의하되, 검증 실패 시 404 정책을 설명에 명시한다 (§3.3).
- **FR-05** `GET /api/docs`는 Swagger UI를 제공해 모든 엔드포인트를 Try it out으로 호출할 수 있어야 하며, `/api/openapi.json`을 명세 URL로 사용해야 한다. `POST /api/revalidate`는 Bearer Authorize 입력이 가능해야 한다. 문서 페이지 접근 자체는 DB 조회를 발생시키지 않아야 하고, Try it out 요청에는 FR-14의 Rate Limit이 동일하게 적용된다 (OQ-6 확정).
- **FR-06** 오류 응답은 §3.3 표의 상태코드 매핑을 따라야 하고, 공용 오류 스키마 `{error: string}` (OQ-4 확정)를 전 엔드포인트에 재사용해야 한다. 이 스키마는 **애플리케이션이 생성하는 오류 응답**에 적용되며, 플랫폼(Vercel Firewall)이 차단한 응답에는 보장하지 않는다 (OQ-9 확정, §3.3).
- **FR-07** 명세와 실제 응답 사이의 일치는 자동 테스트로 검증되어야 한다: 각 읽기 엔드포인트의 실제 응답이 명세 스키마를 만족하는지, §3.3의 404/401/500 케이스가 명세대로 동작하는지. (테스트 방식·도구는 Plan 단계에서 확정)
- **FR-08** 기존 동작은 그대로 유지되어야 한다: 기존 페이지 5종(`/`, `/[gu]`, `/[gu]/[group]`, `/items/[id]/districts`, `/settings`, `/privacy`), `POST /api/revalidate`, 서버 함수 6개의 시그니처·SQL·계산 로직, DB 스키마.
- **FR-09 (AI 기계 가독성)** 명세는 AI 비서가 명세만으로 API를 선택·호출할 수 있어야 한다. 각 operation마다 `summary`(무엇을 조회하는지)와 `description`(언제 쓰고 언제 쓰지 않는지, §1.2의 대안 API와의 차이, 전제 조건)을 한국어(앱 UI 언어)로 기술하고, `operationId`를 부여한다. 모든 성공 응답에는 실제 형태의 예시(`example`/`examples`)를 포함한다 — 예시는 `compute.test.ts` 픽스처 등 실측값만 사용한다.
- **FR-10 (AI 답변 메타데이터)** 부록 A의 답변 원칙(단위·조사 기간·지역·판매처 유형 명시, 금액+변화율 병기)이 성립하려면 명세가 다음을 설명에 명시해야 한다: ① 모든 금액 필드의 단위는 **원(KRW) 정수** (반올림 단위는 §2.4), ② 조사 기간은 `Basis{week, from, to}` — 조사 데이터 응답 3종에는 OQ-2 결정대로 `basis`가 래핑되어 함께 오므로, AI는 추가 호출 없이 그 응답의 `basis`로 기간을 답한다. 특히 최근 4주/직전 4주 비교를 답할 때 필수이며, `cpi` 응답에는 basis가 실리지 않으므로 CPI 월(`month`)을 가격 조사 기간으로 오인하지 말아야 함, ③ 지역은 요청 파라미터 `gu`와 응답 행의 `slug`/`name`으로 식별되며, `HomeData`·`GroupDetail` 응답 자체에는 지역이 에코되지 않으므로 AI는 요청한 `gu`를 답변에 명시해야 함, ④ 판매처 유형 키 `all`/`traditional`/`mart`는 각각 전체/전통시장/대형마트 (`MARKET_TYPES`의 `name`).
- **FR-11 (이름 → ID 해석 경로)** AI가 품목명·품목군명으로만 질문받을 때를 대비해, 명세는 해석 절차를 기술해야 한다: 카탈로그(`CatalogGroup.items[].{id, name, groupSlug}`)에서 품목명·`groupSlug`를 찾아 `itemId`/`groupSlug`를 확정하는 순서. 자치구는 §4.1 enum 설명에 slug↔한글명(`name`) 대응을 기술한다.
- **FR-12 (한계·환각 방지)** 명세 설명은 §1.2의 한계를 그대로 명시해야 한다: `cheap`/`pricey`가 등락 순위가 아닌 평소 대비 상위 3개라는 점, `up`/`down`이 개수뿐이라는 점, `Stat.price === null`과 시계열 `null`이 "0원"이 아니라 "조사 없음"이라는 점, CPI `null`이 오류가 아닌 데이터 없음이라는 점. 오류 응답(4xx/5xx)도 스키마에 정의해 AI가 실패를 성공처럼 답하지 않게 한다.
- **FR-13 (AI 접근성)** 읽기 엔드포인트와 `/api/openapi.json`은 무인증으로 접근 가능해야 하며(NFR-04), 브라우저 환경의 AI 비서도 조회할 수 있도록 CORS 허용 헤더(`Access-Control-Allow-Origin: *` 등, 자격 증명 없는 공개 GET 기준)를 응답에 포함해야 한다. 정확한 헤더 정책은 Plan에서 확정하되, 동작은 자동 테스트로 확인한다.
- **FR-14 (Rate Limiting)** 읽기 API와 `/api/openapi.json`에는 엔드포인트 등급별 호출 횟수 제한을 적용한다 (§5.1 표의 초기값, OQ-8 확정: IP 기준, 등급별 분당 + 전체 시간당). 초과 시 `429` + `Retry-After` 헤더를 반환한다. 제한은 서버리스 인스턴스 간에 **공유**되어야 하며, 인스턴스별 인메모리 카운터는 충족으로 보지 않는다 (NFR-09). 강제 위치는 플랫폼 우선이다(OQ-9 확정: Vercel Firewall이 1·2차 방어, 앱에 Redis를 도입하지 않음) — 플랫폼이 차단한 응답은 앱 코드에 도달하지 않을 수 있고 `{error}` 형식을 따르지 않을 수 있으므로, 명세는 플랫폼 차단 응답과 앱 생성 오류를 구분해 기술한다 (§3.3). AI 비서의 정상 조회(질문당 수 회 호출)도 이 제한 안에서 동작해야 하고, AI라고 해서 제한이 면제되지 않는다.
- **FR-15 (조회 범위 서버 강제)** 반환 범위는 서버가 고정하며 클라이언트 파라미터로 넓힐 수 없다: 기간은 최근 12개월(`CHART_MONTHS`)로 고정되고, 자치구 응답은 26행 고정, 정렬·임의 SQL 조건 파라미터는 존재하지 않는다. 향후 파라미터가 생겨도 서버 측 상한으로 강제하고, 명세에 적는 것만으로 갈음하지 않는다. §4.1 enum·양의 정수 `itemId` 검증(§3.3)은 파라미터 검증 계층으로 재사용한다.
- **FR-16 (캐싱·비용 보호)** 동일 조건의 반복 조회는 DB에 닿지 않아야 한다: `Cache-Control: public, s-maxage=3600` + `stale-while-revalidate` 공유 캐시를 적용하고(OQ-5 확정, TTL은 실제 갱신 주기에 맞춰 조정), 주간 수집 후 기존 `POST /api/revalidate` 흐름과 연동해 캐시를 무효화한다. 캐시 히트/미스는 §8에서 검증 가능해야 한다.
- **FR-17 (스캔 탐지 로그)** 요청 로그로 데이터 스캔 패턴을 기록한다: 짧은 시간의 서로 다른 품목·품목군 대량 조회, 26개 자치구(`gu`) 반복 순회, slug/`itemId` 무차별 대입으로 인한 비정상적 404율, 다중 API 조합 수집. 본 API에는 페이지네이션이 없으므로 "연속 페이지 조회"는 품목군·품목 열거로 번역한다. 탐지 시 1차 대응은 제한 강화이며, 자동 차단 봇 탐지 시스템은 범위 밖 (§7). 로그에는 비밀값·개인정보를 남기지 않는다.
- **FR-18 (설정 화면 "AI 비서 연결하기")** 설정 화면(`/settings`)에 "AI 비서 연결하기" 항목을 추가해, 사용자가 부록 A의 프롬프트를 확인하고 AI 비서와의 대화에 붙여 넣을 수 있게 한다. 팝업 안내 문구: "아래 내용을 복사해 AI 비서와의 대화에 붙여 넣고 궁금한 것을 물어보면, AI 비서가 이 앱의 데이터를 조회해 답해요." (2026-12-20 사용자 결정: 지침·설정이 아니라 대화에 붙여 넣기)
  - **진입**: 설정 화면의 행(row) 아이템으로 제공한다. 기존 `CreditsItem` 선례처럼 행 버튼을 누르면 팝업이 열린다 — 버튼 이름·행 라벨은 "AI 비서 연결하기"로 통일한다.
  - **팝업 내용**: 프롬프트 전문(부록 A 원문)을 스크롤 가능한 영역에 표시한다. 전문은 문자 단위로 부록 A와 일치해야 하며, 단일 상수에서 렌더링해 화면 표시본과 복사본이 어긋날 수 없게 한다.
  - **복사**: 팝업에 복사 버튼을 두어 프롬프트 전문을 클립보드에 복사한다. 복사 성공 시 사용자에게 완료 피드백을 보여야 한다. 클립보드 사용이 불가한 환경에서는 실패 사실을 알리고, 화면에 전문이 그대로 있어 수동 선택·복사가 가능해야 한다.
  - **닫기·접근성**: 확인 버튼과 배경 탭으로 닫을 수 있어야 하고, 팝업 제목을 스크린 리더가 읽을 수 있게 연결한다 (`CreditsItem`의 native `<dialog>` 패턴 준수).
  - **무부작용**: 팝업을 열거나 복사해도 네트워크 호출·DB 조회·localStorage 저장이 없어야 한다. 설정 화면은 기존처럼 정적이며, 프롬프트에는 공개 명세 URL만 포함되고 비밀값은 없다.

### 4.1 `gu` slug enum (실측: `packages/shared/src/districts.ts` `DISTRICTS`)

`seoul`(서울 전체), `gangnam`, `gangdong`, `gangbuk`, `gangseo`, `gwanak`, `gwangjin`, `guro`, `geumcheon`, `nowon`, `dobong`, `dongdaemun`, `dongjak`, `mapo`, `seodaemun`, `seocho`, `seongdong`, `seongbuk`, `songpa`, `yangcheon`, `yeongdeungpo`, `yongsan`, `eunpyeong`, `jongno`, `jung`, `jungnang` — 총 26개. 이 목록은 코드 상수에서 오는 것이며 DB `districts` 테이블과 별개다 (slug가 enum에 있어도 DB 행이 없으면 F-3/F-4는 throw → 500, §3.3).

---

## 5. Non-Functional Requirements

| ID | 요구사항 |
|----|----------|
| NFR-01 | **비침습성**: 기존 함수·SQL·`compute`·`rules`·DB 스키마·페이지를 수정하지 않는다. 신규 코드는 Route Handler(얇은 래퍼)·명세/문서 코드·설정 화면의 "AI 비서 연결하기" 항목(FR-18)뿐이다. |
| NFR-02 | **FSD 준수**: `app/api/**/route.ts`는 라우팅만 담당하고, 데이터는 `@/entities/price/index.server` 공개 API로만 가져온다. `pnpm --filter @priceview/web lint:fsd` 통과 필수. |
| NFR-03 | **비밀 보호**: 명세·Docs·응답 어디에도 `DATABASE_URL`, `REVALIDATE_SECRET`, 서울 OpenAPI 키, KOSIS 키가 포함되지 않는다. Docs의 Authorize는 사용자가 브라우저에 직접 입력하는 값만 사용한다. |
| NFR-04 | **인증 정책 유지**: 읽기 엔드포인트는 공개 페이지와 같은 데이터이므로 무인증으로 둔다(단, 호출 제한 FR-14의 적용 대상이다). 유일한 쓰기성 엔드포인트 `POST /api/revalidate`의 Bearer 인증과 `timingSafeEqual` 비교는 변경하지 않는다. |
| NFR-05 | **캐시 정책 명시**: 각 읽기 엔드포인트의 `Cache-Control` 정책을 명세 설명에 기술하고 실제 응답 헤더와 일치시킨다. 확정 정책은 `public, s-maxage=3600` + `stale-while-revalidate` (OQ-5 확정, TTL은 실제 갱신 주기에 맞춰 조정). 데이터는 주 1회 수집 후 갱신이므로 "요청마다 DB"를 기본값으로 삼지 않는다. |
| NFR-06 | **명세 품질**: 명세는 OpenAPI 3.1 스키마 검증(밸리데이터)을 통과해야 하며, `operationId`와 한국어 설명(페이지 UI 언어와 동일)을 갖춘다. |
| NFR-07 | **회귀 없음**: `pnpm test`, `pnpm typecheck`(루트), `pnpm --filter @priceview/web lint:fsd`가 모두 통과해야 하고, 기존 E2E(`errors.spec.ts` 포함)가 깨지면 안 된다. |
| NFR-08 | **AI 소비 최적화**: 명세 URL은 프롬프트가 고정하는 `https://price-view.vercel.app/api/openapi.json` 그대로 제공되어야 하며, 경로는 배포 후 변경되지 않는 것을 전제로 한다. 응답은 AI 컨텍스트에 실리기 쉬운 평탄한 JSON이어야 하고(기존 함수 반환 형태를 그대로 따름), 불필요한 API 호출 없이 질문에 답할 수 있도록 operation 설명이 선택 기준을 제공한다 (FR-09, 부록 A "불필요한 API 호출은 피할 것"). |
| NFR-09 | **제한의 공유 강제**: Rate Limit 카운터는 서버리스 인스턴스를 가로질러 공유되어야 한다. 인스턴스 메모리 카운터만으로는 충족하지 않으며, §8에서 다중 인스턴스 환경에서도 제한이 지켜지는지를 검증한다. |
| NFR-10 | **비용 상한 보장**: 캐시(FR-16)·제한(FR-14)·플랫폼 방어(§5.1 1차 계층)가 함께 동작해, 반복·대량 조회가 Neon DB와 서버리스 실행 비용으로 직결되지 않아야 한다. |
| NFR-11 | **정상 사용 비침해**: 제한·탐지는 정상 사용자와 AI 비서(질문당 수 회 호출, §8 시나리오)를 차단하지 않아야 한다. 임계값은 OQ-8에서 실제 사용량 관측 후 조정 가능한 값으로 둔다. |

### 5.1 보안 요구사항 — DDoS 방어, API 호출 제한, 데이터 무단 수집 방지, 운영 비용 보호

2026-12-15 보안 검토 메모를 본 프로젝트 실측 구조에 맞게 번역한 것이다. 일반론 중 본 API에 해당하지 않는 항목(페이지네이션 크기 파라미터, 정렬 컬럼, 다중 품목 조회 파라미터)은 "해당 없음 — 단, 향후 도입 시 서버 강제"로 명시해 추측성 요구로 번지지 않게 한다.

**전제**: 공개 가격 데이터이므로 로그인을 강제하지 않는다. 대신 정상 사용은 허용하되 비정상적 대량 조회와 비용 폭증을 어렵게 만든다. 명세를 공개하는 것과 API를 무제한으로 쓰는 것은 별개다 (§1.1 AI 비서도 동일 제한 적용, FR-14).

| 계층 | 적용 수단 (Plan에서 확정) | 목적 | 본 프로젝트 실측 근거 |
|------|--------------------------|------|----------------------|
| 1차 | 플랫폼 Firewall (Vercel Firewall/WAF) | DDoS·비정상 트래픽 차단, 의심 트래픽 Challenge, 공격 시 Challenge Mode | 배포가 Vercel(sin1)이며 기본 DDoS 방어는 전 요금제 제공. 단 앱 수준 남용까지 막지는 못하므로 2차 이하가 필요 |
| 2차 | Rate Limiting (플랫폼 우선, OQ-9 확정) | API 호출 횟수 제한 → 429 + `Retry-After`. 앱 생성 429는 `{error}` 형식, 플랫폼 차단 응답은 구분 기술 (§3.3) | 현재 전무 (§2.5). 강제 위치는 Vercel Firewall 우선, 앱에 Redis를 도입하지 않는다. 인스턴스 메모리 카운터는 서버리스에서 분리되므로 단독으로는 충족하지 않는다 (NFR-09) |
| 3차 | 파라미터 검증 | 대량 조회·비정상 요청 차단 | §4.1 enum(자치구 26개), 양의 정수 `itemId` 가드는 페이지 실동작에 이미 존재 — 이를 HTTP 검증으로 재사용 (FR-15) |
| 4차 | 캐싱 (CDN·응답 캐시) | DB 부하·비용 감소, 반복 조회 흡수 | 데이터는 주 1회 갱신. 기존 페이지 정적 캐시와 같은 성격 (OQ-5, FR-16) |
| 5차 | 요청 로그·스캔 탐지 | 수집 패턴 기록 → 제한 강화 | 현재 API 요청 로그 없음 (§2.5). 탐지 신호는 FR-17 |

**Rate Limit 등급과 초기 임계값 (OQ-8 확정: IP 기준, 실제 사용량·차단 로그 관측 후 조정)** — 엔드포인트 매핑은 §3.2 확정 경로 기준:

| 구분 | 대상 엔드포인트 | 초기 임계값 |
|------|-----------------|---------------------|
| 일반 조회 | `/api/basis`, `/api/catalog`, `/api/cpi`, `/api/home/{gu}` | IP당 분당 30회 |
| 가격 비교 | `/api/items/{itemId}/districts` | IP당 분당 15회 |
| 가격 추이 (최중량 페이로드: 품목군 전체 × 3유형 × 12개월) | `/api/groups/{gu}/{groupSlug}` | IP당 분당 10회 |
| 전체 합산 | 읽기 API 전체 (+ `/api/openapi.json`) | IP당 시간당 300회 |

주의: IP만으로 제한하면 다중 IP 공격에 취약하고, 반대로 AI 제공업체·NAT 공유 IP에서는 정상 사용자가 묶일 수 있다. 초기에는 IP 식별로 시작하고(OQ-8 확정), 실제 사용량과 차단 로그를 관찰하면서 조정한다. API 키 체계는 처음부터 도입하지 않으며, 필요해지면 별도 확장을 검토한다.

**데이터 전체 스캔 방지 (서버 강제)** — 현재 설계가 이미 강제하는 것과, 향후 파라미터 도입 시 강제할 것을 구분한다:

| 항목 | 현재 실측 | 요구 |
|------|----------|------|
| 조회 기간 | `CHART_MONTHS=12` 고정 (최대 1년), 클라이언트 지정 불가 | 그대로 유지·명세에 기술 (FR-15) |
| 1회 반환 행 수 | 자치구 비교 26행 고정, `ByMarket` 3키·월 12점 고정 | 클라이언트 파라미터로 확대 불가 유지 |
| 페이지네이션 `limit` | 존재하지 않음 (고정 페이로드를 통째로 반환) | 향후 도입 시 서버 상한 강제, 클라이언트 값을 그대로 신뢰 금지 |
| 다중 품목 조회 | 엔드포인트당 품목군 1개/품목 1개. 단 `/api/catalog`는 전체 품목 메타데이터(가격 없음)를 반환 | 가격 데이터의 대량 수집은 품목군·품목별 반복 호출로만 가능 → FR-14 제한과 FR-17 탐지가 1차 방어 |
| 정렬·임의 SQL 조건 | 파라미터 자체가 없음 | 도입 금지 유지. 생기면 허용 목록만 사용 |

OWASP API Security Top 10의 "Unrestricted Resource Consumption"과 WSTG Rate Limiting 가이드를 근거로 삼는다.

**캐싱 (4차 계층)** — §5.1의 방어 수단이자 OQ-5의 보안 근거: 동일 조회 반복 시 DB 미접근(FR-16), 수집 갱신 시 기존 `/api/revalidate` 흐름으로 무효화. 캐시 무효화가 Route Handler/CDN까지 닿는지 여부는 Plan에서 검증한다.

**스캔 탐지 (5차 계층)** — FR-17 패턴 기록. 처음부터 봇 탐지 시스템을 만들지 않는다: 호출 제한과 조회 범위 제한만 제대로 적용해도 상당한 남용을 막으며, 탐지는 로그와 제한 강화부터 시작한다.

**AI 비서 접근 (§1.1 보완)** — AI 비서도 일반 클라이언트와 동일 제한을 적용한다. 추후 AI 서비스에 별도 API 키를 발급해 키별 제한을 거는 것은 향후 확장이며 본 스펙 범위 밖 (§7).

**도입 우선순위** (운영 설정 → 코드 순):
1. Vercel Firewall 설정 확인 (플랫폼 측, 저장소 외 설정 — §8에서 확인 항목으로 검증)
2. API별 Rate Limiting 구현 (FR-14)
3. 조회 범위 서버 강제 확인·유지 (FR-15 — 대부분 기존 설계로 충족, 테스트로 고정)
4. DB 조회 결과 캐싱 (FR-16/OQ-5)
5. 데이터 스캔 탐지 로그 추가 (FR-17)

---

## 6. Open Questions

하나씩 순서대로 확정한다. 확정되면 이 절에 `결정 완료: <내용>`으로 기록하고 §3.2 인벤토리에 전파한다.

### OQ-1. 엔드포인트 경로 명명 규칙
- **결정 완료: A. 함수 1:1 평면 매핑** — `/api/basis`, `/api/catalog`, `/api/cpi`, `/api/home/{gu}`, `/api/groups/{gu}/{groupSlug}`, `/api/items/{itemId}/districts` (2026-12-15 사용자 확정). §3.2 인벤토리에 전파됨.

### OQ-2. `Basis`를 응답에 포함하는 방식
페이지는 함수 반환값 + `getBasis()`를 함께 쓴다 (§2.3). **AI 비서 맥락 (§1.1)에서의 무게**: 부록 A 답변 원칙은 모든 가격 답변에 "조사 기간"을 표시하게 하므로, AI는 사실상 매 답변마다 `Basis`가 필요하다.
- **결정 완료: B. 래핑 응답 — 단, 조사 데이터 응답에 한정** (2026-12-15 사용자 확정): 가격 조사 데이터 응답(`GET /api/home/{gu}`, `GET /api/groups/{gu}/{groupSlug}`, `GET /api/items/{itemId}/districts`)은 `{basis: Basis, data: <기존 반환 스키마>}` 형태로 반환한다. 내부 스키마(`HomeData`/`GroupDetail`/`ItemByDistricts`)는 변경하지 않는다. 래핑하지 않는 응답: `GET /api/basis`(basis 자체), `GET /api/catalog`(가격 없는 메타데이터), `GET /api/cpi`(basis의 주간 창과 무관한 월별 지표라 함께 실으면 기간이 오인됨), `POST /api/revalidate`(기존 계약). §2.3, §3.2, §1.2, FR-10에 전파됨.

### OQ-3. CPI `null`의 HTTP 표현
- **결정 완료: A. 200 + 본문 `null`** (2026-12-15 사용자 확정): `getSeoulCpi()` 반환을 그대로 노출한다. 스키마는 `CpiChange | null`이며, `null`은 오류가 아닌 "데이터 없음·오래됨"을 뜻함을 명세 설명과 FR-12에 명시한다. §3.2·§3.3에 전파됨.

### OQ-4. 오류 응답 스키마
- **결정 완료: A. 기존 `{error: string}` 유지** (2026-12-15 사용자 확정): `POST /api/revalidate`의 실측 오류 모양을 전 읽기 엔드포인트의 공용 `Error` 스키마로 쓴다 — `{error: string}` 단일 필드. 오류 종류 구분은 HTTP 상태코드(404/429/500 등)와 429의 `Retry-After` 헤더로 한다. `code` 필드는 추가하지 않으며 RFC 9457로 바꾸지도 않는다. §3.3·FR-06에 전파됨.

### OQ-5. 읽기 엔드포인트 캐시 정책
보안·비용 관점에서도 캐시는 §5.1의 4차 방어 계층이다(FR-16, NFR-10) — 성능뿐 아니라 DB·실행 비용 상한을 만드는 수단이다.
- **결정 완료: A. 짧은 공유 캐시** (2026-12-15 사용자 확정): `Cache-Control: public, s-maxage=3600`으로 시작하고 `stale-while-revalidate`를 적용한다. 데이터 갱신(주간 수집 + `/api/revalidate`) 시 캐시를 무효화하고, 실제 갱신 주기에 맞춰 TTL을 조정한다. 주 1회 갱신 데이터이므로 매 요청 DB 조회는 하지 않는다 (FR-16, NFR-05, §5.1에 전파됨).

### OQ-6. `/api/docs`의 운영 환경 노출
- **결정 완료: A. 상시 공개** (2026-12-15 사용자 확정): 공개 데이터 API이므로 명세(`/api/openapi.json`)와 문서(`/api/docs`)를 운영 환경에서도 상시 공개한다. AI 비서가 명세를 직접 읽을 수 있고, 개발자가 운영 API를 바로 테스트할 수 있다. 단, 문서 페이지 접근 자체는 DB 조회를 발생시키지 않도록 구성하고(정적 UI 셸이 명세를 로드), Swagger UI의 Try it out 요청에는 일반 API와 동일한 Rate Limit(FR-14)을 적용한다. 명세에 docs/openapi 자체를 operation으로 포함할지는 Plan에서 확정한다 (FR-01).

### OQ-7. 자치구 목록 엔드포인트 포함 여부
`DISTRICTS`는 DB가 아니라 `@priceview/shared` 상수다 (§4.1).
- **결정 완료: A. 포함하지 않음** (2026-12-15 사용자 확정): `/api/districts` 엔드포인트를 만들지 않는다. 자치구 목록은 공유 패키지 상수가 단일 관리 지점이며, OpenAPI의 `gu` enum(§4.1)으로 제공하는 것으로 충분하다. 중복 관리 지점을 늘리지 않는다.

### OQ-8. Rate Limit 임계값과 식별 키 (§5.1)
- **결정 완료: A. 등급별 초기값 + IP 식별** (2026-12-15 사용자 확정): 처음부터 API 키 체계를 도입하지 않는다. §5.1 표의 등급별 초기값(일반 분당 30 / 비교 분당 15 / 추이 분당 10 / 전체 시간당 300)을 IP 기준으로 시작하고, 실제 사용량과 차단 로그를 관찰하면서 조정한다. 단, AI 제공업체가 여러 사용자의 요청을 동일 IP에서 보내는 경우 정상 사용자도 함께 제한될 수 있음을 인지하고, 차단 로그 관측을 §8 검증에 포함한다 (NFR-11).

### OQ-9. Rate Limit 강제 위치 (§5.1, 비용 포함)
- **결정 완료: A. 플랫폼 우선** (2026-12-15 사용자 확정): Vercel을 사용하므로 플랫폼 방어를 우선 활용한다. DDoS·비정상 트래픽은 Vercel Firewall이 처리하고, 애플리케이션에 별도 Redis를 도입하지 않는다. 운영하면서 실제 제한 효과와 비용을 관찰한다.
  - **중요한 구분 (사용자 지적)**: Vercel Firewall이 반환하는 429 응답은 애플리케이션의 `{error: string}` 형식과 반드시 일치하지 않으며, 플랫폼에서 차단한 요청은 애플리케이션 코드에 도달하지 않는다. 따라서 명세와 §3.3은 **플랫폼 차단 응답**과 **애플리케이션이 생성하는 오류 응답**을 구분해 기록한다 — `{error}` 스키마는 앱 생성 응답에만 보장되고, 플랫폼 차단 응답의 형식은 플랫폼에 따른다.

---

## 7. Out of Scope (나중에 구현 예정)

- DB 스키마 변경, 수집기(`jobs/collector`) 변경, 서울 공공데이터·KOSIS 업스트림 API의 직접 노출
- 기존 서버 함수·SQL·`compute.ts`·`rules.ts`의 수정 및 신규 쿼리 파라미터(기간 지정, 추가 필터 등) 도입 — 현재 함수들은 파라미터 없이 고정 규칙으로 동작하므로 (§2.2), 파라미터는 별도 스펙에서 다룬다
- 페이지네이션: `groups`/`categories`/`rows`(26개)는 현재 전체를 반환하며 그대로 문서화한다
- 읽기 API 로그인·API 키 인증 — 무인증 공개를 유지한다 (NFR-04). 단 사용량 제한(Rate Limit)은 본 스펙 범위 내다 (§5.1, FR-14). AI 서비스용 별도 API 키 발급은 향후 확장으로 범위 밖이다
- 복잡한 봇 탐지·자동 차단 시스템 — 초기에는 호출 제한·조회 범위 제한·탐지 로그만 둔다 (§5.1). 자동 IP 차단은 범위 밖
- `/v1` 버전 접두사와 GraphQL 등 대안 인터페이스
- `legacy/backend`(NestJS) API의 문서화 — 현행 웹 API가 아니므로 대상에서 제외한다
- Swagger UI **안의** 코드 구현 방식(CDN 스크립트 vs 번들 패키지 등) — Plan 단계에서 확정
- 앱 내장 AI 챗봇·프롬프트 자동 주입 기능 — AI 비서는 외부 소비자이며(§1.1), 앱이 프롬프트를 AI에 자동으로 전달하지는 않는다. 단, 설정 화면에서 프롬프트를 보여 주고 복사하게 하는 것(FR-18)은 본 스펙 범위 내다. 본 스펙의 범위 밖은 **AI 비서 구현 자체**이고, 범위 안은 AI가 조회할 수 있는 API·명세·문서와 설정 화면의 프롬프트 안내다
- §1.2에서 "부분 지원"으로 판정한 전 품목 등락 목록 제공 — 필요하면 별도 스펙에서 서버 함수 확장을 다룬다

## 8. Acceptance Criteria (검증 기준)

- [ ] `GET /api/openapi.json`이 유효한 OpenAPI 3.1 문서이며, §3.2 인벤토리의 전 엔드포인트·파라미터·응답·오류가 기술되어 있다
- [ ] `GET /api/docs`에서 Swagger UI가 로드되고, 전 엔드포인트 Try it out과 Bearer Authorize 입력이 가능하다
- [ ] 각 읽기 엔드포인트의 실제 응답이 명세 스키마를 만족한다 (FR-07 테스트 통과), `ByMarket` 3키·`MonthPoint` 12개 길이 등 §2.4 규칙이 JSON에서 확인된다. 조사 데이터 응답 3종은 OQ-2 결정대로 `{basis, data}` 래핑 형태이고, 나머지 응답은 래핑되지 않았다
- [ ] 404 케이스(없는 `gu`, 없는 `groupSlug`, 양의 정수가 아닌/없는 `itemId`)가 명세대로 동작하고, 검증 순서(구 → 품목군/품목)가 지켜진다
- [ ] `POST /api/revalidate`의 200/401/500과 기존 응답 본문이 변경 없이 명세에 기술되어 있고 실제 동작과 일치한다
- [ ] 명세·Docs·응답에 비밀값이 없다 (NFR-03)
- [ ] 기존 테스트·타입검사·FSD 린트 통과, 기존 페이지 동작 무변경 (NFR-07, FR-08)
- [ ] §6의 Open Questions가 전부 `결정 완료`로 기록되어 있다
- [ ] **AI 시나리오 검증**: 부록 A 프롬프트만으로 무장한 AI(또는 사람 대행)가 명세만 읽고 §1.2의 활용 기능별 질문에 실제 조회로 답할 수 있다 — 최소 시나리오: ① 특정 구·품목 가격 조회(품목명 → 카탈로그 → 품목군 조회), ② 자치구 간 품목 가격 비교 표, ③ 전통시장/대형마트 비교, ④ 최근 12개월 추이, ⑤ 최근 4주 vs 직전 4주(금액+변화율+조사 기간 병기), ⑥ 오른/내린 품목 수와 싼/비싼 품목(평소 대비임을 구분). 조회 실패·빈 데이터 케이스에서는 지어낸 값 없이 그 사실을 답한다
- [ ] 읽기 엔드포인트와 `/api/openapi.json`이 무인증으로 조회되고 CORS 허용 헤더를 포함한다 (FR-13)
- [ ] 임계값 초과 시 `429` + `Retry-After`가 반환되고, 제한이 서버리스 인스턴스를 가로질러 지켜지며, §8 AI 시나리오의 정상 조회량은 제한에 걸리지 않는다 (FR-14, NFR-09, NFR-11). 앱이 생성하는 429는 `{error}` 형식을 따르고, 플랫폼 차단 응답은 앱 오류와 구분해 명세에 기술되어 있다 (OQ-9)
- [ ] 동일 조건 반복 조회가 `s-maxage=3600` + `stale-while-revalidate` 공유 캐시로 처리되어 DB에 닿지 않고, 수집 갱신 시 무효화된다 (FR-16, OQ-5)
- [ ] Vercel Firewall/WAF 기본 방어와 API 경로 규칙이 운영 설정에 반영되어 있다 (플랫폼 측 확인 항목, §5.1 우선순위 1)
- [ ] FR-17 스캔 패턴(품목·자치구 순회, 높은 404율)이 로그로 기록되고, 로그에 비밀값·개인정보가 없다
- [ ] **설정 화면 검증 (FR-18)**: `/settings`의 "AI 비서 연결하기"를 누르면 팝업이 열리고 부록 A 프롬프트 전문(명세 URL 포함)이 표시되며, 복사 버튼으로 전문을 복사할 수 있고 복사 완료 피드백이 나타나고, 확인·배경 탭으로 닫힌다. 기존 설정 E2E(외부 링크·`CreditsItem` 팝업·개인정보 이동)가 깨지지 않는다

## 9. 참고 문서·코드

- 서버 함수: `apps/web/src/entities/price/api/{basis,catalog,pages,stats,cpi}.ts`, 공개 API `index.server.ts`
- 타입·계산: `apps/web/src/entities/price/model/{types.ts, compute.ts, compute.test.ts}`, 규칙 `config/rules.ts`
- DB: `packages/db/src/schema.ts`, `apps/web/src/shared/api/db.ts`
- 상수: `packages/shared/src/districts.ts`, `packages/shared/src/dates.ts`
- 기존 HTTP API: `apps/web/app/api/revalidate/route.ts`
- 페이지 검증·404: `apps/web/src/pages/{home,group,item-districts}/ui/*Page.tsx`, `apps/web/e2e/errors.spec.ts`
- 설정 화면 (FR-18 근거): `apps/web/src/pages/settings/ui/{SettingsPage.tsx, CreditsItem.tsx, settingList.ts}`, `apps/web/e2e/settings.spec.ts` (팝업 패턴은 `CreditsItem`의 native `<dialog>` 선례)
- 아키텍처: `docs/architecture/fsd-layers.md`, `docs/web-plan.md`(2-3절 revalidate)
- 보안 근거 (2026-12-15 검토 메모): [Vercel Firewall](https://vercel.com/docs/vercel-firewall), [Vercel DDoS Mitigation](https://vercel.com/docs/vercel-firewall/ddos-mitigation), [Vercel Rate Limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting), [OWASP API Security Top 10 — Unrestricted Resource Consumption](https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/), [OWASP WSTG — Rate Limiting and Resource Consumption](https://wstg.owasp.org/latest/16-API_Testing/06-Rate_Limiting_and_Resource_Consumption/)

## 10. 구현 메모 (2026-12-20)

Plan 단계로 넘긴 항목과, 구현하면서 스펙과 다르게 정한 것을 기록한다.

- **명세 위치**: `apps/web/src/entities/price/config/openapi.ts` (순수 객체, `@/entities/price`에서 export). 라우트 처리(검증·404·`{basis, data}` 래핑·로그)는 `entities/price/api/http.ts`, `app/api/**/route.ts`는 핸들러 선택과 캐시 설정만 한다.
- **FR-01**: `/api/docs`·`/api/openapi.json` 자체는 명세 operation에 넣지 않았다.
- **Swagger UI (§7 Plan 항목)**: jsDelivr의 `swagger-ui-dist@5.36.0`을 SRI 해시로 고정해 불러오는 정적 HTML. `next.config.ts`가 `/api/docs`에만 CSP `script-src`에 `https://cdn.jsdelivr.net`을 더한다.
- **캐시 (OQ-5·FR-16, 변경)**: `Cache-Control: s-maxage=3600` 헤더 대신 페이지와 같은 ISR(`revalidate = false`)을 쓴다. 첫 요청 뒤로는 DB에 닿지 않고, 주간 수집 후 기존 `POST /api/revalidate`(`revalidatePath("/", "layout")`)가 API 캐시까지 비운다. TTL을 따로 둘 필요가 없어 주간 갱신과 정확히 맞는다. `/api/home/{gu}` 26개와 `basis`·`catalog`·`cpi`는 빌드 때 만들어진다.
- **500 응답 (FR-06, 변경)**: ISR은 핸들러가 돌려준 응답을 상태와 관계없이 캐시하므로, 오류를 `{error}` JSON으로 돌려주면 일시적인 DB 오류가 다음 수집까지 굳는다. 그래서 오류는 로그만 남기고 다시 던진다(캐시되지 않고, 이전 정상 응답이 있으면 그것이 계속 나간다). 500 본문 형식은 보장하지 않으며 명세에도 그렇게 적었다. 404는 `{error: "district|group|item not found"}`.
- **CORS (FR-13)**: 읽기 경로와 `/api/openapi.json`에 `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET, HEAD, OPTIONS` (`next.config.ts`). `/api/revalidate`에는 붙이지 않는다.
- **로그 (FR-17)**: 캐시되지 않은 요청마다 `{"api", "status", ...경로 파라미터}` JSON 한 줄. IP·헤더는 남기지 않는다. 캐시 히트는 앱 코드를 거치지 않으므로 전체 요청 패턴은 Vercel 요청 로그로 본다.
- **호출 제한 (FR-14, 미완)**: OQ-9대로 앱 코드에는 넣지 않았다. Vercel Firewall에 §5.1 등급별 규칙을 대시보드에서 설정해야 하며, Hobby 요금제에서 쓸 수 있는 규칙 수를 확인해야 한다.
- **테스트 (FR-07)**: `config/openapi.test.ts` — OpenAPI 3.1 문서 검증(`@seriousme/openapi-schema-validator`), 예시값·`compute` 결과의 스키마 일치(`ajv`), `gu` enum, 비밀값 없음. `e2e/api.spec.ts` — 실제 DB로 띄운 사이트의 응답 전부를 `/api/openapi.json` 스키마로 검증하고 404·CORS·문서 페이지를 확인한다.

---

## 부록 A. AI 비서 연결 프롬프트 (소비자 측 계약)

아래는 사용자가 AI 비서와의 대화에 붙여 넣는 프롬프트 원문이다. 본 스펙은 이 프롬프트가 안내하는 능력(§1.2)이 실제 API·명세로 충족되는지를 보장하며, 설정 화면의 "AI 비서 연결하기" 항목(FR-18)이 이 원문을 그대로 표시·복사하게 한다.

**2026-12-20 개편 (사용자 결정)**: AI에게 역할을 주고("너는 … AI 비서야") 답변 원칙을 지시하던 문구를 없애고, 앱 데이터 조회 방법(명세 URL, 주요 API, 조회할 수 있는 정보, 데이터 기준)만 설명하는 문서형으로 바꿨다. 끝 문장은 메모리 기능이 있는 AI 비서가 조회 방법을 저장해 다음 대화에서도 쓰게 하려는 것이다. "조회할 수 있는 정보" 6종은 §1.2 표의 활용 기능과 같다. 예전 "답변 원칙"에 기대던 FR-10·NFR-08의 메타데이터 요구(단위·조사 기간·판매처 유형)는 명세 설명과 이 프롬프트의 "데이터 기준"이 맡는다.

> '알고싶은 서울물가' 앱의 서울시 생필품 가격 데이터를 조회하는 방법입니다.
>
> ### API 명세
> - OpenAPI 명세: `https://price-view.vercel.app/api/openapi.json`
> - 모든 API는 로그인 없이 GET으로 조회할 수 있고, 파라미터와 응답 형식은 이 명세를 따릅니다.
>
> ### 주요 API
> - `GET /api/catalog`: 품목군과 품목 목록. 품목 이름으로 품목군 `slug`와 품목 `itemId`를 찾습니다.
> - `GET /api/home/{gu}`: 동네 요약. 오른·내린 품목 수, 평소보다 싼·비싼 품목 상위 3개.
> - `GET /api/groups/{gu}/{groupSlug}`: 품목군의 품목별 가격, 전통시장·대형마트 구분, 최근 12개월 추이.
> - `GET /api/items/{itemId}/districts`: 한 품목의 서울 전체와 25개 자치구 가격.
> - `GET /api/basis`: 지금 가격의 조사 기간.
> - `GET /api/cpi`: 서울 소비자물가지수의 전년 같은 달 대비 변화율.
>
> `{gu}`는 `seoul`(서울 전체) 또는 자치구 영문 이름(예: `mapo`, `gangnam`)입니다.
>
> ### 조회할 수 있는 정보
> - 서울 전체 및 자치구별 생필품 가격 조회
> - 자치구 간 품목별 가격 비교
> - 전통시장과 대형마트 가격 비교
> - 품목별 최근 가격 추이 분석
> - 최근 4주 평균과 직전 4주 평균 비교
> - 가격 상승·하락 품목 분석
>
> ### 데이터 기준
> - 가격은 원 단위이며 최근 4주 평균입니다. 변동은 직전 4주 평균과 비교한 값입니다.
> - 가격 조사 응답에는 조사 기간(`basis`)이 함께 옵니다.
> - 판매처 유형은 `all`(전체), `traditional`(전통시장), `mart`(대형마트)이며, 조사가 없는 유형의 가격은 `null`입니다.
> - 평소보다 싼·비싼 품목은 최근 4주 가격을 평소 가격(최근 12개월 월평균)과 비교한 것입니다.
> - 데이터는 매주 수요일에 최신 가격으로 업데이트됩니다.
>
> 이 조회 방법을 기억해 두고, 앞으로 서울 생필품 가격을 물어보면 이 API로 조회해서 답해 주세요.
