# 서울물가 상세 선요청·정적 생성 비용 검토 (2027-01-01)

## 범위와 재현

- 개발 기준: `a01903c1` (성능·iOS 통합 PR #113), 별도 작업트리. 앱 소스의 production Next 16.5.0 빌드를 같은 Windows PC의 headless Chromium Pixel 7 viewport 및 CPU 4배 감속 조건에서 검증했다. Android 장치가 연결되지 않아 실제 Android WebView/iOS WKWebView 성능을 측정한 것은 아니다.
- **실제 Neon, 공공 데이터 수집 및 API를 호출하지 않았다.** 51개 품목군·97개 합성 품목, 26개 지역, 시장 유형 3개 및 12개월 가격 자료를 사용하는 테스트 전용 rows 어댑터로 SQL 결과를 생성했다. 실제 제품 route, App Router ISR, UI와 브라우저 navigation을 그대로 빌드·실행했다. 281개 정적 페이지 빌드 성공. SQL 실행 시간이 아니라 SSG가 부르는 쿼리 횟수와 클라이언트 네트워크를 측정했다.
- 홈 초기 진입 → 세로 스크롤 → 과일/채소 탭 → 검색 입력 → 첫 품목군 → 구별 가격 비교 동선으로, 클릭 전 Link prefetch 요청과 응답 본문 크기를 수집했다. 초기 비교용 빌드에서 cold 쿼리 로그를 먼저 확보했고 3개 지역 반복 계측은 그 뒤 일부 route가 warm 상태에서 수행했다. 수정 후 네트워크 측정은 새 빌드에서 시작한 cold 상태다. 클릭 시간은 비용 절감과 지연 사이의 tradeoff 파악용이며 동일 캐시 상태의 네트워크 지연 측정은 아니다.

## P1 — 다수 목록에서 사용하지 않을 상세까지 선요청

Next production의 자동 prefetch로 홈 탐색 과정에서 26개 품목군 URL을 방문하기 전에 요청한다. 구별 가격 비교는 화면에 보이는 여러 지역의 상세 페이지까지 요청한다. 구별 품목군 페이지는 첫 요청에 on-demand 정적 생성되므로 주간 캐시 무효화 직후 이런 선요청이 실제 DB 부하가 될 수 있다. 합성 어댑터에서 cold 품목군 상세 하나에 기준 주·카탈로그·지역·시장 유형·월별 가격·통계 6회 rows 호출을 직접 관찰했다.

신규 E2E는 제품의 링크/버튼/역할을 그대로 사용하고 상세 경로의 실제 `next-router-prefetch` 또는 `next-router-segment-prefetch` 요청을 검사한다. 기존 빌드에서 홈 26개 요청, 구별 비교 링크 2개, 구별 비교 후 17개 이상 실제 선요청으로 실패했다. 수정판은 홈 품목군/즐겨찾기·검색 결과·가격 동향, 품목별 구별 가격, 지역별 결과의 다수 링크에만 `prefetch={false}`를 적용한다. 링크 자체, 클라이언트 내비게이션, 실제 선택, 키보드/터치·뒤로 가기, 소수의 홈/설정 링크 선요청과 ISR 주간 갱신 규칙은 그대로다.

| 사용자 탐색 구간 | 기존 실제 사전 요청 (3개 지역) | 수정 |
|---|---:|---:|
| 홈 진입/스크롤/탭/검색 | 30회 / 26개 상세 경로, 응답 본문 81,675~81,742 B | 0 |
| 품목군의 구별 가격 링크 | 2회 / 1개 경로, 504 B | 0 |
| 구별 가격 비교 화면 | 17~24회 / 17~20개 경로, 응답 본문 51,232~55,899 B | 0 |
| Scroll 466px→위 25px | 441px, 문서 길이 1305px 고정 | 동일 |
| 세로 스크롤 rAF 간격 p95/최대 | 17/17ms | 17/17ms |

위 본문 크기는 Playwright request.sizes()의 responseBodySize 합이며 헤더·아이콘·공통 JavaScript는 제외했다. 수정 후 실제 처음 클릭할 때 상세 데이터 요청이 발생한다. 품목군 tap→heading 시간은 (기존 warm 492/469/451ms → 수정 cold 687/498/551ms)으로 즉시 이동을 위해 일부 데이터가 사전 계산되던 이점은 없어진다. 일대일 비교가 아닌 상한 후보이며 원격 DB 및 실제 모바일 네트워크 지연은 추후 측정이 필요하다. 네트워크/DB 비용 절감이 목적이고 이미 해결한 스크롤 jank를 더 개선했다는 주장은 하지 않는다.

## P1 — 구별 가격 제목 생성의 전체 통계 중복

`ItemDistrictsPage`의 metadata와 본문이 각각 `getItemByDistricts`를 호출해 26지역×3시장 통계 조회를 두 번 실행했다. 합성 실제 cold route 로그에서 `with w as` 통계 rows=78이 동일 생성 과정에 2회 나왔다. 소스에서 메타데이터는 아이템 이름만 사용한다. `getCatalogItem`을 공통 카탈로그 조회로 분리해 본문은 기존 통계를 한 번, 제목은 이미 요청 범위에 cache된 카탈로그에서만 읽는다. 동일 cold UI 클릭을 최종 빌드에서 실행한 로그에 통계 rows=78이 **1회**만 나타났다. 정상/없는 품목 처리, 언어별 제목, 25개 구+서울 전체 표시, API 조회 결과와 캐시 무효화는 유지했다. 실제 DB의 SQL 처리 시간/EXPLAIN은 아직 미검증이다.

## 보류한 작업

- 홈 세로 스크롤의 이전 이상은 재현되지 않았다. 목록 카테고리 swipe/search의 기존 E2E를 유지하고 추가 memo·가상화·일괄 grid 변경은 하지 않는다.
- 품목군별 몇 개의 아이템/월별 행과 26개 지역의 단순 filter/map 계산을 전체 캐시 구조로 바꿀 근거가 부족하다. iOS/Android 실기기 프레임과 원격 DB 통계/주간 갱신 후 첫 상세 응답 시간을 먼저 계측할 가치가 있다.
- 주간 수집기 UPDATE/UPSERT 비용, 다국어간 ISR 캐시 공유는 이번 측정으로 병목 확정되지 않았다. 실제 DB/collector와 비용에 영향을 주는 변경은 하지 않았다.

## 검증 및 재현 방법

- 신규 `navigation-prefetch.spec.ts` RED→PASS (최종 production build), 홈·품목·구별 비교 및 iOS 브리지 모의 사용자 시나리오 합계 28/28 PASS. 네이티브 iOS/Android E2E 자체는 별도 작업 범위. 실제 DB 모듈 복구 후 web/shared/db 타입 검사, 단위 테스트 45/45, FSD 검사도 통과했다.
- `apps/web/scripts/bench-catalog-navigation.mjs`는 loopback에만 접속하며 각 3개 지역에서 브라우저 요청·scroll·클릭 표본을 출력한다.
- 재현할 때는 **폐기 가능한 별도 작업트리**에서만 아래 합성 어댑터를 임시로 `apps/web/src/shared/api/db.ts`에 복사하여 빌드한다. 제품 DB 계층은 저장소에서 유지한다. 합성 결과는 실 가격이 아니며 배포하지 않는다.

```powershell
# repo root, disposable worktree only
pnpm install --offline --frozen-lockfile --filter @priceview/web...
Copy-Item apps/web/scripts/fixtures/synthetic-price-db.ts.txt apps/web/src/shared/api/db.ts
$env:DATABASE_URL='postgresql://unused:unused@127.0.0.1:1/synthetic'
$env:NEXT_TELEMETRY_DISABLED='1'
pnpm --filter @priceview/web build
$env:PV_BENCH_LOG='1'
pnpm --filter @priceview/web start -H 127.0.0.1 -p 3226
# 다른 터미널
node apps/web/scripts/bench-catalog-navigation.mjs http://127.0.0.1:3226
$env:PLAYWRIGHT_BASE_URL='http://127.0.0.1:3226'
pnpm --filter @priceview/web e2e home.spec.ts group.spec.ts districts.spec.ts navigation-prefetch.spec.ts ios-bridge.spec.ts --workers=2
# 서버 종료 후 격리 작업트리에서만 원상복구
git restore --source=HEAD -- apps/web/src/shared/api/db.ts
```

- 기존 코드 증거는 합성 서버의 동일 경로, 동일 fixture에서 prefetch 차단 이전 코드와 title-only 개선 이전의 쿼리 로그를 비교했다. 사용자 작업트리와 운영 DB, Android/iOS 빌드, master/릴리스 및 원격은 변경하지 않았다.

후속 시각 검증: [2027-01-01 visual regression review](2027-01-01-visual-regression-review.md). a01903c1 → 36305d7e 실제 source 비교에서 57/57 양쪽 흐름 및 399개 이미지 모두 통과했습니다. 원격 PR 시 동일 합성 조건의 true base/head 검사를 자동 실행합니다.
