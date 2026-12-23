# 서울물가 코드 리팩토링 리뷰

- 작성일: 2026-12-23
- 기준: [develop @ 6d7cf100cfb8812379731f8950000d8c382ba99e](https://github.com/chansoo1280/priceView/tree/6d7cf100cfb8812379731f8950000d8c382ba99e). 원격 git ls-remote로 확인. 로컬 develop은 원격보다 2커밋 뒤였으므로 제외.
- 범위: 수집기·DB 계약, 웹 가격 조회·캐시·공개 API, FSD/다국어 UI, Android WebView/업데이트, 테스트·CI. 파일과 행은 위 커밋 기준. 소스, 호출 경로, 테스트 정적 검토이며 부하 시험·운영 DB 수집/마이그레이션·실기기 재실행은 하지 않았다.
- 변경: 리뷰 문서만. 구현·배포·DB 변경 없음.
- 기존 문서: [2026-12-03 리팩토링 보고서](../refactoring-report.md)의 P1~P10과 [FSD 계층 규칙](../architecture/fsd-layers.md)은 이미 상당 부분 적용되었다. 이전 계획을 반복하거나 구조 전체를 다시 바꾸는 제안이 아니다.

## 1. 결론과 우선순위

현재 모노레포의 큰 경계는 적절하다. 특히 원본 가격 → 검증·주/월 집계 → 정적 화면 및 공개 조회 API 흐름과 FSD, 서버 전용 조회/순수 가격 계산 분리는 유지할 가치가 크다. **우선 손볼 곳은 폴더 재배치가 아니라 수집 실행 결과의 책임, 관측 데이터의 소유권, 같은 가격 기준을 공유하는 조회·캐시 경계, 앱 업데이트의 비동기 상태 관리다.** 작은 UI 파일을 또 나누거나 클래스·범용 리포지터리로 감싸는 것은 실익이 낮다.

| ID | 순위 | 추천 변경 | 이유 | 규모 |
| --- | --- | --- | --- | --- |
| R1 | P1 | 수집 CLI와 수집 실행·기록·종료 경계 분리 | 실패 시 어디까지 저장/집계했는지 일관되게 판단하기 어려움 | M |
| R2 | P1 | 수집 계측 소유권 일원화, 검증 입력 계약 축소 | 계측 구현이 두 개이고 일부 결과가 기록에 연결되지 않음 | M |
| R3 | P1 | 가격 조회 기준 주 명시적 전달 + 캐시 전이 회귀 검사 | 화면/API 기간 일치, DB 비용 회귀 예방 | M |
| R4 | P1 | Android 업데이트 정책 해석, 비동기 실행, 표시 분리 | 서로 다른 비동기 이벤트가 필수/권장/설치 상태에 영향 | M |
| R5 | P2 | 다국어 경로·오프라인/네이티브 설정 계약 정리 | 언어/경로 정책 변경 시 동일 값과 규칙이 여러 곳에 존재 | S~M |
| R6 | P2 | API 입력 계약 및 FSD 서버 경계 정돈 | 같은 자원 검증 차이, 서버 모듈 역할 명확화 | S |
| R7 | P2 | Android 위치·뒤로가기 판단과 효과 분리 | 작은 순수 상태 전이 테스트로 기기 의존 감소 | M |
| R8 | P3 | UI·테스트 보조 코드의 실제 미사용/중복 정리 | 작은 수정으로 충분, 구조 대개편 불필요 | S |

P1 = 먼저 구조를 고정하고 회귀를 막을 가치가 높은 작업(출시 차단이 확인됐다는 뜻은 아님). P2 = 다음 관련 기능 변경 전에 개선 권장. P3 = 다른 작업과 함께 소규모 정리. S/M은 상대 규모.

## 2. 상세 리뷰

### R1. 수집 명령과 실행 생명주기 분리 (P1)

**소스 근거**
- jobs/collector/src/cli.ts:66-107 환경·옵션 전역에 DB/Resolver 초기화 결합, 121-135 품목군 배정→이상치→집계→보존기간 정리→3단계 검증, 161-240 API 수집/저장/검증/계측/종료 기록, 270-330 재검증 SQL/JSON 출력, 332-425 9개 명령 분기.
- jobs/collector/src/pipeline.ts:133-168 배치별 run 생성 및 완료/실패. jobs/collector/src/load/store.ts:23-55 배치와 전체 수집 결과가 다른 시점에 동일 status를 기록.
- runApi의 수집 루프 예외 처리는 cli.ts:170-187에 한정. 191-237의 이력 조회/검증/집계 이후 예외는 같은 종료 경계를 거치지 않으므로 부분 성공과 전체 성공의 의미를 파악하기 어렵다(아래 F1).

**제안**
- cli.ts는 옵션 파싱·명령 선택·출력·종료코드/DB 연결 수명만 담당. 수집 runCollection(options, deps) handler는 기존 cleanBatch/storeBatch/finish를 이용하여 실행. fetch/저장/검증/집계/종료 기록에 분명한 책임과 이름을 주되 범용 파이프라인 엔진은 도입하지 않는다.
- CollectionOutcome에는 배치 ID·단계·차단 사유·경고 및 집계/정리 결과를 담아 성공/경고/실패 처리를 한 곳에서 만든다. 현재 DB schema/telemetry 키 및 CLI 출력 형식부터 고정. 단계별 실패 정책을 바꾸는 것은 별도 수정.
- cli.ts:270-330의 재검증 조회/요약과 validate.ts:345-362 이력 조회에서 DB 행 decode/summary 공유. 월/구별 배치와 전체 수집 단위를 구분하는 타입 이름을 붙인다.

**지킬 것**: 4주 재수집, dry-run 무쓰기, 2단계 두 blocking 조건만 집계/삭제/재검증 중단, 경고 허용, KOSIS 실패는 weekly 전체 실패로 처리하지 않음, 수집 실패 시 workflow revalidate 실행 안 함. 실패한 raw가 남는 기존 정책과 CSV/backfill 별도 정책을 유지한다.

**마무리 검사**: mock fetch/clock, 정상·0건·배치 예외·구 누락·threshold 경계·경고·집계 전/중 예외·CPI 실패·dry-run의 호출 순서와 종료코드/DB write 횟수. 실제 저장/부분 실패는 격리 PostgreSQL fixture, F1 정책 결정 후 추가 수정.

### R2. 계측과 검증 데이터의 실제 소유권 정리 (P1)

**소스 근거**
- jobs/collector/src/telemetry.ts:89-233 모듈 전역 상태/helper와 261-335 인스턴스 컨텍스트가 stage 수명·카운터를 두 번 구현. git grep 결과 getAll/getStage/merge/reset 호출은 대부분 해당 파일과 unit test 내부. 실제 API 수집은 cli.ts:214-225의 getApiFetchTelemetry()를 사용. cleanBatch(pipeline.ts:61-107)와 Resolver.load(load/resolve.ts:55-75)는 독자 컨텍스트를 끝낸 후 결과를 전달하지 않는다.
- sources/api.ts:53-67,72-124에서 status/latency/rows 로그 필드가 선언되지만 실제 값을 전달하지 않는다. API 경로에서 requests/retries만 증가하고 rows/http_errors/districts counters 증가 호출은 없다. telemetry.ts:227-233의 getApiFetchTelemetry()는 duration 0, 호출 시각을 시작/끝으로 기록한다. 운영 수집의 실제 계측값 정확성은 이 코드만으로 입증되지 않는다.
- pipeline.ts:93에서 Phase1에 필요하지 않은 Report 필드를 0/빈 값으로 채워 전달 후 109-128에서 실제 report를 다시 조립한다. validate.ts:27-115는 rows만 사용한다. source dedupe 키는 clean/clean.ts:74-98에서 명칭까지 포함하고 Phase1 duplicate 검사는 validate.ts:81-95에서 번호+날짜로 계산한다. 서로 다른 의미를 명시할 필요.
- load/resolve.ts:37-50,106-184,187-204에 legacy/상세 카운터 및 미사용 집계 함수가 공존한다. 시장/품목의 매칭 규칙은 서로 다르므로 범용 매퍼로 합칠 필요는 없다.

**제안**: 실행별 telemetry recorder 하나를 전달, 실제 저장하는 stage_telemetry JSON 버전/기존 키/결측 처리 계약을 고정한 뒤 중복 컨텍스트와 미사용 helper 제거. Phase1은 필요한 readonly CleanRow[] 또는 작은 descriptor만 받도록 하고, 1·2단계 순수 규칙과 DB 조회/3단계 검증 adapter 분리. 현재 validate.ts:380-423에서 사용하지 않는 runId는 제거하거나 의미 있는 검사 범위로 정의(범위 확대는 아래 F3). 계측값 및 검증 의미 자체를 고치는 변경은 R2와 구분.

**검사**: fake clock/fetch로 2배치·재시도, 실패/정상 API 응답, 연속 2회 수집에 카운터 누수 없음, legacy/신규 JSON decode, source key→canonical key dedupe와 수동 매핑·수동 제외 보존. 요청 URL/인증값·원본 미가공 데이터를 새 로그에 추가하지 않음.

### R3. 가격 조회에 같은 기준 주 전달 및 캐시 전이 회귀 테스트 (P1)

**소스 근거**
- apps/web/src/entities/price/api/basis.ts:10-18 getBasis는 React cache 함수. api/catalog.ts:50-68, api/stats.ts:13-22, api/pages.ts:26-43, api/http.ts:34-77 데이터 조회 내부와 응답 wrapper가 각각 basis를 읽는다. 공개 GET의 withBasis(await getHome(...))는 데이터 조립 뒤 기준을 다시 읽는 형태. RSC 내 memoization의 이점은 유지하되 route handler까지 호출이 한 번으로 줄어드는지 실측하지 않았다. 하나의 응답에서 기준 기간과 데이터가 일치하는 계약은 명시적으로 보장할 가치가 있다.
- src/pages/home/ui/HomePage.tsx:36-41,66은 home/basis/catalog를 각각 요청하고, src/pages/group/ui/GroupPage.tsx:31-49는 detail/basis를 가져온다. src/pages/item-districts/ui/ItemDistrictsPage.tsx:12-34에서 metadata와 본문이 각각 load를 호출하며 api/pages.ts:75-86은 DB 조회. 먼저 호출 횟수 및 하나의 생성 요청 안 동일 기준인지 측정.
- src/pages/home/ui/CategoryBrowser.tsx:159, MoversList.tsx:18-27에서 Next Link로 상세 이동, features/district-select/ui/DistrictPicker.tsx:37은 router.push를 사용. 별도 basis/version을 넘기지 않으며 기본 route navigation 정책. 각 언어 app/[gu]/[group]/page.tsx:5-13에서 revalidate=false, dynamicParams=true, 서울 전체만 사전 생성. app/api/home/[gu]/route.ts:5-11은 홈 전체 26개 선생성. app/api/revalidate/route.ts:20은 revalidatePath("/", "layout")로 서버 캐시 무효화. 서버에서의 생성/재생성과 기존 열린 브라우저의 탐색·prefetch payload·router cache 수명은 구분해서 확인할 필요가 있다.
- 별도 사용성 리뷰에서 주간 기준이 새로 바뀔 때 홈↔상세 표기 기준 기간이 다른 탐색 증상이 관찰되었다고 전달받았다. 본 코드 리뷰는 원인(서버 stale, 미리받은 RSC payload, 클라이언트 router 버전, 조회 기간 계산)을 확정하지 않는다. 재현 결과 자체는 사용성 리뷰에서 관리하고, 여기서는 변경 설계와 확인 경계만 제안한다.
- shared/api/db.ts:8-10은 SQL 반환을 T[]로 단언하고 compute.ts:56-90,139-153은 PostgreSQL numeric/bigint 문자열을 변환한다. 실제 DB↔계산 계약이 중요. jobs/collector/src/aggregate.ts:79-141에는 보존기간의 원본 존재 월/주 선택, 월경계 주 제외, NULL scope, 숨김/flag 제외, 월/주 단일 트랜잭션 교체가 함께 있다. stats.ts:23-49와 연합 fixture 없이 SQL 구조 변경 위험 높음.

**제안**
1. 요청/정적 생성 진입점이 Basis 하나를 정하고 getCatalog/recentStats/getGroupDetail 및 HTTP wrapper에 동일 값을 전달한다. React cache는 유지. 동일 기간 전달이 DB transactional snapshot 자체를 보장한다는 의미는 아니다.
2. 주간 cache 경계는 먼저 새/기존 페이지 생성과 revalidate, 브라우저 navigation/cache의 관측으로 병목을 분리한다. 격리 DB에서 week A 생성→홈 및 상세 미리 방문/prefetch→week B 집계 및 인증된 재검증→새 홈/기존 session에서 Link/push/back/forward/새 탭/hard reload를 각각 실행. HTML/RSC/JSON 기간, response cache 관련 헤더, 생성 로그·query count를 대조한다. 이미 최신 기준 홈에서 옛 상세를 보는 경우는 일관성 실패로 검사. 요청 단위 basis 일치 검사와 페이지 간 캐시 신선도 검사는 별개. 서버 stale인지 브라우저 cache인지 확인 후 해당 계층만 수정하며, 전체 Link prefetch 끄기·매 탐색 강제 새로고침·매 방문 DB 조회는 선제 적용하지 않는다.
3. query row의 타입·숫자 decode를 필요한 쿼리에서 명시하고 고급 SQL은 그대로. 집계 + 조회 연합 fixture를 먼저 추가 후 기간/scope query helper만 정리. 원본 없는 과거 월/주 보존 여부가 달라지지 않도록 검증.

**불변조건**: 서울 전체 NULL ≠ 조사 없음, 자치구 25개+서울, 시장 유형 3종. 최근/직전 4주 표본 수 가중 평균, 작년 같은 기간, 평소 가격 월 평균의 평균, 미조사 null(0 아님), 최소 표본 수/보합/완성 주 기준 유지, 원본/주/월 15/18/36개월 보존, 원화 반올림. 공개 API 필드·단위·기간·CORS·404 동일. GET 정적 캐시와 주간 전체 무효화, pool max 3의 비용 의도 유지. 실시간 앱 정책 route는 no-store 유지.

**검사**: 마이그레이션 적용한 격리 PostgreSQL에 같은 품목의 시장/구/전체(NULL)·서로 다른 표본 수·미조사·숨김·수동 제외·이상치·월경계/보존경계·과거 집계 fixture. 두 커밋의 집계행/가격 JSON을 정렬 비교(실행시각만 제외). 원본 없는 집계 보존, 트랜잭션 실패 롤백. 위 A/B 캐시 전이 검사를 ko/en/ja의 대표 홈, 상세, 구별 비교 및 공개 GET에서 수행. 같은 fixture/프로세스의 cold/warm SQL 횟수와 DB 부하를 측정하고 기존 OpenAPI 실응답 검증 수행.

### R4. Android 앱 업데이트 정책·실행·표시 분리 (P1)

**소스 근거**
- apps/web/src/shared/lib/app-policy/index.ts:9-26은 서버 정책 검증과 권장/강제 기본 결정을 잘 분리했다.
- features/app-update/ui/UpdateProvider.tsx:36-129에서 App/Play 정책 조회 3개 병렬 실행, 3초 timeout, manual/resume/pending/abort, listener 및 상태 set을 동시에 관리. 131-185에서는 모달 표시, 미루기, 설치, 오류 UI를 같이 맡는다. busy/launching/prompt/versions/error 및 effect 지역 변수에 비동기 전이가 분산.
- apps/android/android/app/src/main/java/io/github/chansoo1280/priceview/PlayUpdate.java:28-86은 native listener, activity 결과, pending call 및 실제 조건 재확인을 소유. UI 계산만 믿고 native target 검증을 제거하면 안 된다.
- apps/web/e2e/update.spec.ts:3-12은 브라우저와 legacy/flexible/immediate/unavailable/timeout/ready 시나리오부터 시작. 기존 검사를 유지하며 작은 상태 전이 테스트 추가.

**제안**: features/app-update/model에 policy+Play snapshot→다음 UI 상태의 순수 함수와 작은 hook/reducer. App/Play event, fetch, timeout, cleanup은 effect adapter, Provider는 context/모달 조립, Dialog는 표시·버튼만. 구별 가능한 상태 타입을 사용하되 범용 상태 머신 라이브러리는 불필요. native 플러그인의 독립 target 검증과 종료 시 listener 해제는 유지.

**검사**: 자동/수동 갱신 동시 도착, timeout 경계, foreground 복귀, 설치 pending 중 재요청, 준비 완료/다운로드/강제 재개, 설치 실패/취소, policy 실패/옛 앱 plugin 없음, unmount 후 late settle. 실제 가능 상태에서만 강제 모달, 오류 시 이전 강제 차단 해제, 권장 7일 미루기, browser 정책 요청 0, native 1회 실행 유지. Playwright mock/격리 debug APK와 실제 Play 배포 업데이트는 검증 수준을 구분.

### R5. 다국어 경로·오프라인·네이티브 설정 계약 정리 (P2)

**소스 근거**
- apps/web/src/shared/i18n/config.ts:6-49 지원 언어·path/device, src/app/layout/langRedirectScript.ts:3-24 첫 paint 전 저장 언어 처리, LangRedirect.tsx:12-21 CSR fallback, public/offline.html:74-126 번역/lang/path 규칙이 분리되어 존재. head script는 검색 문자열+hash를 전달하지만 fallback은 search만 전달한다. 의도 확인 전 변경하지 말 것.
- 언어별 wrapper 예: apps/web/app/(ko)/[gu]/[group]/page.tsx:5-19 및 en/[gu]/[group]/page.tsx:5-19. 동일 정적 목록을 언어마다 만들며 일본어도 같은 구조. Next route 분석에 필요한 명시 설정을 유지.
- apps/android/scripts/prepare-www.mjs:9-17은 capacitor.config.ts의 WEB_URL 선언을 정규식으로 읽고 환경변수 override를 처리. capacitor.config.ts:14-21,28-30은 별도로 normalize/validate. 빌드 설정과 실제 오프라인 복귀 설정의 판단이 어긋날 수 있다.
- NativeBridge.tsx:36-48, shared/lib/native/native.ts:32-36, MainActivity.java:139-181, offline.html:99-114,139-163은 마지막 경로·오프라인 복귀·retry 키의 양쪽 계약. local origin과 remote origin 분리를 보존한다.

**제안**: Next/Capacitor에 의존하지 않는 설정 값/순수 path 규칙을 단일 원천으로 두고 head script/standalone offline HTML은 작은 생성 또는 계약 테스트로 맞춘다. 먼저 저장 key와 경로 fixture를 통합. 정적 목록 생성 함수만 공유, route export/revalidate/dynamicParams와 html lang은 명시적으로 유지. 전 언어의 라우터를 통째로 재구성하지 않는다. 서버 URL의 단일 설정/검증과 offline bundle의 일치 및 기존 release guard 확인. 원격 웹과 기존 APK 호환 필요.

**검사**: ko/en/ja × root/홈/group/item/settings, 저장 언어 유무, back/forward 첫 paint, search/hash, SSR hreflang, invalid 경로/언어, offline first-run/retry/복원, debug/production 서버 설정 일치. offline asset 외부 의존성 금지 및 정상 웹/구 APK 동작, release host 제한과 외부 링크 처리 유지.

### R6. API 입력 계약과 FSD 서버 경계 정돈 (P2)

**소스 근거**
- 가격 API는 entities/price/api/http.ts:23-78 공통 로깅·404·basis wrapper가 이미 있으므로 유지.
- item ID: http.ts:69-76 숫자 문자열/안전한 정수/양수 제한. pages/item-districts/ui/ItemDistrictsPage.tsx:12-15 Number 변환 + 정수/양수. 주석은 같은 guard라고 하지만 정상 숫자 외 입력의 판정이 다르다. 각각 현재 결과를 먼저 고정 후 공통 정책으로 바꿀지 확인.
- app/api/app-policy/android/route.ts:13-23 app route에서 SQL 직접 작성. 가격 엔티티에 넣지 말고 가격과 독립인 server-only 정책 읽기로 이동. shared/lib/app-policy의 DB 없는 규칙은 보존.
- entities/price/config/openapi.ts(441행)와 model/types.ts, route inventory, next.config.ts:7-23 CORS match의 계약은 중복이지만 openapi.test.ts:20-105 유효성/계산 schema, e2e/api.spec.ts:9-52 실제 서버 응답 schema 검사가 이미 있다.

**제안**: 유효 id/scope domain validation 및 화면/API adapter의 정책 명시. 앱 정책 SQL만 별도 server-only 함수, route 자체는 cache/header/응답 책임 유지. OpenAPI는 현재 선언 방식 유지하며 endpoint inventory·schema/status/CORS 계약 테스트 강화. Zod 등의 신규 의존성과 schema generator는 실제 변경 비용을 본 뒤 판단.

**검사**: 정상 id, 공백/0/음수/leading zero/소수/큰 수 등 현재 동작 characterization, 잘못된 scope/없는 품목 404, 정책 no-store/503, 공개 GET cache/CORS, 오류 throw 시 마지막 성공 캐시 보존 계약. 공개 가격 조회 외 endpoint를 임의로 개방하지 않는다.

### R7. 위치·뒤로가기 판단과 외부 효과 분리 (P2)

**소스 근거**
- apps/web/src/features/district-select/model/location.ts:46-84 Android/browser adapter의 위치 정밀→대체 fallback은 유사하지만 권한/오류 처리 방식이 다름. 109-133 React busy 상태·시간 대기·결과 이동 한 hook에 결합.
- src/app/native/NativeBridge.tsx:50-84 실시간 DOM 조회(dialog/update, intro previous), timer/hardware back/router 이동을 한 callback에서 판단. MainActivity.java:123-150 offline origin에서 별도 처리. 양쪽의 2초 double-back 계약 유지 필요.

**제안**: 현재 frame 입력→back action(무시/이전 소개 카드/toast/exit/history/fallback)을 계산하는 작은 함수, DOM/listener/router adapter 유지. dialog/back 우선순위 변경 금지. 위치 권한/수집 adapter와 공통 retry 판단을 분리하되 privacy(좌표 기기 밖 전송 없음), precise→approximate 1회, denied 즉시 종료, 이전 Android 권한 호환과 300ms busy 표시를 유지.

**검사**: online/home/group/intro/업데이트/offline back 우선순위·2초 경계, listener 중복/해제, 위치 허용/거부/서비스 off/서울 밖/경계/fallback/geometry 실패, 이동 직전 late result. fake timer/adapter 테스트와 기존 Maestro/adb E2E.

### R8. 작은 UI·테스트 보조 구조 정리 (P3)

- pages/group/ui/GroupView.tsx:7-35 Props의 gu 미사용, PriceCard.tsx:11 미사용 Spinner import 등 실제 미사용만 정리. 검색은 pages/home/model/priceSearch.ts:24-29 순수 함수와 usePriceSearch.ts:15-33 훅 분리가 이미 적절. 초기 busy나 문자열 정규화는 사용자 경험 변경이므로 별도 조치.
- apps/web/e2e/fixtures.ts:64-74 소개 카드 helper는 ko/en만 받음. 일본어 시나리오에도 쓰는 작은 locale fixture로 확장 가능하나 언어별 실제 화면 문구 검사는 유지.
- apps/android/e2e/run.mjs:58-163,164-258과 lib/harness.mjs:18-49은 이미 명령/장치 설정/녹화/실행 재시도 경계를 일부 분리. 장치 준비/복구·설치·실행 결과만 정리하고 하네스 전체 재작성 금지. PR #90 emulator 재시도 판정 변경 회귀 테스트 대상.
- FSD 규칙에 따라 공용화는 두 화면에서 실질 재사용할 때만. 스타일·디자인 재편성 및 UI 컴포넌트 무조건 분할은 본 검토 대상 아님.

## 3. 구조 개선과 별도로 처리할 기능·정합성 확인 사항

아래는 정적 소스상 확인한 경로이며 실제 운영 장애/DB 오염을 확인했다는 뜻은 아니다. 구조 변경과 동작 변경을 구분하고, 현재 동작을 재현한 후 별도 변경으로 검토한다.

| ID | 조사 사항 | 근거 및 확인 |
| --- | --- | --- |
| F1 | 전체 수집 성공 기록 시점과 실행 식별 | store.ts:23-55 배치 성공 후 cli.ts:191-237 예외 시 전체 종료 기록 없는 경로. validate.ts:340-361 및 cli.ts:274-304 KST 날짜+kind 그룹화(하루 1회 전제). 스케줄+수동 재실행/일부 구 수집/자정 경계 및 집계 후 기록 실패 fixture. 정확한 collection 식별이 필요하면 schema/이전 데이터 호환 및 이관 별도 스펙/PR. |
| F2 | 계측값의 실제 의미 | sources/api.ts:53-67,88-119,131-165. 시도, 성공, 오류, retry, rows, latency 및 배치/전체 단위 정의. 기존 JSON reader 호환. API 요청 속도/재시도 정책을 바꾸지 않고 기록만 수정. |
| F3 | 1·3단계 검증 범위 | Phase1은 결과 출력 후 storeBatch 실행(pipeline.ts:92-107,133-157; cli.ts:90-97,171-176). Phase3는 validate.ts:390-413에서 전체 월 집계 count/평균 sample만 봄. 신규 범위와 주/월 재계산 결과 전체의 검증이 아님. 스펙상 차단 조건 및 경고·범위를 확인 후 변경. |
| F4 | 기간·캐시 일치 | 요청 내부 동일 basis, metadata/본문 실제 SQL 호출수, 새 주간 데이터 이후 기존 브라우저 탐색의 응답/기간 일치를 R3의 주간 전이 테스트로 측정. 발생 계층 확인 후 최소 수정. |
| F5 | 테스트 DB·CI 경계 | .github/workflows/e2e.yml:78-96과 android-e2e.yml:60-65는 E2E_DATABASE_URL 없을 때 DATABASE_URL fallback. 실사용 값 미확인. 쓰기 fixture는 해당 URL을 재사용하지 않고 격리 DB에만. 실제 서비스 E2E는 읽기 전용 계정 권장. |

## 4. 테스트 및 범위 제외

**기존 안전망**: unit test 15개 파일, 웹 Playwright spec 12개 파일, Android Maestro+ADB/CDP 검사. 수집기는 clean/kosis/telemetry/validate 단위 테스트 및 DB seed/shared 테스트. apps/web/e2e/api.spec.ts는 실제 GET schema/404/CORS 검사, 가격 수치를 고정하지 않음(운영 데이터 변동). .github/workflows/check.yml:32-43은 PR마다 typecheck/unit/FSD lint 실행. 실제 집계 SQL/history 저장·실패, API 기간 일치와 cache 전이는 작은 synthetic PG 통합 테스트를 보강할 가치가 높다.

기준 커밋의 [기존 GitHub Actions run 50777664863](https://github.com/chansoo1280/priceView/actions/runs/50777664863)은 completed/success(Typecheck and unit tests). 이 리뷰에서 신규 로컬 pnpm test는 pnpm 의존성 확인 단계의 읽기 전용 권한 EPERM으로 시작하지 못했다. 기존 CI 성공을 신규 로컬 검사 PASS로 계산하지 않는다. Android/웹 E2E·운영 DB는 재실행하지 않았고 기존 소스에 변경 없음.

**공통 완료 기준**
1. pnpm typecheck, pnpm test, pnpm --filter @priceview/web lint:fsd. 기존 단위 테스트 regression 여부 및 개수 기록.
2. 별도 PostgreSQL fixture에서 현재·후보 SQL 결과 및 수집 상태, legacy telemetry 호환 비교. 쓰기 전에 운영/기존 DB가 아닌 것을 확인. fixture와 테스트를 먼저 커밋.
3. pnpm --filter @priceview/web e2e. Android 경계 변경은 기존 E2E 및 격리 debug APK 확인. .github/workflows/android-e2e.yml:8-28 path filter에서 새 모듈을 놓치지 않는지 검토.
4. 동일한 fixture의 가격 결과·기간·접근성·언어·화면·링크·캐시·쿼리수/기기 네트워크 비교. 의미 차이는 별도 PR; CI 미시작/skip/실패를 구분.
5. 독립 검토자가 항목별 요구사항/불변조건을 소스와 실제 테스트 증거에 다시 대조.

**유지할 구조 / 하지 않을 리팩토링**
- 현재 Drizzle raw SQL 집계·공유 날짜 유틸·NULLS NOT DISTINCT·canonical alias를 유지. schema.ts 크기 때문에 테이블을 기계적으로 쪼개지 않는다.
- 주간 cached pages/공개 API/실시간 앱 정책의 분리 유지. 요청마다 원본 조회, 새로운 Redis/실시간 집계, 과도한 병렬 수집 금지. 무료 DB 비용·보존기간·backup 정책 유지.
- 이미 적용된 FSD/TypeScript/Tailwind/순수 계산 분리/cache를 유지. 앱은 Capacitor remote-web 방식 및 최소 오프라인 파일 유지.
- 공개 API URL/schema/반올림/오류 계약 유지. 큰 API generator, 상태관리 라이브러리 전환, 범용 repository 계층, ORM 교체, i18n 런타임 신규 도입 등 근거 부족.
- 가격·비용·UX 개선을 측정하지 않고 추상화를 도입하지 않는다. CI auto-merge는 .github/workflows/auto-merge-develop.yml:52-55의 draft/no-automerge 예외를 사용해 구현 리뷰 전 병합되지 않도록 한다.

## 5. 진행 순서

| 차수 | 병렬 작업 및 실제 완료 |
| --- | --- |
| 0 · 안전망 | 원격 develop 고정. 격리 DB fixture, 수집 실패·기준 주/GET snapshot·캐시 A/B 전이·앱 이벤트 characterization부터. 기존 결과 고정. |
| 1 · 병렬 | A: R1/R2 수집기(동일 생명주기/파일로 한 담당). B: R3/R6 조회/HTTP(동일 기간 계약 소유). C: R4 앱 업데이트 상태(독립 feature). 개별 불변조건/테스트 리뷰. |
| 2 · 병렬 | D: R5 다국어/오프라인 설정, E: R7 위치/뒤로가기. NativeBridge·offline 계약 겹치는 수정은 한 담당 및 순차 통합. R8은 해당 파일 수정 시 작은 정리. |
| 3 · 통합 | 전체 단위·FSD·실제 SQL·웹/Android E2E, 가격 결과/기간/캐시/DB 비용 비교. 독립 스펙 검수 후 develop 병합을 판단. F1~F5가 실제 의미 변경 필요하면 별도 명세/수정 PR, 운영 DB/배포 자동 적용 금지. |

우선 R1/R2 및 R3에 투자하자. 서비스의 가격 데이터가 정확하고 실패를 설명할 수 있어야 하기 때문이다. R4는 최근 추가된 앱 업데이트의 회귀를 줄일 다음 후보이다. 그 뒤에는 필요한 기능 수정 주기에 맞춰 작은 리팩토링부터 처리하는 편이 합리적이다.
