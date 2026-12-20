# 코드 구조와 리팩토링 보고서

작성일: 2026-12-03 · 기준: `develop` (PR #26~#31 병합 후, 커밋 `0168d9c`)
이 문서는 코드를 바꾸지 않고 현재 상태를 설명하고, 손볼 곳을 우선순위와 함께 제안합니다.

> **2026-12-13 갱신**: 웹(`apps/web`)은 이후 FSD 구조로 바뀌었습니다. 폴더 구조와 코드 규칙의 기준은 이제
> [docs/architecture/fsd-layers.md](architecture/fsd-layers.md) 하나입니다. 아래 본문의 파일 경로는 작성 당시 기준이며,
> 지금 위치는 그 문서 6장 "옛 경로 → 현재 위치" 표에서 찾습니다. 3-1의 폴더 구조와 P2·P3·P4·P6의 "적용" 줄만 현재 경로로 고쳤습니다.

---

## 0. 요약 (비개발자용)

**한 줄로:** 구조는 단순하고 방향이 맞습니다. 급하게 고칠 위험한 곳은 없고, 앞으로 기능이 늘 때 헷갈리지 않도록 "규칙과 숫자를 한곳에 모으기"와 "자동 검사 추가"를 먼저 하면 좋습니다.

**데이터는 이렇게 흘러갑니다.**

1. 매주 수요일 새벽 4시, GitHub가 수집 프로그램을 돌려 서울시 API에서 최근 4주치 가격을 가져옵니다.
2. 이상한 행(가격 없음, 날짜 오류 등)은 따로 보관하고, 같은 시장·품목이 이름만 바뀐 경우는 하나로 묶어 DB(Neon)에 저장합니다.
3. 저장 직후 "월 평균표"와 "주 평균표"를 미리 계산해 둡니다. 화면은 이 표만 읽어서 빠릅니다.
4. 원본 가격은 15개월, 주 평균표는 18개월, 월 평균표는 36개월치만 남기고 지웁니다.
5. 마지막으로 웹사이트에 "새 데이터가 왔다"고 알리면, 각 화면이 다음 방문 때 한 번 새로 만들어져 다음 주까지 그대로 쓰입니다.

**화면(컴포넌트)은 이렇게 나뉩니다.**

- 데이터를 읽고 화면 뼈대를 만드는 부분은 서버에서 한 번만 실행됩니다(방문자마다 DB에 접속하지 않음).
- 탭 전환, 즐겨찾기, 위치 찾기, 그래프처럼 손으로 만지는 부분만 브라우저에서 실행됩니다.
- 스타일은 Tailwind CSS 클래스로 각 화면 조각 코드 안에 바로 적고, 색·글자 크기·모서리·그림자 같은 공통 값은 한 파일(`app/globals.css`의 `@theme`)에 모아 둡니다. (2026-12-03 전환, 이전에는 조각마다 Sass 스타일 파일)

**손볼 곳 (중요한 순서)**

| 순위 | 무엇을 | 왜 | 크기 |
| --- | --- | --- | --- |
| 1 | ~~PR마다 타입 검사·단위 테스트 자동 실행~~ (적용함, `check.yml`) | 지금은 화면 E2E만 돌고, 만들어 둔 수집기 테스트와 타입 검사는 CI에서 안 돕니다 | 작음 |
| 2 | ~~"4주", "1% 이상이면 오름" 같은 판단 기준을 한 파일로~~ (적용함, `lib/rules.ts`) | 같은 기준이 여러 파일에 흩어져 있어, 하나만 바꾸면 화면끼리 말이 달라질 수 있습니다 | 작음 |
| 3 | ~~웹의 데이터 조회 파일(`queries.ts`, 437줄) 나누기~~ (적용함, `lib/data/`, `lib/compute.ts`) | 한 파일에 DB 연결·계산·화면용 가공이 섞여 있어 테스트와 수정이 어렵습니다 | 중간 |
| 4 | ~~수집기와 웹이 각자 가진 자치구 목록·날짜 계산을 공용으로~~ (적용함, `packages/shared`, 분류 CHECK 제약은 P5에서) | 같은 내용을 두 번 적어 두어, 한쪽만 고치면 어긋납니다 | 중간 |
| 5 | ~~품목군(아이콘 묶음) 데이터를 "수동 SQL"에서 "정식 초기 데이터"로~~ (적용함, 운영 DB 마이그레이션은 확인 후) | DB를 새로 만들 때 빠뜨리기 쉽습니다 | 중간 |
| 6 | ~~컴포넌트 정리(위치 찾기 중복, 그래프 색 하드코딩 등)~~ (적용함, 스타일 항목은 P9에서) | 디자인을 바꿀 때 한곳만 고치면 되도록 | 작음 |
| 7 | ~~옛 서버 배포 파일(`Jenkinsfile`, `.dockerignore`) 정리~~ (적용함, `legacy/`로 이동) | 더 이상 쓰지 않는데 저장소 맨 위에 남아 있습니다 | 아주 작음 |
| 8 | ~~평균표(주·월 집계)에도 보존 기간 정하기~~ (적용함) | 주 18개월, 월 36개월로 정해 이 브랜치에 반영 | 작음 |
| 9 | ~~스타일을 Tailwind CSS로 전환~~ (적용함, 2026-12-03) | 스타일 파일 21개를 화면 코드 안의 클래스로 옮겨, 색·간격을 한 체계로 관리하고 그래프 색도 같은 값을 쓰게 합니다 | 중간~큼 |
| 10 | ~~수집 실패 알림~~ (적용함) | 주간 수집이 실패하거나 0건이면 GitHub 이슈가 열려 앱 알림·이메일로 옵니다 | 작음 |

1~2는 한 번에 반나절 정도, 3~5는 각각 하루 안팎으로 예상합니다. 화면 모습과 데이터 결과는 바뀌지 않아야 하며, 기존 E2E 테스트가 그 안전망입니다.

---

## 1. 전체 구조

```
apps/web         Next.js(App Router) 웹. Vercel에 배포, 앱도 이 주소를 띄움
apps/android     Capacitor 껍데기 + 오프라인 화면 + Maestro E2E
jobs/collector   수집기 CLI (GitHub Actions에서 실행)
packages/db      Drizzle 스키마, 마이그레이션, DB 접속 함수
(legacy/: 2021년 NestJS·Next 11·React Native 코드. 2026-12-20 삭제, 커밋 1f98034까지의 기록에서 볼 수 있음)
```

패키지 의존 방향은 `apps/web → packages/db ← jobs/collector` 한 방향이라 깔끔합니다. 웹과 수집기는 서로를 모릅니다.

```mermaid
flowchart LR
  API[서울시 OA-1170] -->|매주 수 04:00| C[jobs/collector]
  CSV[연도별 CSV] -->|import-csv| C
  C -->|upsert| P[(prices 원본 15개월)]
  C --> R[(rejected_rows)]
  P -->|recomputeAggregates| A[(agg_weekly / agg_monthly)]
  C -->|POST /api/revalidate| W[apps/web]
  A -->|정적 생성 시에만 조회| W
  W --> B[브라우저 / 안드로이드 앱]
```

---

## 2. 데이터 관리: 지금 어떻게 되어 있나

### 2-1. DB 스키마 (`packages/db/src/schema.ts`)

다섯 층으로 나뉘어 있고 주석이 잘 되어 있습니다.

| 층 | 테이블 | 역할 |
| --- | --- | --- |
| 기준 정보 | `districts`, `market_types`, `markets`, `item_groups`, `items` | 이름은 여기 한 번만. 가격 표는 작은 정수 id만 가짐(무료 용량 절약) |
| 별칭 | `market_aliases`, `item_aliases` | 원본의 (번호, 이름) 조합 → 정식 시장·품목. 이름 오타·번호 변경을 여기서 흡수. `match`로 자동/수동 구분 |
| 원본 가격 | `prices` | (시장, 품목, 조사일)당 1행. 이상치는 지우지 않고 `flag`로 표시 |
| 기록 | `import_runs`, `rejected_rows` | 수집 1회당 기록, 정제 실패 행은 원본 그대로 보관 |
| 집계 | `agg_weekly_prices`, `agg_monthly_prices` | (품목, 기간, 구, 시장 유형)별 평균·최저·최고·표본 수. `NULL` = 전체 |

좋은 점

- 원본과 집계를 분리해 화면은 미리 계산된 표만 읽습니다.
- `NULLS NOT DISTINCT` 유니크로 "전체" 행이 중복되지 않습니다.
- `needs_review`, `match = 'by_number'`처럼 자동 판단을 나중에 사람이 검토할 수 있는 장치가 있습니다.

### 2-2. 수집기 (`jobs/collector`)

단계별로 폴더가 나뉘어 있습니다.

| 단계 | 파일 | 하는 일 |
| --- | --- | --- |
| 가져오기 | `sources/api.ts`, `sources/csv.ts`, `sources/fields.ts` | API는 월×구 단위로 1,000건씩 페이지 조회, 재시도 4회. 필수 필드가 빠지면 즉시 실패(스키마 변경 감지) |
| 정제 | `clean/normalize.ts`, `clean/clean.ts`, `pipeline.ts`의 `cleanBatch` | 순수 함수. DB를 건드리지 않아 `--dry-run`과 단위 테스트가 가능 |
| 매핑 | `load/resolve.ts`의 `Resolver` | 기준 정보를 메모리에 올려 두고 별칭 → 이름 → 번호 순으로 매칭, 없으면 새로 만듦 |
| 저장 | `load/store.ts` | 1,000행씩 upsert. 재수집 시 가격 덮어쓰고 `outlier` 표시는 지우되 `manual`은 유지 |
| 집계·정리 | `aggregate.ts` | 월별 중앙값의 5배 밖이면 이상치 표시 → 월·주 집계를 한 트랜잭션에서 다시 계산 → 보존 기간 지난 원본(15개월)·주 집계(18개월)·월 집계(36개월) 삭제 |
| 진입점 | `cli.ts` | `weekly`, `backfill-api`, `import-csv`, `aggregate`, `prune`, `report` |

좋은 점: 정제가 순수 함수로 분리되어 있고, 집계는 "지운 뒤 다시 넣기"를 트랜잭션으로 묶어 중간 상태가 화면에 보이지 않습니다. 원본이 지워진 달의 집계는 건드리지 않는 처리도 들어 있습니다.

### 2-3. 웹의 조회·캐시·갱신 (`apps/web`)

- **조회는 한 폴더**: `entities/price/api/`가 DB를 읽는 유일한 곳입니다(P3 적용 후. 이전에는 `lib/queries.ts` 한 파일, 이후 `lib/data/`). `server-only`로 막혀 있어 브라우저 번들에 들어가지 않습니다. 계산은 `entities/price/model/compute.ts`, 기준 숫자는 `entities/price/config/rules.ts`, 화면과 공유하는 타입은 `entities/price/model/types.ts`.
- **기준 주 결정**: `getBasis()`가 가장 최근 "완성된 주"를 고릅니다(직전 4주 중앙값의 80% 이상 행이 있는 주). 그 주까지 4주 평균을 그 전 4주와 비교합니다.
- **통계 계산**: `recentStats()` SQL 하나가 현재 4주, 이전 4주, 작년 같은 4주, 최근 12개월 평균(평소 가격)을 표본 수 가중 평균으로 한 번에 구합니다.
- **같은 요청 안 중복 제거**: `getBasis`, `getLookups`, `getCatalog`는 React `cache()`로 감싸 한 페이지를 만들 때 한 번만 실행됩니다.
- **캐시 정책**: 모든 페이지가 `revalidate = false`(시간으로 만료 안 됨) + `dynamicParams = true`.
  - 홈 26개(25개 구 + 서울 전체)와 서울 전체 품목군 화면은 빌드 때 미리 만듦
  - 구별 품목군 화면, 품목별 구 비교 화면은 첫 방문 때 만들고 저장
  - 수집 워크플로가 `POST /api/revalidate` → `revalidatePath("/", "layout")`로 사이트 전체를 한 번에 무효화
- **DB 접속 방식**: 웹은 HTTP가 아닌 WebSocket 풀(`createWebDb`)을 씁니다. Next가 `fetch` 응답을 따로 캐시해서 갱신 후에도 옛 값이 나올 수 있기 때문이라고 주석에 이유가 적혀 있습니다.

정리하면, 방문자 요청마다 DB를 치지 않고 "주 1회 데이터 → 주 1회 페이지 재생성" 구조라 무료 한도 안에서 안정적입니다.

---

## 3. 컴포넌트 관리: 지금 어떻게 되어 있나

### 3-1. 폴더와 역할

```
app/                      라우트 파일만 (라우트 설정 + src/pages 다시 내보내기), globals.css(@theme 토큰)
src/app/                  NativeBridge (앱 전용 동작)
src/pages/                화면별 슬라이스: start, home, group, item-districts, settings, privacy
src/features/             district-select, favorite, market-type-select
src/entities/price/       config/rules, model/(compute, types), lib/format, ui/Change, api/(DB 조회, server-only)
src/shared/               api/(DB 연결), lib/(cx, format, native, storage), ui/(Header, BackButton, IconButton, Card ...)
```

자세한 규칙: [docs/architecture/fsd-layers.md](architecture/fsd-layers.md)

### 3-2. 서버/클라이언트 경계

| 서버 컴포넌트 (HTML로만 전달) | 클라이언트 컴포넌트 (`"use client"`) |
| --- | --- |
| 페이지 4개, `Header`, `MoversList` (+ 양쪽에서 쓰는 공용 `IconButton`, `Change`, `UsualLine`, `GroupIcon`) | `GroupView`, `PriceCard`, `PriceChart`, `DistrictPriceList`, `MarketTypeTabs`, `CategoryBrowser`, `DistrictPicker`, `ItemSearch`, `FavoriteButton`, `BackButton`, `StartScreen`, `RememberDistrict`, `NativeBridge`, `CreditsItem` |

원칙은 "페이지가 서버에서 데이터를 다 준비해 props로 넘기고, 상호작용이 필요한 조각만 클라이언트"입니다. 잘 지켜지고 있습니다.

- 시장 유형 탭은 화면에서 바뀌므로, 품목군 화면은 세 가지(전체·전통시장·대형마트) 데이터를 모두 내려보내고 브라우저에서 고릅니다. 서버 요청이 다시 일어나지 않습니다.
- `PriceChart`(Recharts)는 `dynamic(..., { ssr: false })`로 카드를 펼칠 때만 불러와 첫 화면이 가볍습니다.
- `DistrictPicker`를 서버 페이지에서 만들어 클라이언트 `GroupView`에 `picker` prop으로 끼워 넣는 방식도 올바른 패턴입니다.
- 저장값(우리 동네, 즐겨찾기, 시장 유형)은 `lib/storage.ts`의 `useSyncExternalStore` 훅 하나로 관리해, 정적 HTML과 하이드레이션이 어긋나지 않습니다.
- 앱 전용 동작(뒤로 가기 두 번 종료, 마지막 경로 기억)은 `NativeBridge` 하나에 모여 있고, 일반 브라우저에서는 아무것도 하지 않습니다.

### 3-3. 스타일

- **Tailwind CSS v4** (2026-12-03 전환, 4장 P9). 스타일 파일 없이 `className`에 유틸리티 클래스를 씁니다.
- 공통 값은 `app/globals.css`의 `@theme` 하나뿐입니다. 기본 색상표와 글자 크기표는 지우고 이 프로젝트 값만 남겼습니다. 예: `text-ink`, `bg-surface`, `text-up`/`text-down`, `text-13`(13px), `rounded-card`, `shadow-raised`.
- 조건부 클래스는 `lib/cx.ts`의 `cx()`로 합칩니다. 설정 화면 목록처럼 여러 곳에서 쓰는 클래스 묶음은 `components/settingList.ts`에 둡니다.
- 그래프(`PriceChart`)는 `var(--color-chart-line)`처럼 같은 토큰을 SVG 속성으로 읽습니다(`@theme static`).

---

## 4. 리팩토링 제안 (우선순위 순)

각 항목은 "현재 → 제안 → 효과 → 위험"으로 적었습니다. 모두 화면 결과는 그대로 두는 것이 전제입니다.

### P1. CI에 타입 검사와 단위 테스트 추가 (적용함, 2026-12-03)

- **현재**: 워크플로는 `collect-weekly`, `check-seoul-api`, `e2e`(웹 Playwright), `android-e2e`뿐입니다. 루트에 `pnpm typecheck`, `pnpm test`가 있고 수집기에 `test/clean.test.ts`(149줄)가 있지만 CI에서 돌지 않습니다. E2E는 DB 시크릿이 필요해서 포크 PR에선 건너뜁니다.
- **제안**: `.github/workflows/check.yml` 하나를 추가해 PR마다 `pnpm -r typecheck`와 `pnpm -r test`를 실행. DB가 필요 없어 1~2분이면 끝납니다.
- **효과**: 아래 P2~P4 리팩토링을 안전하게 할 수 있는 바탕이 됩니다.
- **위험**: 없음. GitHub Actions 무료 한도 안입니다.

### P2. 판단 기준 숫자를 한곳에 모으기 (적용함, 2026-12-03)

> 적용: `entities/price/config/rules.ts`(`WINDOW_WEEKS`, `FLAT_PCT`, `YEAR_DAYS`, `COMPLETE_WEEK_RATIO`, `USUAL_MONTHS`, `MOVER_COUNT`, `CHART_MONTHS` 등)와 `isFlat()`. 값은 그대로이고, 로컬 Postgres에 가짜 데이터를 넣어 조회 결과(기준 주, 홈, 품목군 26개 조합, 구별 비교)가 바뀌기 전과 바이트 단위로 같음을 확인했습니다.

- **현재**: "가격이 몇 %면 오름/내림인가" 같은 규칙이 흩어져 있습니다.
  - 1% 기준: `shared/lib/format.ts`의 `trend()`, `formatUsual()`, `entities/price/api/pages.ts`의 `getHome()`(오른/내린 품목 수, 싼/비싼 품목), `UsualLine.tsx`에서 각각 `1`을 따로 씀
  - 4주·8주·52주 창: `recentStats()` SQL 안에 `28`, `56`, `364`, `392`가 직접 들어감
  - 그 밖에 `USUAL_MIN_MONTHS = 10`, `MOVER_MIN_SAMPLES = 4`, 완성 주 판단 `0.8`, `CHART_MONTHS = 12`, 수집기 쪽 `OUTLIER_RATIO`, `RETENTION_MONTHS`, `WEEKLY_FROM`
- **제안**: `shared/lib/rules.ts`(웹 화면 규칙)와 수집기 `aggregate.ts` 상단(이미 상수화됨)으로 정리. 웹 쪽은 `FLAT_PCT = 1`, `WINDOW_DAYS = 28` 등으로 이름을 붙이고, 각 숫자 옆에 근거 문서(web-plan, feature-proposals) 항목을 주석으로.
- **효과**: "1%를 2%로 바꾸자" 같은 결정이 한 줄 수정이 되고, 홈 요약 숫자와 카드 색이 서로 다른 기준을 쓰는 사고를 막습니다.
- **위험**: 낮음. 값은 그대로 두고 이름만 붙입니다.

### P3. `lib/queries.ts` 나누기 (적용함, 2026-12-03)

> 적용: `entities/price/api/`(`basis.ts`, `catalog.ts`, `stats.ts`, `pages.ts`, `cpi.ts`, 공개 진입점은 `entities/price/index.server.ts`), DB 연결·SQL 도우미는 `shared/api/db.ts`, 순수 계산은 `entities/price/model/compute.ts`(`pickBasis`, `toStat`, `byMarket`, `summarizeHome`, `monthSeries`), 타입은 `entities/price/model/types.ts`. 클라이언트 컴포넌트는 `@/entities/price`(서버 코드 없음)만 import합니다.

- **현재**: 437줄 한 파일에 (1) 모듈을 불러오는 순간 DB 풀 생성, (2) 기준 주 계산, (3) 카탈로그, (4) 통계 SQL, (5) 화면별 가공(`getHome`, `getGroupDetail`, `getItemByDistricts`), (6) 날짜 유틸과 타입이 모두 들어 있습니다. 가공 로직(`toStat`, 기준 주 고르기, 12개월 시리즈 채우기)은 순수 계산인데 DB가 있는 파일 안에 있어 단위 테스트를 못 합니다. 클라이언트 컴포넌트도 타입을 이 파일에서 가져옵니다(`import type`이라 동작에는 문제없음).
- **제안**
  ```
  entities/price/api/db.ts         createWebDb()와 rows() 헬퍼 (server-only)
  entities/price/api/basis.ts      getBasis
  entities/price/api/catalog.ts    getLookups, getCatalog, getGroup
  entities/price/api/stats.ts      recentStats SQL
  entities/price/api/pages.ts      getHome, getGroupDetail, getItemByDistricts
  entities/price/model/compute.ts  toStat, pickBasisWeek, monthsBack, buildSeries 등 순수 함수 (DB 없음, 테스트 대상)
  entities/price/types.ts          Stat, ByMarket, ItemDetail 등 화면과 공유하는 타입
  ```
  그리고 `entities/price/model/compute.ts`에 `node --test` 단위 테스트를 붙입니다(P1의 CI가 실행).
- **덤으로 손볼 것**
  - `getGroupDetail`의 시리즈 채우기가 `months.map` 안에서 `from.find`를 반복합니다. 지금 규모(품목군당 수 개 × 12개월)에선 문제없지만 `Map`으로 바꾸면 읽기도 쉬워집니다.
  - DB에서 온 `numeric`/`count`가 문자열이라 곳곳에서 `Number(...)`를 합니다. `rows()` 직후 한 번만 변환하도록 모으면 실수를 줄입니다.
  - 시장 유형을 이름 문자열(`"전통시장"`, `"대형마트"`)로 찾습니다. `market_types.code`로 찾거나, 최소한 `MARKET_TYPES`의 `name`을 재사용하도록.
- **효과**: 계산 규칙을 테스트로 고정할 수 있고, 화면 하나를 고칠 때 볼 범위가 줄어듭니다.
- **위험**: 중간. SQL은 건드리지 않고 옮기기만 하며, 기존 E2E가 화면 결과를 확인합니다.

### P4. 수집기와 웹의 중복 정리 → 작은 공용 패키지 (적용함, 2026-12-03)

> 적용: `packages/shared`(`@priceview/shared`, `districts.ts`: 자치구·시장 유형·분류와 `marketKeyByName`, `dates.ts`: `kstToday`, `kstMonthStart`, `addDays`, `addMonths`, `monthRange`, `monthsBack`, 단위 테스트 5개). 웹 `lib/districts.ts`는 이를 다시 내보내기만 하고, 수집기의 `SEOUL_DISTRICTS`·날짜 함수·`retentionStart`도 이를 씁니다. `item_groups.category` CHECK 제약은 P5와 함께 적용(마이그레이션 0003).

- **현재 중복**
  - 자치구 목록: 웹 `lib/districts.ts`의 `DISTRICTS`(slug+이름, 26개)와 수집기 `sources/api.ts`의 `SEOUL_DISTRICTS`(이름 25개)
  - 날짜: `addDays`가 `cli.ts`와 `queries.ts`에 각각, KST 오늘/이번 달 계산이 `cli.ts`의 `kstToday`와 `queries.ts`의 `currentMonthKst`에, 월 목록이 `monthRange`(수집기)와 `monthsBack`(웹)에
  - 분류(category): 웹 `CATEGORIES` 상수와 DB `item_groups.category`(그냥 text, 제약 없음)
- **제안**: `shared/lib/`(이름 예시)에 `districts.ts`, `dates.ts`, `categories.ts`를 두고 둘 다 가져다 쓰기. DB 쪽은 `item_groups.category`에 CHECK 제약(또는 enum)을 추가해 오타 분류가 들어오지 않게.
- **효과**: 구 이름 표기가 바뀌거나 분류를 추가할 때 한 번만 고치면 됩니다.
- **위험**: 낮음~중간. 패키지가 하나 늘어나 `transpilePackages`와 워크플로의 `--filter`에 추가해야 합니다. 부담스러우면 `packages/db` 안에 `src/shared/`로 두는 것도 방법입니다.

### P5. 품목군 데이터와 미사용 컬럼 정리 (적용함, 2026-12-03, 운영 DB 적용은 확인 후)

> 적용: 품목군 목록·이름 패턴을 `packages/db/src/seed/itemGroups.ts`로 옮기고 `pnpm db:seed`로 다시 실행 가능하게(그룹은 slug 기준 갱신, 품목은 패턴으로 재지정). 주간 수집은 `group_id`가 빈 새 품목만 패턴으로 자동 지정하고(손으로 바꾼 품목은 건드리지 않음), `pnpm collect report`에 "items without a group" 목록 추가. 마이그레이션 `0003_item_groups_cleanup`: `items.category` 삭제 + `item_groups.category` CHECK(분류 6개, `@priceview/shared`의 `CATEGORIES`에서 생성). 옛 `fixes/2026-12-03-item-groups.sql`은 삭제. 테스트 3개(슬러그 중복, 분류 범위, 아이콘·패턴). 운영 적용 순서: 코드가 master에 병합·배포된 뒤 `pnpm db:migrate`(옛 코드가 `items` 전체 컬럼을 읽을 수 있어서), 이어서 `pnpm db:seed`.


- **현재**: 품목군 목록과 품목 매핑(이름 패턴)은 `packages/db/fixes/2026-12-03-item-groups.sql`(손으로 실행하는 SQL)에 있습니다. Drizzle 마이그레이션 기록에 없어서, 새 DB(테스트용 브랜치 DB 등)를 만들면 빠집니다. 또 `items.category` 컬럼은 `item_groups.category`로 대체되어 어디서도 쓰지 않습니다.
- **제안**
  1. 품목군 시드를 `packages/db/seed/item-groups.ts`(또는 마이그레이션)로 옮겨 `pnpm db:seed`로 재실행 가능하게(이미 있으면 갱신).
  2. 새 품목이 수집되면 `group_id`가 비어 "기타"로 갑니다. `pnpm collect report`는 지금 검토 필요(`needs_review`) 품목·시장은 보여 주지만 미분류(`group_id` 없음) 품목은 보여 주지 않으니 목록을 추가.
  3. `items.category` 삭제 마이그레이션.
- **효과**: DB를 새로 만들어도 화면이 같게 나오고, 미분류 품목을 놓치지 않습니다.
- **위험**: 중간. 운영 DB에 마이그레이션이 들어가므로 적용 전 확인이 필요합니다.

### P6. 컴포넌트 다듬기 (중복 정리는 적용함, 2026-12-03)

> 적용: `useLocateDistrict()` 훅(현재 `features/district-select`), `basisText`를 format으로 옮기고(현재 `entities/price/lib/format.ts`) `BasisLabel.tsx` 삭제, `useMarketType`을 storage로(현재 `features/market-type-select`), 시장 유형을 이름 문자열 대신 `marketKeyByName`으로. 스타일 관련 항목(짝 없는 스타일, 그래프 색, 하드코딩 색)은 P9에서 처리합니다.

| 항목 | 현재 | 제안 |
| --- | --- | --- |
| 위치 찾기 중복 | `DistrictPicker`와 `StartScreen`이 `busy`·`message`·`locate()`를 똑같이 구현 | `useLocateDistrict()` 훅으로 |
| 짝 없는 스타일 | 홈 페이지가 `MainHeader.module.scss`를, 설정 페이지가 `SettingList.module.scss`를 직접 import | `MainHeader` 컴포넌트로 감싸거나, 페이지 옆(`app/[gu]/`, `app/settings/`)으로 이동 |
| 컴포넌트 아닌 것 | `BasisLabel.tsx`는 문자열 함수 `basisText`만 내보냄 | `shared/lib/format.ts`로 이동 |
| 훅 위치 | `useMarketType`이 `MarketTypeTabs.tsx` 안에 | `shared/lib/storage.ts`(다른 저장값 훅과 같은 곳)로 |
| 그래프 색 | `PriceChart`에 `#2c3e50`, `#a9b1ba`, `#9f2c2c` 등과 인라인 툴팁 스타일 | 토큰을 CSS 변수(`:root { --ink: ... }`)로도 내보내 그래프가 같은 값을 쓰게, 툴팁은 `.module.scss`로 |
| 하드코딩 색 | `CategoryBrowser`, `DistrictPicker`, `DistrictPriceList` 스타일에 hex 값 몇 개 | 토큰으로 교체 |
| 폴더 | `components/` 22개 평평 | 지금 규모에선 유지 권장. 30개를 넘으면 `components/ui/`(IconButton, Header, Change, GroupIcon)와 화면별 폴더로 나누기 |

### P7. 옛 배포 파일 정리 (적용함, 2026-12-03: `legacy/Jenkinsfile`, `legacy/.dockerignore`로 이동)

- **현재**: 저장소 맨 위에 `Jenkinsfile`(옛 AWS ECR·EC2 배포)과 `.dockerignore`가 남아 있습니다. 지금 배포는 Vercel과 GitHub Actions라 쓰이지 않습니다. `Jenkinsfile`에는 옛 AWS 계정 번호와 ECR 주소가 들어 있습니다.
- **제안**: `legacy/`로 옮기거나 삭제.

### P8. 집계 테이블 보존 기간 (적용함, 2026-12-03)

- **이전**: 원본 `prices`만 15개월로 지우고 `agg_weekly_prices`, `agg_monthly_prices`는 끝없이 쌓였습니다. 2026-12-03 실측(renewal-plan 1-2)은 전체 182MB(원본 85MB, 주 집계 70MB, 월 집계 18MB)이고, 주 집계가 1년에 약 35MB씩 늘었습니다.
- **화면이 읽는 범위**: 주 집계는 기준 주에서 작년 같은 4주까지(약 13개월), 월 집계는 최근 12개월(그래프, 평소 가격)뿐입니다.
- **결정**: 주 집계 18개월, 월 집계 36개월. 화면이 읽는 범위보다 여유를 두었고, 월 집계는 나중에 2년 그래프 같은 화면을 붙일 여지를 남겼습니다.
- **구현**: `aggregate.ts`의 `WEEKLY_AGG_RETENTION_MONTHS`, `MONTHLY_AGG_RETENTION_MONTHS`, `pruneAggregates()`. 원본 정리와 같은 시점(모든 수집 명령 끝, `pnpm collect prune`)에 실행합니다.
- **예상 크기**: 원본 약 85MB + 주 집계 약 53MB + 월 집계 몇 MB로 약 150MB 안팎에서 멈춥니다(무료 0.5GB의 30% 정도).
- **주의**: 지운 집계는 원본도 없어서 되살릴 수 없습니다. 첫 실행 때 2023-12 이전 월 집계(과거 CSV 연도분)와 2025-06 이전 주 집계가 지워집니다.

### P9. Tailwind CSS 전환 (적용함, 2026-12-03)

> 적용: Tailwind CSS 4.3(`tailwindcss`, `@tailwindcss/postcss`, `postcss.config.mjs`). `app/globals.scss` → `app/globals.css`(`@theme` 토큰, 기본 스타일), 스타일 파일 21개와 `styles/_tokens.scss`, `sass` 의존성 삭제. 글자 크기는 `text-13`처럼 px 이름의 토큰으로 두어 줄 간격을 바꾸지 않았습니다(Tailwind 기본 `text-sm` 등은 줄 간격까지 바꿈).
>
> 확인: 가짜 DB로 전환 전후를 같은 조건에서 13개 화면(시작, 홈, 즐겨찾기 탭, 검색, 품목군, 그래프 툴팁, 대형마트 탭, 서울 전체 품목군, 구별 비교, 설정, 크레딧 팝업, 개인정보처리방침, 오프라인 배너) 캡처해 비교했습니다. 12개는 픽셀까지 같고, 구별 비교는 그림자 경계 몇 픽셀이 밝기 2/255 차이였습니다. 웹 E2E 43개도 모두 통과했습니다.
>
> 옮기면서 맞춘 점: Tailwind의 기본 리셋(Preflight)은 제목을 보통 굵기로, 이미지를 `height: auto`로, 모든 요소의 여백을 0으로 만듭니다. 그래서 제목 굵기는 기본 스타일에서 되돌렸고, 로고 높이는 `h-11`로 고정했으며, 크레딧 팝업은 가운데 정렬(`m-auto`)을 직접 줬습니다.

renewal-plan 3-2에서 "후속 검토"로 남겼던 항목을 적용하기로 했습니다.

- **현재**: CSS Modules + Sass. 스타일 파일 21개(약 850줄), 공통 값은 `styles/_tokens.scss`의 Sass 변수·mixin, 전역은 `app/globals.scss`. `next.config.ts`의 `sassOptions.loadPaths`로 `@use "tokens"`.
- **대상 버전**: Tailwind CSS v4 계열(전환 시점 4.3). Next.js에서는 `tailwindcss` + `@tailwindcss/postcss`와 `postcss.config.mjs`만 추가하면 되고, 설정은 CSS 안의 `@theme`에 씁니다(`tailwind.config.js` 불필요).
- **알아 둘 제약**: v4는 Sass와 함께 쓰는 것을 지원하지 않습니다. 같은 파일에서 `@use`와 Tailwind를 섞을 수 없으므로, 전환 기간에는 Tailwind 쪽 CSS는 `.css`, 남은 모듈은 `.module.scss`로 나란히 두고 마지막에 `sass`를 제거합니다. CSS Module 안에서 `@apply`를 쓰려면 파일마다 `@reference`가 필요해서, 모듈에 `@apply`를 쓰기보다 컴포넌트의 `className`으로 옮기는 쪽을 기본으로 합니다.
- **진행 순서**
  1. **기반**: `app/globals.scss` → `app/globals.css`로 바꾸고 `@import "tailwindcss";` 추가. `_tokens.scss`의 값을 `@theme`로 옮김(예: `--color-bg`, `--color-surface`, `--color-up`, `--color-down`, `--radius-card`). 기존 리셋은 Tailwind Preflight와 겹치는 부분만 정리. `raised`·`raised-strong`·`bar-shadow` mixin은 `@utility raised { ... }`처럼 사용자 유틸리티로.
  2. **작은 공용 컴포넌트부터**: `IconButton`, `Header`, `Change`, `UsualLine`, `GroupIcon`, `BasisLabel`. 한 PR에 몇 개씩, 각 PR마다 E2E와 화면 캡처 비교.
  3. **화면 컴포넌트**: `MoversList`, `PriceCard`, `GroupView`, `DistrictPriceList`, `MarketTypeTabs`, `CategoryBrowser`(scroll-snap), `DistrictPicker`, `StartScreen`, `ItemSearch`, `NativeBridge` 토스트·연결 배너, 설정·개인정보 화면. 짝 없는 `MainHeader.module.scss`, `SettingList.module.scss`도 이때 정리.
  4. **그래프**: `PriceChart`의 하드코딩 색(`#2c3e50` 등)과 인라인 툴팁 스타일을 `@theme` 변수(`var(--color-ink)`)와 Tailwind 클래스로. P6의 그래프 색 항목은 여기서 해결됩니다.
  5. **마무리**: `.module.scss`가 0개가 되면 `sass` 의존성, `sassOptions`, `styles/_tokens.scss` 삭제. `clsx` 같은 클래스 결합 도구는 꼭 필요할 때만 추가.
- **원칙**: 화면 모습은 그대로(renewal-plan "기존 앱 디자인과 거의 같게"). 임의 값(`w-[37px]` 같은)은 되도록 피하고, 반복되는 값은 `@theme`에 이름을 붙여 둡니다.
- **확인 방법**: 기존 웹 E2E(Playwright)와 안드로이드 E2E가 동작을 지키고, 주요 화면(시작, 홈, 품목군, 구별 비교, 설정)은 전환 전후 캡처를 나란히 비교합니다.
- **다른 항목과의 관계**: P6의 스타일 관련 항목(짝 없는 스타일 파일, 그래프 색, 하드코딩 색)은 P9로 흡수됩니다. P6의 나머지(위치 찾기 훅, `basisText` 이동, `useMarketType` 위치)는 그대로 유효합니다.
- **위험**: 중간. 코드량이 많지만 기능 변경이 없고 컴포넌트 단위로 나눠 진행할 수 있습니다. Tailwind는 무료(MIT)라 비용은 없습니다.

### P10. 수집 실패 알림 (적용함, 2026-12-03)

- **이전**: 예약 실행이 실패하면 GitHub가 cron을 마지막으로 수정한 사람에게 기본 이메일을 보내는 것뿐이었고, "성공했지만 0건"은 알 수 없었습니다.
- **적용**
  - `collect-weekly.yml` 마지막 단계: 실패하면 저장소에 "주간 수집 실패" 이슈를 열고 저장소 주인을 담당자로 지정합니다. 같은 제목의 이슈가 열려 있으면 실행 링크를 댓글로 답니다. 고친 뒤 이슈를 닫으면 다음 실패 때 새로 열립니다.
  - 수집기 `cli.ts`: API가 모든 요청에 0건을 돌려주면 실패로 처리합니다(키 만료, API 변경, 장애).
- **받는 방법**: GitHub 앱 알림과 이메일(설정 → Notifications에서 Issues·Participating 켜기). 무료입니다.
- **확인 방법**: Actions에서 `Weekly price collection`을 `dry_run`으로 수동 실행해도 실패 단계는 돌지 않으니, 실제 실패 때 처음 확인됩니다.

### 하지 않아도 되는 것 (검토했지만 권장하지 않음)

- **Drizzle 쿼리 빌더로 SQL 바꾸기**: 집계·통계 SQL은 `grouping sets`, `filter`, `percentile_cont`처럼 쿼리 빌더로 쓰면 오히려 읽기 어렵습니다. 지금의 `sql` 템플릿이 맞습니다.
- **페이지별 캐시 태그(`revalidateTag`, `"use cache"`)**: 데이터가 주 1회 한꺼번에 바뀌어서, 사이트 전체를 한 번에 무효화하는 지금 방식이 가장 단순하고 정확합니다.
- **수집기 매핑(`Resolver`)의 행 단위 await 병렬화**: 주간 수집은 수천 행 수준이라 충분히 빠릅니다. 몇 년치 백필을 다시 할 일이 생길 때만 고려.
- **상태 관리 라이브러리 도입**: 저장값이 3개뿐이고 `useSyncExternalStore`로 충분합니다.

---

## 5. 진행 순서 제안

이미 적용: P1~P10 전부. P5의 마이그레이션(0003)만 운영 DB에 아직 적용 전이며, 코드 병합·배포 뒤 시점을 확인해 적용합니다.

각 PR은 기존 흐름대로 작업 브랜치 → `develop` → `master`로 올립니다.
