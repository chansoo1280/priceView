# 서울물가 코드 리팩토링 리뷰 — 실제 문제만

- 작성·재검토: 2026-12-23
- 기준: [develop @ 6d7cf100cfb8812379731f8950000d8c382ba99e](https://github.com/chansoo1280/priceView/tree/6d7cf100cfb8812379731f8950000d8c382ba99e). 원격 ls-remote 확인. 아래 파일/행은 해당 커밋 기준.
- 범위: 커밋 트리 446개 전수 인벤토리 → 자체 코드·설정·SQL·테스트 등 283개와 업무/개발 문서 35개, 합계 318개 본문 읽기 및 정적 스캔(20,212줄 레코드, 빈 줄/끝 개행 포함). 그중 수집기 호출·저장/검증 경계, 가격 계산·조회 및 캐시, FSD UI/state, Android bridge/build/policy, 테스트/CI 파일은 핵심 경로와 관련 스펙을 상세 대조했다. 모든 입력/실행 경로의 기기·DB 전수 테스트를 했다는 의미는 아니다.
- 제외 128개: 이미지·아이콘 104, 외부/생성 Gradle wrapper·Capacitor 구성 5, 생성 Drizzle snapshot 9(SQL 마이그레이션 및 journal은 포함), lock 1, 원자료 GeoJSON 1(좌표 소비 코드·테스트는 포함), 라이선스/ignore/placeholder 8. 커뮤니티 정책·등록정보 문서도 본문 스캔했으나 제품 코드 리팩토링 기준에서 제외.
- 문서 대조: README/CONTRIBUTING, apps/web/AGENTS, 앱/E2E 안내, 기존 [12/03 리팩토링](../refactoring-report.md), [FSD 규칙](../architecture/fsd-layers.md), 리뉴얼·웹·Android 및 UX 계획/리뷰/버그 기록, collector 계획·태스크와 스펙 001·002·003(운영 절차 포함)·005·006·007·008. 완료된 이전 리팩토링은 되풀이하지 않았다.
- 수정: 이 리뷰 문서만. 실제 구현, DB 수집/삭제/마이그레이션, 배포, 운영 변경 없음.

## 결론

**현재 앱 전체 구조는 재편성할 필요가 없다.** 원본→집계→정적 조회와 FSD, Android 원격 웹 설계는 유지한다. 실제 잘못된 동작을 메모리에서 재현했거나, 명시 스펙과 실행 경로가 불일치하거나, 쓰이는 상태와 중복된 상태가 확실히 어긋나는 8개만 남겼다. 앱 업데이트·다국어·위치/뒤로가기 코드 분할, API generator·새 상태관리·폴더 재배치는 문제 근거가 부족해 제외했다.

| ID | 우선 | 실제 발견 | 근거 수준 |
| --- | --- | --- | --- |
| 01 | P1 | dry-run 옵션을 전달해도 일부 관리 명령에서 DB 쓰기 실행 경로 | 소스/명시 계약 위반 |
| 02 | P1 | 배치 성공과 전체 수집 종료 성공 혼용, 후반 실패 이력 누락 | 소스 제어 흐름 |
| 03 | P1 | 이력 비교 범위(scope) 없이 수집량 비교, 같은 날 여러 수집 합산 | 소스/스펙 위반 |
| 04 | P1 | telemetry 두 구현의 실행 결과 단절, 실제 기록 카운터 일부 미설정 | 소스/스펙 위반 |
| 05 | P1 | 1단계 검증 실패 처리·3단계 집계 범위 검사가 명세와 불일치 | 소스/스펙 위반 |
| 06 | P1 | 잘못된 HTML 엔티티 예외 / DB integer 범위 초과 가격의 정제 통과 | **기준 원문 순수 함수 실행 재현** |
| 07 | P1 | 기준 주 80% 판단 시 정확하지 않은 중앙값 | **기준 원문 순수 함수 실행 재현** |
| 08 | P2 | 홈 검색 훅의 debounced 결과와 입력 화면의 즉시 결과를 이중 계산 | 소스 데이터 흐름 |

P1은 먼저 처리할 실질 문제, P2는 작은 중복/상태 혼동. 정적 발견을 운영에서 실제 장애 발생으로 단정하지 않는다.

## 1. 수집·DB

### 01. dry-run이 모든 데이터 명령에서 무쓰기 계약을 지키지 않음

- 근거: jobs/collector/src/cli.ts:23-27,69-83는 공통 dry-run 옵션을 선언하고 데이터 명령에 쓰기 없음이라고 설명. 99-107의 withDb는 무쓰기를 처리하고 369-370의 aggregate는 dry-run을 거부한다. 그러나 379-386의 prune 분기는 검사 없이 연결하여 110-118의 prune을 실행 → aggregate.ts:67-76의 DELETE. 399-402의 validate 분기도 옵션을 확인하지 않고 270-317의 import_runs telemetry UPDATE로 이어진다.
- 관련 스펙: docs/specs/collector-observability/specification.md FR-03, NFR-04 dry-run은 콘솔 출력, DB 무쓰기. validate는 재검증 기록 기능이므로 dry-run을 지원하지 않는다면 명시적으로 거부해야 한다.
- 영향: 사용자가 미리보기로 실행하려는 관리 명령이 실제 DB를 바꿀 수 있는 코드 경로. 운영 명령 실행이나 DB 접근은 하지 않았다.
- 수정: 옵션/명령별 지원 여부를 연결 전에 한 곳에서 결정하고 모든 쓰기 명령을 공통 guard로 보호. 지원하지 않으면 명확한 오류와 종료코드. 기존 보존기간/삭제 정책은 변경하지 않는다.
- 검증: 의존성 spy 또는 격리 DB로 모든 dry-run 명령의 DB 연결/INSERT/UPDATE/DELETE 0, 지원하지 않는 조합은 연결 전에 실패; 실제 weekly/import-csv 정상 동작 보존. 운영 DB에서 재현 금지.

### 02. 전체 수집 실행 상태가 배치 종료 기록에 의존

- 근거: jobs/collector/src/pipeline.ts:140-168 storeBatch가 저장 직후 finishRun 호출. load/store.ts:23-32은 각 배치 status=succeeded, :41-55는 전체 수집 후 상태 재기록. cli.ts:170-187의 catch는 fetch/clean/store 루프까지만 포함하고 191-237의 history 조회, Phase2, finish(집계/정리/Phase3), finishCollection에서 예외가 발생하면 같은 전체 실패 종료 경계를 거치지 않는다. validate.ts:345-354는 succeeded/completed_with_warnings를 과거 이력으로 읽는다.
- 영향: 주간 workflow는 실패했지만 이미 성공 상태가 된 배치가 이후 정상 이력 계산에 들어갈 수 있다. 정상 상태/집계 반영 여부와 수집 실패 원인을 구분하기 어렵다.
- 수정: cli.ts가 fetch→store→validate→aggregate/prune→finalize 한 실행 단위를 책임지는 handler로 위임, 배치 성공과 전체 성공/경고/실패 최종 기록의 의미를 분리. 전체 기록 갱신 오류도 확인. 현 DB schema에서 표현 가능한지 먼저 결정, 새 필드 필요 시 호환 명세 별도 PR.
- 검증: 가짜 입력과 격리 PG에서 Phase2 조회/집계/정리/완료기록 단계별 실패 주입, 실제 남은 raw·이력·집계 상태를 각각 확인. 기존 정책(차단된 raw 보존, 차단 시 집계·정리·사이트 revalidate 건너뜀, CPI 실패만으로 weekly 실패 처리 안 함) 유지.

### 03. 비교 가능한 수집만 비교하도록 한 scope 계약 누락

- 기준 스펙: collector-observability FR-05, FR-07, §13 C2(종류, 대상 자치구/기간·요청 범위가 같은 이력, 최소 3회만 비교).
- 근거: cli.ts:69-79,161-163,210-211은 --district 및 --weeks 사용 가능, loadHistory에는 kind/beforeId만 전달. validate.ts:345-362 SQL은 종류/이전 ID/status/1년 제한만 있고 KST 일자로 합산한다. 같은 날 다른 범위의 실행도 하나의 collection으로 묶인다. cli.ts:274-304 수동 재검증 역시 대상일+kind로 조회하므로 지정 run-id가 동일일의 다른 collection과 섞일 수 있다. .github/workflows/collect-weekly.yml:10-20은 스케줄 외 수동 실행 지원.
- 영향: 전체 서울 정상 수집과 특정 구/기간 수집이 합쳐지거나 비교되어 total_drop의 오판 가능. 정확한 동일일 run-id 재검증도 불명확하다. 운영에서 이런 조합 실행 여부까지 조회하지는 않았다.
- 수정: collection 식별자·요청한 구 집합·기간창과 kind를 실행 문맥에 명시. 반복 weekly의 기간창 동등성 정의를 스펙에서 확정하고, 비교 범위 필터/수동 재검증의 실제 실행 단위 공유. 과거 이력 범위가 불명확하면 비교에서 제외하고 insufficient_history로 기록; 조용히 기존 데이터를 다시 해석하지 않는다.
- 검증: 하루 2회, 자정 경계, 일부 구/다른 weeks, 동일 범위 3회 미만/이상, 실패한 배치 포함 실행. 지정 run-id가 해당 한 실행만 재검증하며 total_drop 계산이 비교 가능한 이력에만 의존.

### 04. telemetry 구성과 실제 기록이 연결되지 않음

- 관련 기준: collector-observability FR-01~03, FR-11, FR-13~14(단계별 실제 시작/소요/카운터, 요청 로그 및 5종 합계).
- 근거: jobs/collector/src/telemetry.ts:89-233(모듈 전역)와 261-335(별도 context)가 사실상 같은 계측을 중복. pipeline.ts:61-107, load/resolve.ts:55-75에서 각각 context를 만들고 종료하나 결과가 실제 CLI 저장 payload로 전달되지 않는다. cli.ts:214-225는 별도 직접 조립. git grep로 확인한 실제 API 카운터 증가 호출은 sources/api.ts:88,109 requests/retries 뿐. 53-67의 http_status/latency_ms/rows_returned/total_count는 undefined로 구성, telemetry.ts:227-233은 duration 0 및 호출 시점 시작/끝. 정제/매핑 카운터 일부는 기록에서 사라지는 구조다.
- 수정: 실행별 recorder 하나의 실제 출력과 저장 JSON 계약을 연결. 기존 reader 키/이전 값 결측 호환 유지. 사용하지 않는 모듈/컨텍스트 계측 경로 제거. API 상태/실제 시간/행 수/시도 단위는 명시하고, 레거시 count 정의 변경은 별도 표시.
- 검증: fake clock·fetch 2배치/재시도/오류/정상/연속 수집에서 실제 콘솔 JSON과 저장 payload 비교, 누락/중복/상태 누수 없음. dry-run 기록은 콘솔만. 인증값이나 요청 URL, 전체 응답 원문을 새 로그에 남기지 않는다.

### 05. 검증기가 명시한 실행 범위와 실제 저장·집계 검사 불일치

- 근거: collector-observability FR-04/FR-10은 fatal Phase1 실패 배치 무쓰기, 나머지 배치는 진행(duplicate_conflict 자체는 비치명). pipeline.ts:93은 Phase1 결과를 계산하지만 133-168 storeBatch는 실패 여부를 판단하지 않음. cli.ts:171-176도 항상 storeBatch 호출. cleanRow가 정상적으로 거절한 입력은 따로 보관하므로 모든 reject를 fatal로 변경해서는 안 된다.
- FR-06은 이번 집계 후 예상 기간의 주/월 집계 건수 검사. validate.ts:380-423은 인자 runId를 사용하지 않고 전체 월 집계 count/최근 12개월 평균 sample만 확인. 과거 월 집계가 남아있으면 현재 범위의 주/월 행이 빠져도 확인하지 못하는 경로. 
- 수정: Phase1에서 실제 필요한 rows와 비치명/fatal 결과를 구분(지금처럼 pipeline.ts:93이 사용하지 않는 dummy Report를 채우지 않음). 저장 진입점에서 fatal 실패를 통제. Phase3는 재계산한 대상 기간·scope를 받아 실제 해당 주/월을 검사하도록 작은 조회/검증 경계 설정. 현행 2단계 차단 조건 2종과 3단계 경고 정책은 유지.
- 검증: 이상 입력 주입(일반 reject/비치명 conflict/fatal 실패 구분), 실패한 배치 write 0, 나머지 정상 진행, 과거 정상 집계 유지+현재 주/월 누락 fixture에서 3단계 경고 발생. 월/주 단일 트랜잭션, 원본 없는 과거 집계의 보존(15/18/36개월)을 검증.

### 06. 정제 입력 유효성 경계와 DB 저장 제약 불일치

- 근거: jobs/collector/src/clean/normalize.ts:6-19의 decodeEntities는 finite만 검사한 뒤 String.fromCodePoint 호출. 50-55 parsePrice는 positive safe integer만 검사. packages/db/src/schema.ts:213에서 prices.price는 PostgreSQL integer, 229 양수 제약. clean/clean.ts:35-50에서 normalize/price 사용, 예외는 cleanRow의 reject 결과로 변환되지 않는다.
- **실제 실행**: 기준 git 객체의 TypeScript 원문을 Node 24의 stripTypeScriptTypes로 메모리 변환해 직접 함수 호출(파일·DB 변경 없음). decodeEntities('&#1114112;') 및 16진 동등 입력은 RangeError. parsePrice('2147483647')=2147483647, parsePrice('2147483648')=2147483648, parsePrice('999999999999')=999999999999. 뒤 두 값은 DB 32비트 정수 타입의 최대값 초과. 실제 INSERT는 실행하지 않았다. 
- 영향: 잘못된 원본 엔티티는 정제 과정에서 예외로 전체 수집을 멈출 수 있고 범위 초과 가격은 저장 단계에서 거절될 수 있음. 반환 성공/실제 저장 가능 여부가 불일치.
- 수정: 유효한 Unicode codepoint 범위를 확인하고 손상 값 처리 방식(보존 후 정제 거절/명시 규칙)을 고정. price 정제 범위를 DB 스키마와 맞추거나 업무상 원하는 상한 규정을 한 곳에 둔다. DB 타입 확대부터 하지 않는다.
- 검증: 정상·이중 이스케이프 엔티티, 범위 초과·잘못된 entity, 32비트 상한 경계의 fixture로 reject 처리 및 이후 정상 행 진행. 운영 자료는 사용하지 않는다.

## 2. 웹 가격·UI

### 07. 기준 주 계산이 중앙값의 의미와 다름

- 스펙 docs/web-plan.md:123-124는 직전 4주 행 수 중앙값의 80% 이상인 가장 최근 주를 선택. apps/web/src/entities/price/model/compute.ts:29-44은 정렬 후 before[Math.floor(before.length / 2)]를 사용하여 짝수 개일 때 위 중앙값을 취한다. collector/src/validate.ts:182-192의 rollingMedian은 짝수 개 중간 두 값의 평균을 정확히 사용하므로 중앙값의 두 구현도 일치하지 않는다.
- **실제 실행**: 기준 git 원문의 compute.ts와 의존하는 실제 dates/districts/rules 모듈을 Node에서 메모리 변환/호출, 행 수 [130, 100, 100, 200, 200, 100]의 주별 입력(최신 12/14)에서 정확한 직전 4주 중앙값 150, 문턱 120 → 최신 주 130은 선택 가능해야 함. 실제 pickBasis 결과는 11/23 주(11/02~11/29 기간)로 더 오래된 주를 선택했다. fixture 재현이며 이 값이 현재 운영 데이터에서 발생했다는 의미는 아니다.
- 수정: 동일한 중앙값 정의를 재사용(도메인을 모르는 작은 순수 함수), 짝수·홀수 fixture 및 80% 경계 추가. 변경 전후 가격/기간 비교 후 반영. 보합, 표본 수 가중평균, 평소 월 평균, 원화 반올림/미조사 null 유지.
- **관련 별도 현상(원인 미확정)**: 독립 사용성 점검에서 최신 기준 홈에서 이전 기준 상세가 표시되는 탐색 문제가 관찰되었다고 전달받았다. 위 중앙값 오류와 동일한 문제라고 단정하지 않는다. apps/web/src/entities/price/api/catalog.ts:50-68, stats.ts:13-22, http.ts:34-77에서 각각 basis 조회, HomePage.tsx:36-41와 GroupPage.tsx:31-49의 데이터/기간 별도 조회, CategoryBrowser.tsx:159 및 MoversList.tsx:18-27의 Link, DistrictPicker.tsx:37의 router.push, app/api/revalidate/route.ts:20의 전체 layout 무효화 경계가 관련된다. 격리 DB로 week A 페이지/미리 탐색 → week B 집계/revalidate → 열린 session의 Link/push/back 및 새 탭/hard reload 비교. HTML/RSC/API basis와 가격, 응답 캐시 헤더·생성 로그를 비교해 서버·클라이언트 중 오류 계층을 확인한 뒤 그곳만 변경한다. 주간 캐시/POOL max 3을 지키며 무조건 캐시 제거·매 방문 DB 조회·강제 새로고침을 적용하지 않는다. UX 재현 보고 자체는 별도 사용성 리뷰 소관.

### 08. 홈 검색 결과 계산과 busy 상태가 다른 출처

- 근거: apps/web/src/pages/home/model/usePriceSearch.ts:15-32이 query·debouncedQuery·isSearching을 관리해 searchItems로 filteredItems를 계산한다. ui/PriceSearchSection.tsx:19-28은 그 결과를 prop으로 전달. 그러나 ui/PriceSearchInput.tsx:20-31에서 filteredItems를 받아놓고 사용하지 않으며 현재 query로 searchItems를 다시 계산하여 hits를 반환(52-67), aria-busy(42)는 여전히 300ms debounce 대기 상태를 표기한다.
- 영향: 즉시 검색과 지연 검색이 중복되고 실제 화면에 이미 결과가 있는데 busy 상태가 다른 출처를 가리킨다. 사용자에게 결과를 지연시킬 필요가 있는지는 측정되지 않았으나 현재 두 계산이 분리된 것은 명확.
- 수정: 현재 화면의 즉시 검색을 기준으로 결과를 한 곳에서 계산하고 사용되지 않는 debounce/state/prop 제거. 지연 검색으로 바꾸려면 UX 결정·별도 스펙 변경. 카탈로그 순서/최대 8개, 언어별 이름/한글명 검색과 현재 링크 동작 유지.
- 검증: 기존 priceSearch.test.ts와 실제 연속 입력·삭제·검색 0건·ko/en/ja 탐색. 결과가 현재 query와 일치하고 같은 검색의 계산/표시는 한 경로, busy가 실제 상태와 일치.

## 3. 조치 순서 및 검증 경계

1. 먼저 **01 dry-run guard**와 **06 정제 입력**의 좁은 수정, **07 중앙값**을 독립 테스트가 있는 작은 PR로 처리.
2. 수집 02~05는 공유 실행·이력·계측·검증 경계로 한 담당 또는 인터페이스 공유 후 순차 통합. 과거 이력을 유지하고 CI revalidate 조건·실패 raw 보존·2단계 blocking 2종·경고 원칙 변경 금지.
3. 가격 기간/캐시 문제는 주간 전이 fixture에서 원인을 확정 후 필요한 부분만 변경. 검색 08은 작게 별도 조치.
4. 격리 PostgreSQL fixture 및 테스트부터, 기존 단위/FSD/웹 E2E 수행. 기기/DB/캐시 변경에는 해당 E2E 포함. 실제 운영 DB/배포 변경 없이 독립 리뷰로 각 스펙 및 불변조건 재검증.

**검사 기록**: 기준 커밋의 [기존 CI run 50777664863](https://github.com/chansoo1280/priceView/actions/runs/50777664863)은 Typecheck and unit tests completed/success. 신규 로컬 pnpm test는 pnpm 의존성 확인 단계에서 읽기 전용 권한 EPERM으로 시작하지 못함. 단위 15개 파일·웹 E2E spec 12개 및 native E2E 소스/설정/기준 문서는 스캔했지만 새 실행 PASS라고 말하지 않는다. 06/07의 원문 순수 함수 메모리 실행만 신규 재현 확인. 영향 있는 실제 DB/기기/캐시 변경 테스트는 구현 시 수행.

단순 취향·미사용 import·폴더 크기·새 추상화 제안은 제외했다. 앞으로도 이 문서의 실제 문제 8개와 독립 사용성 리뷰의 재현 문제만 처리하고, 필요가 확인되지 않은 코드/설계 변경은 하지 않는다.
