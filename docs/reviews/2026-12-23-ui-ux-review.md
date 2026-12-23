# 서울물가 사용성·UI/UX 오류 리뷰 (2026-12-23)

**검토 기준:** `develop` [6d7cf100cfb8812379731f8950000d8c382ba99e](https://github.com/chansoo1280/priceView/tree/6d7cf100cfb8812379731f8950000d8c382ba99e). 원격 ref와 별도 복제한 소스 SHA를 대조했다. 공개 웹 `https://price-view.vercel.app`에서 2026-12-23 16:05~16:09 KST에 직접 조작·가시 DOM·캡처를 확인했다(Chromium 1363×936 CSS px, 본문 폭 480px). 당시 master(e46f10e)와 develop의 웹 소스 차이는 없었고 Android 버전 파일만 달랐다. 실제 배포 빌드 SHA는 확인하지 못했다.

**범위:** 재현된 이상 또는 코드/측정에서 명백한 표시·조작 문제만 남긴다. 취향에 따른 디자인 변경, 일반적인 개선 제안, 확인되지 않은 위치·오프라인·모바일 위험, 정상 동작 및 기능 추가는 제외했다. **6개 지적 + 원인 재확인 1개**이며, 기기/로컬 개발 SSR 실행은 미검증(Windows 연결 중단, 클라우드 헤드리스 Chromium 설치 403). 제품 코드, DB, 배포 및 운영 상태는 변경하지 않았다. 아래 파일은 기준 SHA의 `apps/web/src/` 상대 경로(별도 표기한 경로 제외)다.

### 추가 검증: 자동 회귀 테스트 실행 (2026-12-23 16:39~16:42 KST)

위 '미검증' 문구는 **최초 공개 웹 리뷰 당시의 실기기·실제 DB 기반 로컬 SSR** 범위다. 이후 같은 develop SHA의 별도 worktree에서 읽기 전용 합성 데이터 경계 하나만 바꾼 독립 Next.js production fixture(실제 앱 페이지·라우팅·컴포넌트·CSS·로컬 revalidate 경로)를 제작하고 Windows Headless Chromium(390×640px, ko-KR·KST)으로 실행했다. UX-01의 갱신 후 별도 브라우저 context는 390×844px이다. 실제 DB에 연결하거나 운영 캐시를 무효화하지 않았다.

- [실행 러너](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/run.mjs) · [Playwright 설정](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/playwright.config.ts) · [합성 읽기 데이터 경계](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/fixture-price-server.ts) · [실행 결과·실패별 증거](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/README.md) · [테스트 전용 Draft PR #99](https://github.com/chansoo1280/priceView/pull/99).
- 저장소 루트에서 `pnpm install --frozen-lockfile` 후 `pnpm --filter @priceview/web exec node ux-review-tests/run.mjs`로 실행. 개별 항목만 확인할 땐 뒤에 `--grep UX-01` 등 추가. 수정 전 신규 실패 assertion은 기대된 red이므로 suite exit 1을 숨기지 않는다. 실제 기기·실제 DB 운용 E2E는 여전히 미검증이다.
- TypeScript exit 0, webpack build 정적 페이지 173/173 성공. **기존 E2E 4/4 PASS**(홈·분류 탭·시장 설정 유지·검색 그룹 이동). **신규 13개 중 12 RED(expected-assertion 실패)·1 PASS (UX-02~06 5/6개 지적 실제 실패, UX-01 주차 전이 로컬 미재현)**. JSON 기준 retry/flaky/skipped=0, 각 실패의 실제 오류 1개. 실패별 스크린샷·error-context·trace는 `apps/web/test-results/ux-review/`에, JSON은 격리 fixture의 `red-report.json`에 남겼다.

| ID | 우선순위 | 확인 내용 |
| --- | --- | --- |
| UX-01 | P1 | 같은 지역·품목·시장인데 홈/상세/구별 화면 기준 주가 다름 |
| UX-02 | P1 | 홈 전체 시장 추천 클릭 시 저장된 다른 시장 가격으로 열림 |
| UX-03 | P2 | 상세·구별 등락 수치가 무엇에 대한 비교인지 표기하지 않음 |
| UX-04 | P2 | 검색한 개별 품목을 선택해도 그 품목을 식별할 수 없는 그룹 첫 화면으로 이동 |
| UX-05 | P2 | 분류의 짧은/빈 패널에 큰 공백, 숨은 분류 링크 접근성 노출 및 탭 키 제어 누락 |
| UX-06 | P2 | 일반 보조·강조 텍스트의 실제 색상 대비가 AA 기준 미달 |

## UX-01. 다른 기준 주의 가격 화면 혼재

**실제 재현(마포구·귤(제주산) 10개·itemId=11·전체 시장으로 조건 통일):** 홈 `/mapo` 추천 행→`/mapo/citrus`→상세에서 전체 탭 선택(기존 저장 시장은 대형마트)→해당 카드 구별 가격→뒤로→새로고침.

| 화면 | 최근 4주 표시 | 가격 | 비교 값 |
| --- | --- | ---: | --- |
| 홈 추천 | 11/23~12/20 | 4,694원 | 평소 30% 저렴 |
| 추천 클릭 상세(전체 선택 후) | 11/16~12/13 | 4,579원 | 평소 32% 저렴, 직전 4주 -18.2% |
| `/items/11/districts` 마포구 행(전체) | 11/23~12/20 | 4,694원 | 직전 4주 -10.3% |
| 뒤로 상세 복귀 | 11/16~12/13 | 4,579원 | 평소 32% 저렴 |
| 상세 새로고침 | 11/23~12/20 | 4,694원 | 평소 30% 저렴, 직전 4주 -10.3% |

후속 공개 GET `/api/basis` (HTTP 200, 07:08:57 UTC, age=0, REVALIDATED)는 `{"week":"2026-12-14","from":"2026-11-23","to":"2026-12-20"}`. `/api/home/mapo` (200, 07:09:02 UTC, age=0, REVALIDATED)와 `/api/groups/mapo/citrus` (200, 07:09:06 UTC, age=0, MISS)는 모두 ID 11 전체 시장 4,694원, usualPct=-30, pct=-10.3. `/api/items/11/districts` 후속 GET은 타임아웃이라 API 비교는 미확인, 위 화면 행은 직접 확인했다.

**영향:** 동일 조건인데 링크 이동으로 이전 주를 보여 준다. 새로고침 후 해소되었으며 기간 불일치의 직접 재현은 1회이다. 후속에는 아래 별도 빈 화면 현상도 관측되어 반복 재현으로 간주하지 않는다.

**근거:** `apps/web/app/(ko)/[gu]/page.tsx:4-10`, `apps/web/app/(ko)/[gu]/[group]/page.tsx:5-13` 정적 생성; `apps/web/app/api/revalidate/route.ts:5-21` 주간 전체 경로 무효화; `pages/home/ui/HomePage.tsx:36-42`, `pages/group/ui/GroupPage.tsx:31-50`, `pages/item-districts/ui/ItemDistrictsPage.tsx:31-40`, `entities/price/api/pages.ts:14-43,74-85` 화면별 조회. 어느 캐시·프리페치·클라우드 프록시 층에서 옛 데이터가 제공되었는지는 미확정이다. DB 집계 오류라고 단정하지 않는다.

**조치·검증:** 같은 탭에서 기준 주 A→B 교체, 프리페치 링크/뒤로/새로고침 경로를 fixture 및 실제 기기로 재현하여 원인을 먼저 확인. 동일 항목의 기준 주가 다르게 표시되는 현상 제거. 정적 CDN을 전부 포기하는 방식은 금지.

**[회귀 테스트 — PASS 1개, 운영 현상 로컬 미재현]** [UX-01 주간 A→B 갱신 후 같은 품목과 시장의 홈·상세·구별 가격은 같은 기간과 금액이다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L181-L229). 

- **방식:** 초기 합성 데이터 A(11/16~12/13, 4,579원)로 실제 로컬 `/mapo`에서 추천 클릭→`/mapo/citrus` 상세→`/items/11/districts`까지 탐색하여 캐시를 만들었다. 모든 조회가 읽는 단일 데이터 파일을 B로 교체하고 **원본 Next의 로컬 `POST /api/revalidate`** 호출(HTTP 성공, revalidated=true). 390×844px 새 Chromium context에서 B 홈이 표시되었음을 확인한 후 사용자가 누르는 링크 그대로 상세→구별 가격을 열었다. 경로별 오래된 값을 강제로 반환하는 mock은 쓰지 않았다.
- **기대:** 마포구·제주산 귤 10개·전체 시장의 홈/상세/구별 가격이 모두 B(11/23~12/20, 4,694원)로 일치한다.
- **실제:** 세 화면 모두 B 기간·4,694원으로 일치, **PASS**. 공개 배포 1회 혼재 현상은 이 운영과 유사한 로컬 주차 전이에서는 미재현이다. 배포/RSC/캐시·프리페치/클라우드 환경 중 실제 원인은 아직 미확정이며 이 PASS를 운영 오류 해결로 간주하지 않는다.

## UX-02. 홈 추천 가격과 클릭 후 시장 범위가 일치하지 않음

**실제 재현:** 감자·고구마 상세에서 대형마트 선택→홈 이동→'지금 싼 품목' 제주산 귤 10개 행 클릭. 홈의 4,694원·30% 저렴 추천 가격에는 시장 표시가 없고, 상세는 대형마트 탭이 자동 선택(해당 관측 상세는 이전 기준 주였으므로 가격 수치 비교 자체는 UX-01에 별도 기록). 같은 최신 주 API에서도 전체 4,694원, 전통시장 4,793원, 대형마트 4,323원이며 대형마트 usualPct=null이었다. 시장별 값 차이는 정상이다. 문제는 **홈의 어느 시장 가격을 눌렀는지 표시되지 않고 다른 시장의 상세가 열리는 문맥 불일치**다.

**근거:** `entities/price/api/pages.ts:15-22` 홈은 전체 시장(`market_type_id is null`)만 조회, `pages/home/ui/HomePage.tsx:65-77` 시장 범위 문구 없음, `pages/home/ui/MoversList.tsx:18-25` 그룹 경로만 이동. `features/market-type-select/model/useMarketType.ts:5-9`, `pages/group/ui/GroupView.tsx:12-35` 저장 시장 복구는 기존 스펙의 정상 동작이다.

**조치·검증:** 홈 추천에 '전체 시장 기준'을 명확히 표시하고 숫자가 연결되는 상세에서는 클릭한 범위를 구별해 보여 준다. 시장 선택 기억 자체를 없애지는 않는다. 이전 대형마트 선택 상태에서 홈의 전체 추천→상세→구별 비교를 열어 품목·시장·금액이 명시되는지 확인. 일반 품목군 타일로 진입할 때는 저장 설정 보존.

**[회귀 테스트 — RED 1개]** [UX-02 홈의 전체 추천 가격을 클릭하면 같은 시장 범위와 금액을 확인할 수 있다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L16-L37).

- **방식:** 390×640px 실제 로컬 `/mapo/potato`에서 대형마트 탭 클릭→'홈으로'→`/mapo`의 제주산 귤 추천 가격 확인→추천 행 클릭으로 `/mapo/citrus` 진입. 상세 실제 선택 탭·카드 텍스트와 클릭 전 홈의 시장 범위 안내 유무를 읽었다.
- **기대:** 추천에서 동일 전체 시장·4,579원으로 연결되거나 홈에 전체 시장 기준이 명확하게 표시된다(시장 선택 기억 자체를 무조건 없애도록 특정 수정 방식 강제하지 않음).
- **실제:** 홈 4,579원, 상세 대형마트 4,208원, 홈 시장 범위 표시=false. 기대 조건 false로 **RED**. 테스트에 쓰인 가격은 동일한 A 기준의 합성 수치이며 운영 화면의 가격과 섞지 않는다.

## UX-03. 등락 숫자의 비교 대상이 상세·구별 화면에 없음

**실제:** `/mapo/potato` 호박고구마 1kg 가격 5,964원, ▲ +74원 (+1.3%), 평소보다 2% 저렴, 작년보다 +5%가 함께 표시된다. 상단 날짜는 '최근 4주(11/23~12/20) 평균'이지만 첫 번째 +1.3%의 기준이 **직전 4주 대비**라는 표기가 없다. 구별 `/items/11/districts`에는 '최근 4주 평균 · 낮은 가격 순'만 있어 우측 %의 비교 기준도 알 수 없다. 상승 중인데 평소보다 싸다는 숫자 자체는 정상이며 비교 기준이 누락된 것이 문제다.

**근거:** `pages/group/ui/GroupView.tsx:19-23`, `pages/item-districts/ui/DistrictPriceList.tsx:43-56`, `entities/price/ui/Change.tsx:9-25`는 직전 4주 등락 수치만 표현; 실제 산식은 `entities/price/api/stats.ts:23-41`. 홈 화면은 `HomePage.tsx:65-70`에 이미 '직전 4주 대비'를 표시한다.

**조치·검증:** 상세와 구별 가격에도 등락의 비교 기준을 명시. 상승+평소 저렴/하락+평소 비쌈 fixture에서 모두 오해 없이 읽히는지 확인. 계산 로직/차트 구성은 변경 불필요.

**[회귀 테스트 — RED 2개]** 390×640px 실제 local production fixture에서 아래 두 경로를 별도로 열고 날짜와 등락 값이 렌더된 것을 먼저 확인 후 `main`의 비교 기준 문구를 검증했다.

| 테스트 | 방식 및 기대 | 실제 |
| --- | --- | --- |
| [UX-03 상세의 등락에 직전 4주 기준이 화면에 보인다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L39-L45) | `/mapo/potato` 호박고구마의 +1.3%, 평소 2% 저렴 및 A의 최근 4주 날짜 확인→'직전 4주 대비' 문구 존재 | 표시 기준은 A의 최근 4주만 존재, 등락의 직전 4주 기준 문구 없음 → **RED** |
| [UX-03 구별 비교 목록의 등락 열에 직전 4주 기준이 보인다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L47-L53) | `/items/11/districts` 제주산 귤·-10.3%·A 날짜 확인→목록의 '직전 4주 대비' 문구 존재 | '최근 4주 평균 · 낮은 가격 순'만 존재, 비교 기준 누락 → **RED** |

## UX-04. 개별 품목 검색 결과가 정확한 품목으로 연결되지 않음

**실제:** 홈 검색에 '고구마' 입력 시 감자 100g이 첫 결과이고 밤고구마·호박고구마 순으로 나온다. 세 링크는 모두 `/mapo/potato`. 호박고구마를 클릭해도 스크롤 Y=0, 감자 카드 y=188, 밤고구마 y=372, 호박고구마 y=556(각 높이 164px). 별도의 대상 표시/초점 이동이 없다. 사용자가 특정 품목을 선택했는데 다른 품목부터 다시 찾아야 한다. 검색 ArrowDown을 눌러도 input 포커스 그대로·결과 선택 없음, 제목을 클릭해도 드롭다운이 닫히지 않았다. Escape로 닫는 동작은 정상이다.

**근거:** `pages/home/model/priceSearch.ts:22-28` 그룹명 포함 매칭과 카탈로그 순서, `pages/home/ui/PriceSearchInput.tsx:35-68` 개별 ID가 있어도 URL에 그룹 슬러그만 전달하고 실제 입력에 확장된 listbox를 표시(방향키 활성 옵션/외부 닫기 처리 없음). `pages/home/ui/MoversList.tsx:18-25`도 개별 추천 품목 ID가 경로에서 사라진다. 그룹 페이지를 사용하는 설계는 유지할 수 있다.

**조치·검증:** 품목명 직접 일치를 관련 그룹명 일치보다 우선하고 개별 결과 클릭 시 같은 그룹 내 해당 품목만 표시·초점/스크롤 등으로 식별할 수 있게 한다. 검색 결과 닫기·키보드 조작을 실제 링크/목록 의미에 맞게 처리. 기존 `apps/web/e2e/proposals.spec.ts:13-29`의 그룹 URL 검증에 실제 선택 ID 대상 여부를 추가(호박·밤고구마 구분).

**[회귀 테스트 — RED 4개]** 390×640px Chromium으로 실제 local `/mapo` 검색창과 검색 팝오버를 다룬 후 해당 링크로 그룹 상세에 진입하였다.

| 테스트 | 방식 및 기대 | 실제 |
| --- | --- | --- |
| [UX-04 직접 품목명 검색 일치가 그룹만 일치하는 감자보다 우선한다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L55-L63) | '고구마' 입력, 결과 3개 실제 렌더 확인→첫 링크가 품목명이 직접 일치하는 고구마 | 첫 결과 '감자 100g감자·고구마' → **RED** |
| [UX-04 개별 검색 결과를 클릭하면 선택한 호박고구마를 다시 스크롤하며 찾을 필요가 없다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L65-L77) | 호박고구마 링크 클릭, `/mapo/potato`와 대상 카드 존재 확인→선택 카드 80% 이상 뷰포트 안 | 대상 카드 y=555.53~719.30, scrollY=0, 가시 비율 0.51579 < 0.8 → **RED** |
| [UX-04 검색 팝오버 외부 클릭이 검색 결과를 닫는다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L79-L87) | 검색으로 listbox 표시 확인→홈 제목 클릭→listbox 닫힘 | 계속 visible → **RED** |
| [UX-04 검색 결과의 방향키 탐색이 실제 결과 선택 또는 포커스로 이어진다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L89-L101) | 결과 노출→검색 입력에서 ArrowDown→활성 결과 ID 또는 실제 목록 포커스 확인 | 활성 결과/목록 포커스=false → **RED** |

## UX-05. 분류 패널의 빈 공간 및 선택과 다른 접근성 트리

**실제:** 홈 본문 480px에서 채소 12개, 생활용품 3개, 빈 즐겨찾기를 포함한 모든 패널 높이가 1013px. 생활용품 마지막 타일 끝은 패널 시작+328px이므로 뒤에 약 **685px의 빈 공간**이 남는다. 빈 즐겨찾기 역시 안내 한 줄뿐인 1013px 영역. 홈 문서 높이는 1702px. 선택 탭이 채소인데 오른쪽 화면 밖 과일/육류/수산 등 링크가 접근성 트리에 전부 노출된다. 탭 ArrowRight 후 active/focus는 모두 채소에 그대로, 모든 탭 tabindex=0이고 aria-controls 없음.

**근거:** `pages/home/ui/CategoryBrowser.tsx:107-165` 횡 스크롤 flex 안에 모든 리스트가 함께 렌더되고 기본 교차축 stretch, 활성 탭만 표시하고 패널 접근성/비활성 포커스 차단 없음. `features/app-intro/ui/IntroCards.tsx:109-115` 온보딩의 비활성 카드 inert 처리처럼 같은 의미의 선택 모델을 구현할 수 있다.

**조치·검증:** 선택 패널의 콘텐츠 양에 맞는 문서 높이, 비선택 패널의 focus/읽기 대상 제외, 탭-패널 연결 및 키보드 탐색을 보장. 스와이프/기존 탭 반응성은 유지. 콘텐츠 0·3·12개, 키보드 / 스크린리더 / 터치로 확인.

**[회귀 테스트 — RED 3개]** 390×640px Chromium의 실제 local `/mapo` 분류 UI(합성 채소 12개·생활용품 3개)를 이용했다. 테스트는 생성된 DOM geometry, 접근 가능 role, 실제 키보드 이벤트 결과를 직접 읽었다.

| 테스트 | 방식 및 기대 | 실제 |
| --- | --- | --- |
| [UX-05 짧은 생활용품 패널 끝에 다른 탭 높이만큼 빈 공간이 남지 않는다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L103-L118) | 생활용품 탭 클릭, 선택·타일 3개 확인→패널 끝-마지막 링크 하단으로 공백 측정. 실제 padding+80px 이내(보수적 허용) | 패널 1013.125px, 공백 684.75px, padding 40px, 상한 120px 초과 → **RED** |
| [UX-05 비선택 분류 링크는 접근성 탐색 대상에서 제외된다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L120-L127) | 채소 선택 상태·활성 패널 링크 확인→비선택 과일의 접근 가능한 '귤·오렌지' 링크 role 수 0 | 1개 노출 → **RED** |
| [UX-05 채소 탭에서 오른쪽 방향키를 누르면 다음 탭 과일로 포커스 또는 선택이 이동한다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L129-L138) | 선택 채소 탭에 실제 ArrowRight 입력→과일 탭으로 포커스 또는 선택 이동 | focused=false, selected=false → **RED** |

## UX-06. 작은 일반 텍스트의 명암 대비 부족

실제 홈에서 날짜·보조 데이터 및 빨간 등락 수치가 회색 바탕에 표시된다. 해당 글자는 13~15px(큰 글자 예외가 아니다). `apps/web/app/globals.css:8-39`의 현재 테마 토큰으로 표준 상대휘도를 계산하면 다음과 같다.

| 텍스트 / 배경 | 대비율 |
| --- | ---: |
| muted #7a7a7a / page #e4e6e9 | 3.43:1 |
| muted / surface #ecedef | 3.66:1 |
| muted / white #ffffff | 4.29:1 |
| up #f12222 / page | 3.36:1 |
| up / white | 4.21:1 |
| down #2259f1 / page | 4.46:1 |

[W3C WCAG 2.2 SC 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)의 일반 텍스트 대비 4.5:1 미달이며, 이 수치들은 디자인 선호가 아니라 계산으로 확인한 가독성 문제다. 전체 접근성 인증 결과는 아니다. 사용 예: `pages/home/ui/HomePage.tsx:65-72`, `MoversList.tsx:22-25`, `entities/price/ui/Change.tsx:15-25`. 

**조치·검증:** 기존 색상 계열·상승/하락 부호는 유지하고 해당 텍스트 대비만 수정. 실제 배경과의 대비를 다시 계산 및 화면 검증. 색상의 전면 재설계는 필요 없다.

**[회귀 테스트 — RED 2개]** 390×640px Chromium의 실제 local `/mapo`에서 두 텍스트의 `getComputedStyle` 실제 전경·글자 크기와 조상 배경색 합성 결과를 읽었다. 상대휘도 대비를 계산하여 일반 텍스트 WCAG AA 4.5:1 이상으로 검증하였다. 테마 소스의 색 지정만 문자열로 검사한 테스트가 아니다.

| 테스트 | 방식 및 기대 | 실제 |
| --- | --- | --- |
| [UX-06 홈 기준 기간의 실제 표시 텍스트 대비는 일반 문자 4.5:1 이상이다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L163-L170) | 실제 13px 기준 기간 라벨, 대비 ≥4.5 | rgb(122,122,122) / rgb(236,237,239), **3.664215132091104 < 4.5 → RED** |
| [UX-06 홈 비쌈 퍼센트의 실제 표시 텍스트 대비는 일반 문자 4.5:1 이상이다](https://github.com/chansoo1280/priceView/blob/75029dbeb32070fe195d1eaeb9717afa89f4b6c8/apps/web/ux-review-tests/review.spec.ts#L172-L179) | 실제 15px 비쌈 퍼센트 라벨, 대비 ≥4.5 | rgb(241,34,34) / rgb(228,230,233), **3.3641716253955964 < 4.5 → RED** |

## 원인 확인용 기록 (결함 건수에 포함하지 않음)

위 UX-01 뒤로 복귀·재이동을 다시 시도할 때 클라우드 브라우저에서 홈→귤 상세 `/mapo/citrus`, 홈→감자 상세 `/mapo/potato` 두 경로 모두 URL이 바뀌었으나 `document.readyState=complete`, 가시 body 텍스트 없음, heading 대기 10초 초과. 첫 사례의 브라우저 진단은 문서 HTTP 200/실패 요청 없음, 새로고침 1회로 정상 화면 복구. 첫 이동은 두 경로 모두 정상인 적이 있었다. 클라우드 환경 특유의 문제일 가능성이 있어 제품 결함으로 확정하지 않는다. 로컬 develop 및 Android에서 동일 동선의 재현 여부를 먼저 확인한다.

**[회귀 테스트 — 미작성]** 공개 사이트의 클라우드 브라우저에서 관측한 빈 화면은 원인 확정 및 재현 조건 확보 전이므로 의도적으로 실패시키는 테스트를 만들지 않았다. 로컬 fixture의 UX-01 주차 전이 및 기존 4개 E2E는 정상 통과했으나 이는 빈 화면 해결을 의미하지 않는다. 실제 환경에서 동일 조건을 재현할 수 있을 때만 별도 회귀 검증을 설계한다. 따라서 위 신규 13개 및 RED 12개 건수에 포함하지 않는다.

## 완료 검증 범위

위 6개 항목 각각을 실제 개발 브랜치 fixture와 브라우저에서 재현 후 수정 전·후 비교한다. 변경하지 않은 정상 UI/UX를 개편하지 않는다. 모바일·실기기에서 별도 재확인하고, 원인 확인용 기록은 재현될 때만 수정 범위에 편입한다. 이 문서는 리뷰이며 실제 수정이나 병합을 뜻하지 않는다.
