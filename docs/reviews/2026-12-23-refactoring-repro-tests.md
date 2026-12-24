# 서울물가 리팩토링 리뷰 — 실패 재현 테스트 증거

- 검증일: 2026-12-23
- 원격 develop 기준: 6d7cf100cfb8812379731f8950000d8c382ba99e (git ls-remote 확인).
- 대상: [코드 리뷰 최종본 PR #96](https://github.com/chansoo1280/priceView/blob/5050f3e5d2dd57a2acd807e7e541d7c4c4887fc5/docs/reviews/2026-12-23-refactoring-review.md) 01~08번. 코드 변경 없이 정상 기대 계약을 assertion으로 재현.
- 테스트 전용 브랜치: test/repro-code-review-20261223. 아직 불합격하는 것이 정상이며 구현 수정 후 모두 녹색이어야 함. develop 병합/배포 금지. 기존 Web E2E workflow가 live DB 읽기 자격증명을 사용할 수 있어 이 재현 전용 커밋은 [skip ci]로 제출한다. 테스트 증거는 위 격리 로컬 실행이며 수정 커밋에서는 정상 CI를 다시 실행한다.
- Node v24.18.0 / pnpm 11.22.0 / 기존 pnpm-lock.yaml 의존성(오프라인 frozen-lockfile, ignore-scripts) / 기존 tsx + node:test. 별도 Playwright Chromium 컴포넌트 테스트.
- 실제 운영/개발 DB, 외부 API, 실제 수집, 배포와 연결하지 않았다. 수집 테스트는 실제 CLI/정제/매핑/저장/검증/집계 호출을 실행하되 프로세스의 모든 외부 fetch 및 DB factory/dotenv를 가짜 adapter로 대체했다. 자격증명 환경을 상속하지 않는 새 프로세스, 연결 URL은 사용할 수 없는 localhost:1 fixture 값. DELETE, UPDATE, INSERT는 메모리 객체에 기록되어 실제 실행된 SQL이 아니다. 가짜 SQL은 기준 코드의 실제 호출 경로를 위한 검증 fixture로, 이후 SQL/schema가 바뀌면 새 정상 범위까지 fixture를 보완하고 별도 격리 PostgreSQL 통합 시험을 수행한다.

## 결과

**리뷰 8개 그룹 전부 정상 계약 위반 재현. 신규 17개 검사 중 15개 기능 assertion RED, 2개 정상 대조군 PASS.** 빨간 결과는 현재 소스가 기대 계약을 만족하지 못했기 때문이며 테스트 초기 설정 오류와 구분했다. Node strip-only/React JSX 테스트 런타임/브라우저 라벨 harness의 초기 오류는 해결하고 최종 출력에는 포함하지 않았다.

| ID | 정상 기대 | 확인된 실패(실제 제품 경로, 모의 외부 시스템) | 테스트/관련 코드 |
| --- | --- | --- | --- |
| 01a | prune --dry-run에서 DB 쓰기 0 | 실제 CLI가 가짜 DB로 DELETE 3개(prices, agg_weekly_prices, agg_monthly_prices) 보냄 | code-review-cli.test.ts / cli.ts:379-386, aggregate.ts:67-76 |
| 01b | validate --dry-run에서 DB 쓰기 0 | 가짜 DB import_runs UPDATE 1개(id=10) | 동일 / cli.ts:270-317,399-402 |
| 02 | 가격 저장 이후 이력 조회 예외라면 이력 상태 failed | 실제 storeBatch 저장 호출, 주입한 FIXTURE_POST_STORE_HISTORY_FAILED, 종료코드 1이지만 행 status succeeded | 동일 / cli.ts:170-187,191-237, load/store.ts:23-55 |
| 03a | 일치하는 수집 범위 이력 0개면 total_drop 건너뜀 | 과거 2개 구 합계 200(3회) vs 현재 1개 구 1건을 비교, total_drop BLOCKED, 종료코드 1(기대 0) | 동일 / cli.ts:210-211, validate.ts:345-362 |
| 03b | 명시적 run-id 10의 수집만 재검증, runs [10,10] | 같은 날 별도 run 11까지 포함해 runs [10,11] | 동일 / cli.ts:274-304 |
| 04a | 두 HTTP 시도/재시도1/HTTP 오류1/수신행1/자치구1 | 실제 mock fetch 시도2회 확인. 저장값 requests_total=1, retries_total=1, http_errors=0, rows_fetched=0, districts_processed=0 | 동일 / sources/api.ts:53-67,72-124,131-165, telemetry.ts:227-233 |
| 04b | 성공 로그에 HTTP 200, 숫자 latency, rows 1, total 1 | 실제 두 번째 시도의 성공 JSON 이벤트에서 4개 필드 누락 | 동일 / sources/api.ts:53-67,88-97 |
| 04c | 실행된 clean/resolve/store/aggregate/prune 5단계의 시작·끝·duration_ms 저장 | 각 타이밍 필드 세 가지를 갖춘 stage 0개(기대 5개) | 동일 / telemetry.ts:89-233,261-335, pipeline.ts:61-107, cli.ts:214-225 |
| 05a | fatal Phase1 finding 이후 데이터 쓰기 0(기록용 import_runs 제외) | 정제 후 typed row price=0 fault injection → 실제 validatePhase1 valid_price finding → storeBatch가 market-resolution, item-resolution, prices 접근 | code-review-validation.test.ts / pipeline.ts:93,133-168 |
| 05b | 이번 주/월 집계 모두 없음이면 Phase3 passed=false | 역사적 월 집계 양수만 남은 fake SQL 결과에서 passed=true | 동일 / validate.ts:380-423 |
| 06a | 범위 밖 숫자 HTML entity는 수집 정제 예외 없이 처리 | actual decodeEntities('&#1114112;') RangeError, Invalid code point 1114112 | code-review-normalize.test.ts / normalize.ts:6-19 |
| 06b | DB int4 최대값 + 1 가격은 bad_price reject | 실제 cleanRow price=2147483648 → ok:true(최대값 2147483647 자체는 허용 확인) | 동일 / normalize.ts:50-55, clean.ts:35-50, packages/db/src/schema.ts:213,229 |
| 07 | 직전 4주 count [100,100,200,200] 중앙값 150, 80%=120, 최신 n=130 → 기준 12/14(기간 11/23~12/20) | 실제 pickBasis 기준 11/23(기간 11/02~11/29) | apps/web/src/entities/price/model/code-review-basis.test.ts / compute.ts:29-44; web-plan 123-124 |
| 08 unit | 최신 검색 결과가 이미 표시되면 aria-busy=true 아님 | 실제 React 컴포넌트 렌더에 /mapo/apple 링크와 aria-busy=true 공존(실제 훅 전환 props를 주입) | apps/web/src/pages/home/ui/code-review-search.test.ts |
| 08 browser | 실제 입력 후 결과가 표시되면 busy=false | 실제 Chromium에서 PriceSearchSection와 usePriceSearch를 함께 렌더·query "사과" 입력. clock 고정 상태에서 실제 사과 링크/문구 표시, input aria-busy=true, +300ms 후 false. 초기 debounce settled false 및 이후 false 대조군, JS 오류 0, 최종 busy assertion만 실패 | apps/web/test/browser/code-review-search.browser.test.mjs / usePriceSearch.ts:15-32, PriceSearchSection.tsx:19-28, PriceSearchInput.tsx:20-31,42,52-67 |

08 browser는 Next 서버 전체 E2E가 아닌 실제 Chromium component interaction test다. 화면/훅/사전/상태 로직 원본 그대로 번들했고 링크 렌더링만 단순 anchor adapter로 격리하여 router/backend를 불러오지 않는다. 모든 네트워크 요청 차단. 타이머를 고정하고 실제 입력 후 300ms 경계를 비교하여 인위적으로 불가능한 props를 만들었다는 의심을 제거했다.

사용성 리뷰에서 관찰된 주간 홈/상세 캐시 기간 엇갈림의 원인은 이 테스트의 07 중앙값 오류와 동일하다고 단정하지 않는다. 운영 주간 캐시 전이 재현·실제 데이터 변경 테스트는 이 브랜치 범위 밖이다.

## 실행 방법 및 최종 실제 결과

저장소 루트에서 설치된 lockfile을 이용한다(운영 .env 파일 복사 금지).

~~~sh
pnpm install --offline --frozen-lockfile --ignore-scripts
~~~

1. 수집 01~06: jobs/collector 디렉터리.
~~~sh
node --import tsx --test test/code-review-cli.test.ts test/code-review-validation.test.ts test/code-review-normalize.test.ts
~~~
실제 exit 1, tests 14 / pass 2(weekly dry-run 연결 0/쓰기 0 정상, 일반 weekly synthetic DB 성공 대조군) / fail 12 / skipped 0. 최종 출력의 12개 모두 ERR_ASSERTION이며 실행 오류 없음.

2. 웹 07·08 단위: apps/web 디렉터리.
~~~sh
node --import tsx --test src/entities/price/model/code-review-basis.test.ts src/pages/home/ui/code-review-search.test.ts
~~~
실제 exit 1, tests 2 / pass 0 / fail 2. 둘 모두 정상 렌더/계산 계약 assertion.

3. 웹 08 실제 브라우저: apps/web 디렉터리. Playwright 버전에 맞는 chromium 설치 필요. 기존 설치 경로가 사용자 로컬에 있는 경우 PLAYWRIGHT_BROWSERS_PATH로 지정.
~~~sh
node --test test/browser/code-review-search.browser.test.mjs
~~~
실제 exit 1, tests 1 / pass 0 / fail 1. 사용자 브라우저나 서비스에 연결하지 않고 격리 Chromium을 실행했으며 테스트 마지막 assertion "current query's complete visible result was already present while aria-busy=true"에서 실패. 현재 query 결과 표시·300ms 뒤 busy 해제·브라우저 오류 0의 앞선 assertions 전부 통과.

4. 기존 정상 회귀 테스트(신규 code-review-* 제외): 기존 collector 4파일 55/55, 웹 기존 9파일 34/34, packages/db 3/3 및 packages/shared 5/5. **기존 97/97 PASS**. 신규 대조군 2개와 별도로 센다. Windows에서 기존 수집/웹 테스트 파일만 선택하는 재현 명령:
~~~powershell
# jobs/collector
$files = @(Get-ChildItem test -Filter '*.test.ts' | Where-Object Name -NotLike 'code-review-*' | ForEach-Object FullName)
node --import tsx --test @files
# apps/web
$files = @(Get-ChildItem src -Recurse -Filter '*.test.ts' | Where-Object Name -NotLike 'code-review-*' | ForEach-Object FullName)
node --import tsx --test @files
# packages/db, packages/shared 각각
node --import tsx --test test/*.test.ts
~~~

5. 타입 검사와 FSD(루트): pnpm typecheck, pnpm --filter @priceview/web lint:fsd 모두 PASS(exit 0). 실제 기능 코드 변경 없음.

현재 코드에서 실패하는 테스트를 작성한 작업이며 테스트를 억지로 실패시키거나 skip/expected-failure로 감추지 않았다. 구현 뒤 같은 assertion이 회귀를 막아야 한다. 리뷰 문서의 실제 운영/개발 DB 전수 검사·배포 판정은 여전히 별도이며 이 증거가 그 통과를 의미하지 않는다.
