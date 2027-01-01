# priceView 웹 화면 + Vercel 배포 계획 (진행 순서 5단계)

- 작성일: 2026-12-03
- 상태: 초안. 가격 기준(0-1) 확정 2026-12-03
- 바탕 문서: `docs/renewal-plan.md` (특히 3장, 3-11 화면 구성), `docs/screen-comparison.md`
- 컨셉: "우리 동네 전반적인 물가를 간단히 확인". 숫자 몇 개와 오르고 내림만 빠르게. 화면 수, 의존성, 요청 시 DB 조회를 모두 최소로

## 0. 실제 데이터에서 확인한 것 (2026-12-03, Neon 조회)

| 항목 | 값 | 화면에 주는 영향 |
|---|---|---|
| 품목 | 141개, 최근 4주에 값이 있는 품목 115개 | 목록은 최근 값이 있는 품목만 표시 |
| `items.category` | 전부 비어 있음 | 품목군·분류를 새로 정해야 함 (1-3) |
| 주간 집계 | 2025-01 ~ 2026-11-30 주, 101주 | |
| 월간 집계 | 2025-01 ~ 2026-11 | 6개월 그래프에 충분 |
| 시장 유형 | 전통시장(1), 대형마트(2) 두 가지 | 탭 3개(전체/전통시장/대형마트) 유지 |
| 자치구별 조사 시장 | 구마다 전통시장 1~6곳 + 대형마트 1곳 | |
| 자치구·주 단위 표본 수 | 품목당 평균 1.9개 (중앙값 2) | 매주 조사 시장이 바뀌어 주간 비교가 흔들림 |
| 전주 대비 10% 넘게 변한 비율 | 서울 전체 14% (16/111), 자치구 36% (353/970) | 자치구 주간 등락은 "다른 시장을 비교한 차이"인 경우가 많음 |
| 자치구·월 단위 표본 수 | 품목당 평균 14.9개 | 월(또는 4주) 기준이면 안정적 |
| 최신 주(11-30 주) | 2,304행, 앞선 주들은 약 7,000행 | 최신 주가 일부만 올라온 상태일 수 있음 → "완료된 주"만 기준으로 사용 (2-2) |

### 0-1. 우리 동네 가격과 등락의 기준 (2026-12-03 결정: 4주 기준)
renewal-plan 3-11 메모("흔들림이 크면 월 기준으로 바꿈")를 실제 데이터로 확인한 결과 자치구 주간 값은 흔들림이 큼.

- 결정: **최근 4주 평균, 그 전 4주 대비** (이하 "4주 기준")
  - 자치구 표본이 품목당 약 8개로 늘어 안정적이고, 매주 갱신되므로 "요즘 가격" 느낌은 유지
  - 새 테이블 없이 `agg_weekly_prices`에서 표본 수 가중 평균으로 계산: `sum(avg_price * sample_count) / sum(sample_count)`
  - 화면 표시: "최근 4주(11/2~11/29) 평균", 등락은 "직전 4주 대비"
- 고려했던 대안 A: 주간 그대로 (최신 주 vs 전주). 가장 빠르지만 자치구 값이 크게 흔들림
- 고려했던 대안 B: 월 기준 (지난달 vs 전전달). 가장 안정적이지만 최대 한 달 늦음

서울 전체, 자치구, 구별 가격 모든 화면에 같은 4주 기준을 씀. 계산은 2-2.

## 1. 페이지와 주소

### 1-1. 주소 목록
자치구는 쿼리가 아니라 경로에 넣어 모든 화면을 정적 페이지로 유지함 (renewal-plan 3-1, 3-11).

| 주소 | 화면 | 생성 방식 |
|---|---|---|
| `/` | 시작: 저장된 우리 동네로 이동, 없으면 첫 실행 소개 카드 3장(마지막 장에서 동네 선택, [스펙 006](specs/006-intro-onboarding/specification.md)) | 정적 (클라이언트에서 localStorage 읽고 `router.replace`) |
| `/[gu]` | 홈: 우리 동네 물가 | 빌드 때 26개(25구 + `seoul`) 모두 생성 |
| `/[gu]/[group]` | 품목군 상세 (예: `/mapo/apple`) | 빌드 때 `seoul`만, 나머지는 첫 요청 시 생성 후 캐시 |
| `/items/[itemId]/districts` | 구별 가격 (세부 품목 1개의 25구 + 서울 전체) | 첫 요청 시 생성 후 캐시 |
| `/settings` | 설정 | 정적 |
| `/settings/intro` | 설정 > 사용자 가이드 > 앱 소개 보기 (소개 카드 다시 보기) | 정적 |
| `/privacy` | 개인정보처리방침 | 정적 |
| `public/offline.html` | 오프라인 안내 | Next와 무관한 순수 HTML (앱이 같은 파일을 묶어 씀) |

- `[gu]`: 로마자 슬러그 (`gangnam`, `mapo` ... 와 서울 전체 `seoul`). 한글 경로는 인코딩되어 공유 링크가 지저분해지므로 사용하지 않음. 슬러그 ↔ `districts.name` 대응은 `shared/lib/districts.ts` 상수 (25개, 바뀔 일 없음)
- `[group]`: 품목군 슬러그 (1-3 `item_groups.slug`)
- `[itemId]`: `items.id` 숫자. 구별 가격 데이터는 자치구와 무관하므로 경로에 구를 넣지 않음. 품목군에서 이동할 때 `?gu=<조회 중인 구>`를 클라이언트에서 읽어 비교 지역을 정하고, 직접 진입 시에는 localStorage의 우리 동네로 대체. 서버의 정적 페이지 캐시는 그대로 유지. 뒤로 버튼은 브라우저 기록 또는 유효한 조회 지역(없으면 우리 동네)의 품목군 상세로 이동.
- 잘못된 `[gu]`, `[group]`, `[itemId]`는 `notFound()`
- 시장 유형 탭(전체/전통시장/대형마트)은 경로에 넣지 않음. 세 유형 데이터를 페이지에 모두 담고 클라이언트에서 전환 (데이터가 작고 페이지 수가 3배로 늘지 않음). 선택값은 localStorage에 기억

페이지 수 추정: 홈 26 + 품목군 약 40 × 26 ≈ 1,000 + 구별 가격 약 115. 빌드 때는 약 70개만 만들고 나머지는 방문 시 생성.

### 1-2. 화면별 내용과 읽는 데이터
기준 시점 W = 가장 최근 "완료된 주" (2-2). 현재 구간 = W-3주 ~ W, 비교 구간 = W-7주 ~ W-4주.

**홈 `/[gu]`**
- 2026-12-31 승인 UI: 제목/지역/위치/설정을 상단 한 행, 검색 전폭 다음 행, 통계만 스크롤에 따라 접힘. 가격 순위는 가격 동향 모달로 이동한다 ([DESIGN.md](DESIGN.md)). 아래 목록/데이터 기준은 그대로 유지되며 직접 노출 위치만 변경된다.
- 상단: 자치구 선택(바꾸면 그 구의 홈으로 이동하고 우리 동네로 저장), 내 위치 버튼, 설정 버튼, "최근 4주(11/2~11/29) 평균" 기준 표시
- 요약 한 줄: "직전 4주보다 오른 품목 N개 · 내린 품목 N개" (시장 유형 전체 기준, 변동 ±1% 미만은 보합으로 세지 않음)
- 많이 내린 품목 3개, 많이 오른 품목 3개: 품목명, 평균가, 변동 %. 누르면 해당 품목군 상세로 이동
  - 표본이 적은 품목이 순위를 차지하지 않도록 현재·비교 구간 표본이 각각 4개 이상인 품목만
- 그 아래 분류 탭(즐겨찾기/채소/과일/육류·계란/수산/쌀·가공식품/생활용품) + 품목군 아이콘 목록 (기존 앱 메인과 같은 모양)
- 읽는 데이터: `agg_weekly_prices` (district = 이 구, market_type = NULL, week ∈ 8주), `items`, `item_groups`

**품목군 상세 `/[gu]/[group]`**
- 헤더: 뒤로, 품목군 이름, 즐겨찾기
- 시장 유형 탭, 자치구 선택 + 내 위치 버튼 (여기서 바꾸면 같은 품목군의 다른 구 주소로 이동하고 우리 동네 저장값은 바꾸지 않음), 기준 시점
- 세부 품목 카드: 품목명(규격 포함), 평균가, 변동(원과 %, 오름 빨강·내림 파랑), "구별 가격 보기" 링크
- 카드를 펼치면 최근 6개월 월평균 꺾은선 (3장)
- 값이 없는 품목은 "조사 없음"으로 맨 아래 (해당 유형에 조사 자체가 없는 경우)
- 읽는 데이터: 이 품목군 품목들의 `agg_weekly_prices` (district = 이 구, market_type ∈ {NULL, 1, 2}, 8주) + `agg_monthly_prices` (같은 조건, 최근 6개월)

**구별 가격 `/items/[itemId]/districts`**
- 헤더: 뒤로(이전 화면, 기록 없을 때 유효한 `?gu` 조회 지역 또는 우리 동네의 품목군 상세), 품목명
- 시장 유형 탭 (품목군 상세에서 고른 값을 localStorage로 이어받음)
- 요약: 서울 전체 평균과 현재 품목군에서 조회한 자치구 평균을 나란히 표시. 서울 전체를 조회하면 서울 카드 한 개를 화면 너비 전체에 표시. 직접 주소 진입·유효하지 않은 구 문맥은 저장된 우리 동네로 대체하고, 저장 값도 없으면 서울 전체. 조회 지역을 우리 동네로 저장하지 않음.
- 비교표: 같은 시장 유형의 25개 구를 평균가 낮은 순으로 정렬. 구 이름·공통 0축의 가로 막대·평균가·직전 4주 대비 변동률을 표시. 조회 구의 행을 강조하며 저장된 우리 동네는 별도로 표시하고, 조사 없는 구는 0원 막대 없이 맨 아래에 표시.
- 구 이름을 누르면 `/[gu]/[group]`으로 이동
- 읽는 데이터: `agg_weekly_prices` (item = 이 품목, 모든 district + NULL, market_type ∈ {NULL, 1, 2}, 8주)

**설정 `/settings`**
- 앱 정보(버전, 데이터 출처 "서울 열린데이터광장 생필품 가격 정보", "도움을 주신 사람들" 항목을 누르면 팝업으로 개발 김찬수, 디자인 박진구 — 기존 앱 표기 그대로), 개인정보처리방침 링크, 리뷰 남기기(Play 스토어 링크, 새 패키지명이 정해지면 `NEXT_PUBLIC_PLAY_STORE_URL`로 넣고 그 전에는 숨김)
- 앱 버전은 Capacitor `App.getInfo()`로 앱 안에서만 표시, 웹에서는 표시 안 함
- 데이터 조회 없음

**개인정보처리방침 `/privacy`**
- 앱 정식 등록명 알고싶은 서울물가, 개발자 공개 표시 chansoo Kim, 패키지명 io.github.chansoo1280.priceview 및 공개 지원 이메일 chansoo1280@gmail.com을 한국어·영어·일본어에 동일하게 표시
- 회원가입·로그인·광고/사용자 행동 분석 SDK/추적 쿠키 없음. 기기 내 선택 자치구·즐겨찾기·시장 유형·언어·화면/업데이트 설정 등을 저장. 단, 자치구·품목·언어가 포함된 조회 URL은 서버로 전송될 수 있음
- 위치: 사용자 버튼으로 요청한 원본 위도/경도는 기기에서 구를 판별하는 데만 쓰고 앱 서버에 전송 또는 저장하지 않음. 위치에서 찾은 구의 조회 요청은 전송됨
- Vercel 호스팅 접속/운영 로그, 공개 가격 API 운영 기록, 제3자 처리·외부 링크, 보안, 보관·삭제·권리·문의처 및 개정일을 실제 구현에 맞게 명시
- 웹과 Google Play 등록에 같은 공개 URL 사용. 세 언어 정책의 원문/번역 일치 및 데이터 보안 신고 확인: [정책 검토](reviews/2027-01-01-privacy-policy-review.md)

**오프라인 `public/offline.html`**
- "인터넷에 연결되어 있지 않아요" + 다시 시도 버튼(`location.reload()`), 로고. 외부 리소스 없이 인라인 CSS 하나로 완결
- 6단계(Capacitor)에서 이 파일을 앱 번들에 복사해 연결 실패 시 보여줌. 웹 자체에는 서비스 워커를 넣지 않음 (가볍게 유지)

### 1-3. 품목군과 분류 (새로 필요)
기존 앱은 18개 품목군을 옛 번호(A_SEQ)로 하드코딩했으나 새 DB의 품목과 맞지 않고 `items.category`도 비어 있음. 새 데이터에는 가공식품, 생활용품까지 115개 품목이 있으므로 전 품목을 품목군으로 묶음.

- `packages/db`에 테이블 추가: `item_groups (id, slug, name, category, icon, sort_order)`, `items.group_id` (NULL 허용)
- 분류(`category`): 채소, 과일, 육류·계란, 수산, 쌀·가공식품, 생활용품 (+ 화면에서만 있는 즐겨찾기)
- 묶는 예: 사과 = 사과(부사)·사과(홍로)·사과(홍옥), 배추 = 배추(가을)·배추(여름)·배추(월동), 쌀 = 이천쌀·오대쌀 4/10/20kg 6개, 갈치 = 생물·냉동 × 대·중·소 6개, 라면 = 라면·컵라면. 품목군은 약 40개 예상
- 채우는 방법: `packages/db/src/seed/itemGroups.ts`(품목군 + 이름 패턴), `pnpm db:seed`로 반영. 주간 수집은 그룹이 빈 새 품목만 자동 지정 (2026-12-03, 처음엔 `fixes/` SQL이었음)
- 새 품목이 수집되어 `group_id`가 비면 화면에서는 각 분류 끝의 "기타" 품목군에 표시하고, 수집기 `report`에서 미분류 품목으로 알려 줌 (수집기 쪽 변경은 주간 수집 작업과 조율)
- 아이콘: 기존 SVG 4개(돼지고기, 소고기, 닭고기, 달걀)는 그대로 쓰고, 나머지 품목군은 Microsoft Fluent Emoji 플랫 SVG(MIT)로 통일 (`public/icons/groups/<slug>.svg`, 라이선스 `LICENSE.txt`). 이모지 글자는 쓰지 않음 (기기마다 그림이 달라서). `item_groups.icon`에 SVG 경로를 저장
- 즐겨찾기: 품목군 슬러그 목록을 localStorage에 저장. 즐겨찾기 탭은 홈 페이지에 이미 있는 품목군 목록에서 클라이언트로 골라 표시

## 2. 데이터 읽기와 캐시

### 2-1. 조회 코드
- `entities/price/api/` 한 곳에 모음(처음에는 `lib/queries.ts` 한 파일, 2026-12-03 refactoring-report P3로 나눔). `@priceview/db`의 `createWebDb()` (Neon WebSocket 작은 풀). 처음 계획한 HTTP 드라이버는 Next가 `fetch` 응답을 데이터 캐시에 빌드를 넘어서까지 남겨, DB를 고친 뒤 다시 빌드해도 옛 값이 나오는 문제가 있어 바꿈 (2026-12-03 확인: 아이콘을 바꾼 뒤 빌드에 옛 값이 나옴)
- 모든 조회 함수는 서버 전용(`import "server-only"`). 클라이언트 컴포넌트에는 숫자로 정리된 작은 배열만 props로 전달
- 함수 목록 (예정)
  - `getBasis()`: 완료된 최신 주 W와 표시용 기간 문자열
  - `getDistrictSummary(gu)`: 홈 요약 + 오른/내린 3개 + 품목군별 대표값
  - `getGroupDetail(gu, group)`: 품목별 × 유형별 현재가·변동 + 6개월 월평균
  - `getItemByDistricts(itemId)`: 26개 지역 × 유형별 현재가·변동
  - `getGroups()`: 분류·품목군 목록 (빌드와 `generateStaticParams`에 사용)

### 2-2. 기준 주와 4주 평균 계산
- 완료된 주: 주별 행 수가 직전 4주 행 수 중앙값의 80% 이상인 가장 최근 주. 11-30 주처럼 일부만 올라온 주는 다음 수집까지 기준에서 빠짐
- 현재 구간 평균 = Σ(avg_price × sample_count) / Σ(sample_count), 주 W-3 ~ W
- 비교 구간 평균 = 같은 식, 주 W-7 ~ W-4
- 변동 = 현재 - 비교 (원), 변동률 = 변동 / 비교 × 100 (소수 첫째 자리)
- 한쪽 구간이 비면 변동은 "-" 로 표시
- 계산은 SQL 한 번(`GROUP BY item_id, district_id, market_type_id` + `FILTER (WHERE week ...)`)으로 하고 결과를 JS에서 정리. 정적 생성 때만 실행되므로 성능 걱정 없음
- 메모: 이후 화면이 늘어 계산이 무거워지면 그때 집계 테이블(`agg_recent_prices`)로 수집기에서 미리 계산

### 2-3. 정적 생성과 on-demand revalidate
- 다수의 품목군·검색·가격 동향·구별 가격·지역별 목록 상세 링크는 자동 prefetch를 하지 않는다(2027-01-01 [비용 실측](reviews/2027-01-01-prefetch-and-ssg-review.md)). 실제 클릭 시 기존 ISR 경로만 조회하고 홈/설정 등 낮은 fan-out 링크는 그대로 둔다. 페이지 제목 생성은 카탈로그만 조회하며 구별 통계를 본문과 중복 조회하지 않는다.
- Next.js 16 App Router 기본 캐시 모델 사용 (`cacheComponents`는 켜지 않음. 이 앱은 페이지 단위 정적 생성으로 충분)
- 각 동적 페이지: `export const revalidate = false` (시간 기반 재생성 없음), `export const dynamicParams = true`, `generateStaticParams`로 빌드 때 만들 목록만 반환 (1-1 표)
- 갱신: Route Handler `POST /api/revalidate`
  - 헤더 `Authorization: Bearer <REVALIDATE_SECRET>` 확인, 틀리면 401
  - `revalidatePath("/", "layout")`로 모든 페이지를 한 번에 무효화. 데이터가 매주 한 번 전부 바뀌므로 태그를 나눌 이유가 없음
  - 무효화 후 첫 방문자가 새 페이지를 만들고 그 뒤로는 다시 정적 응답. Neon은 이때만 깨어남
- 수집 워크플로(`.github/workflows/collect-weekly.yml`, 주간 수집 작업 담당)의 마지막에 추가할 단계 (이 계획에서는 내용만 정하고 파일은 그 작업에서 수정):
  ```yaml
  - name: Revalidate web pages
    if: ${{ !inputs.dry_run }}
    run: curl -fsS -X POST -H "Authorization: Bearer $REVALIDATE_SECRET" "$SITE_URL/api/revalidate"
    env:
      REVALIDATE_SECRET: ${{ secrets.REVALIDATE_SECRET }}
      SITE_URL: ${{ vars.SITE_URL }}
  ```
  웹이 배포되기 전에는 `SITE_URL`이 없으면 건너뛰게 함
- 홈 26개와 서울 품목군은 수집 직후 한 번씩 미리 요청해 데워 두면 첫 방문 지연이 없음 (선택, 같은 단계에서 curl 몇 번)

## 3. 그래프: Recharts 6개월 꺾은선
- `components/PriceChart.tsx` 클라이언트 컴포넌트 (`"use client"`), 카드를 펼칠 때만 그리도록 `next/dynamic`으로 불러와 첫 화면 JS를 줄임
- 데이터: `[{ month: "2026-06", price: 3120 }, ...]` 최대 6개. 서버에서 시장 유형 3가지 분량을 함께 내려 주고 탭에 따라 고름
- 모양: `LineChart` + `Line`(굵기 3, 점 표시), X축 "6월" 형식, Y축 숨김, 마지막 점 값만 굵은 글씨로 표시 (기존 c3 스타일 계승: 마지막 값 강조, 선 굵기 3px, X축 선 없음), 툴팁 없음 (터치에서 거슬림)
- 이번 달이 진행 중이면 마지막 점을 속이 빈 점으로 그리고 아래에 "이번 달은 집계 중" 한 줄
- 값이 없는 달은 선을 끊음 (`connectNulls={false}`)
- 높이 기존과 같은 260px, `ResponsiveContainer`로 가로 맞춤

## 4. 기존 디자인 이전 (SCSS → CSS Modules)

> 2026-12-03: 이후 Tailwind CSS v4로 전환했어요. 토큰은 `app/globals.css`의 `@theme`에 있고, 아래 Sass 관련 내용은 당시 기록이에요 (`docs/refactoring-report.md` P9).

### 4-1. 스타일 기반
- `sass` 의존성 추가, `apps/web/styles/_tokens.scss`에 기존 값을 변수로 옮김
  - 배경 `#e4e6e9`, 헤더·탭 배경 `#ecedef`, 본문 글자 `#4b4b4b`, 오름 `#f12222`, 내림 `#2259f1`, 선택 탭 `#000`/`#fff`, 테두리 `#d0d9e4`
  - 그림자: 볼록 효과 `-2px -3px 6px #fff, 0 3px 6px rgba(0,0,0,.16)` 등 기존 값 그대로 mixin으로
  - 둥근 모서리 24px(카드), 20px(슬라이드 탭), 12px(유형 탭)
- `styles/reset.css`는 짧은 최신 리셋으로 교체, 전역 CSS는 `app/globals.scss` 하나 (`#__next` 대신 `body` 기준)
- 글꼴: 기존은 시스템 글꼴. 그대로 시스템 글꼴 (Pretendard 등 웹폰트는 넣지 않음, 가볍게)
- 최대 폭 480px 가운데 정렬 (데스크톱에서 열어도 앱처럼 보이게)

### 4-2. 컴포넌트 이전표
| 기존 (`legacy/frontend/src/Components`, 2026-12-20 삭제) | 새 컴포넌트 (`apps/web/components`) | 바뀌는 점 |
|---|---|---|
| Organisms/MainHeader | `MainHeader` | 둥근 아래 모서리 헤더 유지. 자치구 선택 + 위치 버튼 + 설정 버튼 + 기준 시점 추가 |
| Organisms/Header | `Header` | 그대로 (뒤로, 제목, 오른쪽 버튼). 스크롤 숨김 동작은 뺌 |
| Molecules/SlideTab | `CategoryTabs` | 분류 탭. 그대로 |
| Molecules/IconList (+ Swiper) | `GroupGrid` | Swiper 제거. 가로 스와이프는 CSS `scroll-snap`으로 구현 (의존성 0) |
| Molecules/Tab | `MarketTypeTabs` | 그대로 (클라이언트 컴포넌트, localStorage 기억) |
| Organisms/PriceCard | `PriceCard` | 원 + % 변동, "구별 가격 보기" 링크 추가, 펼침 시 그래프 |
| Molecules/Chart (c3) | `PriceChart` | Recharts (3장) |
| Atom/Select | `DistrictSelect` | 네이티브 `<select>` 그대로, 바꾸면 경로 이동 |
| Atom/Button, Space, Title | `Button`, 나머지는 CSS로 대체 | Space/Title은 컴포넌트로 두지 않음 |
| Atom/Tooltip | 제거 | 즐겨찾기 추가/해제는 아이콘 변화로 충분 |
| Molecules/SettingList | `SettingList` | 그대로 |
| Molecules/Modal, Organisms/AlertModal | 제거 | 위치 실패 등은 한 줄 안내 문구로 대신 |
| 새로 | `MoversList` | 홈의 많이 오른/내린 3개 |
| 새로 | `DistrictPriceList` | 구별 가격 목록 |
| 새로 | `BasisLabel` | "최근 4주(11/2~11/29) 평균" |

- 아이콘: `public/static/images`의 SVG(뒤로, 즐겨찾기, 위치, 설정, 더하기/빼기, 오름/내림 화살표, 로고, 품목 4종)를 `apps/web/public/icons/`로 복사
- 제거: styled-components, Redux/redux-persist, next-i18next, Swiper, react-transition-group(화면 전환 애니메이션), xeicon CDN, classnames(간단한 문자열 결합으로 대체)
- 클라이언트 상태는 `shared/lib/storage.ts`의 작은 훅(`useLocalStorage`) 하나로: `pv.district`, `pv.favorites`, `pv.marketType`

## 5. 위치로 자치구 선택
- 위치 얻기: 앱에서는 Capacitor Geolocation 플러그인(6단계에서 연결), 웹에서는 `navigator.geolocation`. `shared/lib/location.ts`가 둘 중 가능한 쪽을 씀
- 자치구 판별: **기기 안에서** 서울 25개 구 경계(단순화한 GeoJSON, 약 30~60KB)와 좌표를 비교 (point-in-polygon)
  - 기존 앱은 카카오 좌표→주소 API를 키를 코드에 넣은 채 호출했음. 새 방식은 키·외부 호출·비용이 없고, 위치가 기기 밖으로 나가지 않아 개인정보처리방침이 단순해짐
  - 경계 데이터는 공공 데이터(행정구역 경계)에서 만들고, 내 위치 버튼을 누를 때만 동적으로 불러옴 (첫 화면 용량 영향 없음)
  - 출처·라이선스는 데이터를 고를 때 확인해 설정 화면 데이터 출처에 함께 적음
- 서울 밖이거나 권한 거부: "서울 안에서만 자동 선택할 수 있어요" 안내 후 직접 선택
- 첫 실행(`/`에 저장값 없음): 소개 카드 3장. 마지막 장에서 "내 위치로 찾기" 버튼 또는 "직접 고르기" 셀렉트(서울 전체 + 25구), 건너뛰면 서울 전체 ([스펙 006](specs/006-intro-onboarding/specification.md)). 위치 권한은 버튼을 눌렀을 때만 요청 (Play 정책상 이유가 보이는 시점에 요청)

## 6. Vercel 배포

### 6-1. 준비 (코드)
- `apps/web/vercel.json`: `{ "regions": ["sin1"] }` (Neon이 `ap-southeast-1` 싱가포르라 함수도 같은 곳에. Hobby는 함수 지역 1개만 선택 가능하고 기본은 미국 `iad1`)
- `next.config.ts`: 현재 `transpilePackages: ["@priceview/db"]` 유지
- `.env.example`에 `REVALIDATE_SECRET=` 추가

### 6-2. Vercel 프로젝트 만들기 (사람이 할 일, 한 번)
1. Vercel 계정(Hobby)으로 GitHub 저장소 `chansoo1280/priceview` 가져오기
2. Root Directory를 `apps/web`로 설정. Framework는 Next.js 자동 인식, 설치는 pnpm 워크스페이스 자동 인식 (루트 `pnpm-lock.yaml`)
3. Node.js 버전 24 (저장소 `engines`는 22 이상)
4. 환경 변수 (Production, Preview 둘 다)
   - `DATABASE_URL`: Neon pooled 연결 문자열 (GitHub Actions와 같은 값). 빌드 때 정적 생성에도 필요
   - `REVALIDATE_SECRET`: 새로 만든 긴 무작위 문자열 (예: `openssl rand -hex 32`)
   - `NEXT_PUBLIC_PLAY_STORE_URL`: 앱 등록 후 추가 (없으면 리뷰 메뉴 숨김)
5. Production Branch를 `master`로. `develop` 등 다른 브랜치 푸시는 미리보기 배포
6. 첫 배포 후 Settings → Functions에서 지역이 Singapore(sin1)인지 확인
7. GitHub 저장소 `API_KEY` 환경에 `REVALIDATE_SECRET`(Secret)과 `SITE_URL`(Variable, 예: `https://priceview.vercel.app`) 추가

### 6-3. 무료 한도 관련
- 페이지가 정적이라 방문자 요청은 대부분 CDN에서 끝나고 함수 실행은 주 1회 갱신 후 첫 방문 때만 생김
- 미리보기 배포도 같은 Neon DB를 읽음 (읽기 전용이라 문제 없음). 미리보기 빌드가 Neon 연산 시간을 조금 쓰는 정도
- 이미지 최적화(`next/image`)는 쓰지 않음 (SVG뿐, Hobby 이미지 변환 한도 회피)
- Vercel Analytics 등 추가 기능은 넣지 않음

## 7. 만드는 순서
각 단계 끝에서 `pnpm typecheck`와 로컬 `next build`로 확인.

1. **품목군 데이터**: `item_groups` 테이블 + `items.group_id` 마이그레이션, `fixes/`에 품목군 SQL, 미분류 품목 0개 확인
2. **조회 함수**: `entities/price/api/` + 기준 주 판별, 4주 평균 계산. 몇 개 구·품목을 손으로 계산한 값과 맞춰 보는 테스트
3. **스타일 기반**: `sass`, 토큰, 전역 스타일, 아이콘 복사, 레이아웃(최대 폭 480px)
4. **품목군 상세** `/[gu]/[group]`: Header, MarketTypeTabs, DistrictSelect, PriceCard (그래프 없이 먼저)
5. **그래프**: Recharts PriceChart, 카드 펼침
6. **홈** `/[gu]`: MainHeader, 요약, MoversList, CategoryTabs + GroupGrid, 즐겨찾기
7. **구별 가격** `/items/[itemId]/districts`
8. **시작·동네 선택** `/`, 위치 판별(경계 GeoJSON, `navigator.geolocation`)
9. **설정, 개인정보처리방침, offline.html**
10. **갱신 API** `/api/revalidate` + `generateStaticParams`/`dynamicParams` 정리, 로컬 `next build && next start`로 갱신 동작 확인
11. **Vercel 배포**: 6-2 순서, sin1 확인, 휴대폰 브라우저로 확인
12. **수집 워크플로 연결**: 주간 수집 작업 쪽에 2-3의 갱신 단계 추가 요청, 다음 수요일 수집 후 화면이 바뀌는지 확인

진행 기록 (2026-12-03, 브랜치 `claude/project-thread-o7mfhs`)
- 1~10단계 완료. `next build` 결과: 홈 26개, 서울 품목군 46개, 설정·개인정보·시작 화면이 정적 생성. 구별 품목군·구별 가격은 첫 방문 때 생성 후 캐시(MISS → HIT 확인), `/api/revalidate` 호출 후 다시 MISS → HIT 확인
- 품목군: 141개 품목을 51개 품목군으로 묶음(처음엔 `fixes/2026-12-03-item-groups.sql`, 지금은 `packages/db/src/seed/itemGroups.ts`), 최근 4주에 값이 있는 115개 품목·46개 품목군이 화면에 나옴
- 구 경계: southkorea/seoul-maps `seoul_municipalities_geo_simple.json`(통계청 2013, Apache-2.0)을 이름만 남기고 줄여 `public/geo/seoul-districts.json`(31KB). 5% 단순화라 구 경계 바로 근처(예: 서울시청은 종로구로 판별)는 이웃 구로 나올 수 있음. 직접 고치면 되므로 그대로 둠
  - 2026-12-20: 원본 `seoul_municipalities_geo.json`을 위상 보존 10m 단순화로 다시 만듦(약 150KB, 서울시청 → 중구). [스펙 005](specs/005-precise-location/specification.md) FR-04
- 개인정보처리방침의 문의처는 Google Play 공개 지원 이메일 주소와 GitHub 프로필 링크 (2027-01-01 등록정보 확인). 임의 환경변수 대신 공개 등록정보를 명시
- 남은 일: 11단계 Vercel 배포, 12단계 수집 워크플로에 갱신 호출 추가

이후 (이번 단계 밖)
- 가장 싼 곳 표시: 집계 테이블에 최저가 시장(`min_market_id`) 추가가 필요해 수집기 변경과 함께 진행. 4주 기준이면 "최근 4주 중 가장 싸게 조사된 곳"으로 정의
- 품목 검색 (클라이언트 필터)
- 6단계 Capacitor 앱: 원격 URL 로드, `offline.html`, Geolocation 플러그인

## 결정 기록

| # | 항목 | 결정 | 비고 |
|---|------|------|------|
| W-1 | 우리 동네 가격 기준 | 최근 4주 평균, 직전 4주 대비 | 2026-12-03 결정, 0-1 |
| W-2 | 자치구 주소 | 경로에 로마자 슬러그 (`/mapo/...`, 서울 전체 `seoul`) | 기본값으로 정함 |
| W-3 | 시장 유형 탭 | 경로에 넣지 않고 클라이언트 전환 | 기본값으로 정함, 페이지 수 3배 방지 |
| W-4 | 품목군 | `item_groups` 테이블로 전 품목(약 115개)을 약 40개 군, 6개 분류로 묶음 | 기본값으로 정함, renewal-plan 3-11 후속 검토 항목을 반영 |
| W-5 | 품목군 아이콘 | 기존 SVG 4개(육류·달걀) + 나머지는 Fluent Emoji 플랫 SVG | 2026-12-03 사용자 결정, 이모지 글자는 쓰지 않음 |
| W-6 | 갱신 방식 | `revalidatePath("/", "layout")` 한 번으로 전체 무효화 | 기본값으로 정함 |
| W-7 | 위치 → 자치구 | 기기 안 경계 비교, 카카오 API 사용 안 함 | 기본값으로 정함, 키·외부 전송 없음 |
| W-8 | 함수 지역 | Vercel `sin1` (Neon `ap-southeast-1`과 같은 곳) | 기본값으로 정함 |

참고
- [Next.js revalidateTag / revalidatePath (16.x 문서)](https://nextjs.org/docs/app/getting-started/revalidating)
- [Vercel 함수 지역 설정](https://vercel.com/docs/functions/configuring-functions/region)
