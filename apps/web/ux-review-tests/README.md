# 서울물가 UX 오류 재현 테스트 (2026-12-23)

- 기준 `develop`: [6d7cf100cfb8812379731f8950000d8c382ba99e](https://github.com/chansoo1280/priceView/tree/6d7cf100cfb8812379731f8950000d8c382ba99e), [UI/UX 오류 리뷰](https://github.com/chansoo1280/priceView/blob/fab931303ddb1c2588f70c22ba00cc4585fbaee3/docs/reviews/2026-12-23-ui-ux-review.md) (Draft PR #97).
- 제품 코드 변화 없이, 발견한 오류가 수정되었을 때 통과해야 하는 정상 기대값을 assertion으로 적었다. **기존 정상 E2E 4/4 통과, 신규 검증 13개 중 기대 assertion 실패 12개 / 통과 1개. UX ID 기준 실제 실패로 확인된 것은 UX-02~06의 5/6개 그룹. UX-01은 이번 로컬 주차 전이에서 미재현(통과). 클라우드 빈 화면은 미확정 원인 재확인 기록으로 별도이며 실패를 강제하는 테스트를 추가하지 않았다.**
- 신규 12개 모두 기대값 assertion에서 실패한 것이고 빌드/서버/화면 누락/selector 설정 오류가 아니다. Playwright JSON의 각 test 결과 errors는 정확히 1개, retry=0, flaky=0, skipped=0이다. 각 실패에 실제 스크린샷, 스냅샷과 trace를 로컬 결과로 남겼다.

## 실행 방법

저장소 루트에서 의존성 설치 후 다음을 실행한다.

```sh
pnpm install --frozen-lockfile
pnpm --filter @priceview/web typecheck
pnpm --filter @priceview/web exec node ux-review-tests/run.mjs
```

Playwright Chromium이 설치되지 않았으면 `pnpm --filter @priceview/web exec playwright install chromium` 또는 기존 Chromium 기반 브라우저의 절대 경로를 `E2E_CHROMIUM_PATH`로 지정한다. Windows에서는 Chrome/Edge 설치 경로를 자동 탐색한다.

특정 항목만 검증: `pnpm --filter @priceview/web exec node ux-review-tests/run.mjs --grep UX-05`. 기본 suite는 해당 테스트의 현재 실제 실패를 숨기지 않으므로 **수정 전 exit 1**이 예상된다. `test.fail()`로 실패를 성공 처리하지 않는다. 기존 E2E의 testDir(e2e) 바깥에 두었으므로 일반 빌드/테스트/CI를 의도적으로 실패시키지 않는다.

격리 방법:
1. `run.mjs`가 무시되는 repo-root `test-results/ux-fixture-*/apps/web`에 원본 app/src/public/pages/CSS/config를 복사. 설치된 의존성만 연결하고 `.env`와 `.next`는 복사하지 않음.
2. 임시 복사본의 server-only 읽기 경계 `src/entities/price/index.server.ts` 하나만 `fixture-price-server.ts`로 교체한다. 제품 소스 파일은 변경하지 않는다. 모든 가격과 기준 주는 단일 generation 파일 A/B와 동일 stat 함수로 계산, 요청별 stale 응답을 강제하지 않는다. 실제 Next 페이지·라우팅·컴포넌트·CSS·`/api/revalidate` 사용.
3. `DATABASE_URL`은 외부 DB와 관계 없는 불가능한 loopback 127.0.0.1:1 값으로 고정한다. 임시 Next 서버는 임의 loopback 포트(127.0.0.1)로만 열고 테스트 종료 시 종료한다. 로컬 테스트 revalidate secret만 사용. 실제 DB/배포/운영 API를 쓰지 않는다.
4. 실제 production Next webpack build부터 동작시켜 baseline 4개를 먼저 실행(기존 suite와 기존 assertion 그대로). 그 뒤 새로운 suite의 mobile Chromium 390×640, ko-KR/KST, 직렬/재시도 없이 실행.
5. `apps/web/test-results/ux-review/` 아래 실패별 PNG·error-context.md·trace.zip, `test-results/ux-fixture-*/red-report.json`에 JSON 결과. 임시 앱 디렉터리는 루트 ignored 경로로 분리되어 기존 Playwright output 청소 및 제품 TypeScript 검사에서 제외된다. 원래 작업트리나 사용자 데이터 변경 없음.

## 실제 실행 결과

2026-12-23 16:39~16:42 KST, Next 16.5.0 webpack, Playwright 1.65.1, Windows Chrome headless; 원격 develop SHA 동일 확인. build 173/173 static pages; 마지막 `pnpm --filter @priceview/web typecheck` exit 0.
- baseline: `group.spec.ts:27` 시장 유형 선택 유지, `home.spec.ts:9` 홈 기준/품목, `home.spec.ts:18` 분류 클릭, `proposals.spec.ts:13` 검색→그룹 URL **4 passed(5.2s)**.
- review: `review.spec.ts` **12 failed, 1 passed (2.2m), exit 1**, JSON stats expected=1 unexpected=12 skipped=0 flaky=0. 정상 E2E 성공 후 신규 assertion 12개 실제 실패.

| 리뷰 ID | 테스트 줄 | 기대 | 실제 결과 |
| --- | ---: | --- | --- |
| UX-02 | 16 | 홈의 전체 시장 추천에서 동일 시장/금액 상세로 열리거나 전체 시장 기준이 명확히 표시 | FAIL: 전체 가격 4,579원, 이전 저장 대형마트 선택 → 실제 4,208원, 범위 안내 없음(false) |
| UX-03 | 39 | 상세의 등락에 직전 4주 대비 문구 | FAIL: +1.3%, 평소 2% 저렴, 기준 현재 창만 존재. '직전 4주 대비' 없음 |
| UX-03 | 47 | 구별 등락 열의 직전 4주 대비 | FAIL: -10.3%, '낮은 가격 순'만 있고 비교 기준 누락 |
| UX-04 | 55 | 검색 '고구마'에 개별 품목명이 직접 맞는 결과 우선 | FAIL: 첫 결과 감자 100g |
| UX-04 | 65 | 호박고구마를 선택하면 해당 카드의 주요 정보가 바로 보임 | FAIL: 390×640 뷰포트에서 카드 y=555.53~719.30, scrollY=0, viewport 포함률 0.51579 < 0.8 |
| UX-04 | 79 | 검색 결과 외부 클릭 후 팝오버 닫힘 | FAIL: listbox 계속 visible |
| UX-04 | 89 | 검색 ArrowDown이 활성 결과/포커스를 지정 | FAIL: 활성 결과/목록 포커스 false |
| UX-05 | 103 | 생활용품 짧은 패널에 타 탭의 큰 공백이 남지 않음 | FAIL: panel=1013.125px, 마지막 타일 뒤 684.75px, padding=40px, 보수적 상한 120px 초과 |
| UX-05 | 120 | 선택하지 않은 분류의 링크는 접근성 탐색 대상 아님 | FAIL: 채소 선택 중 과일 링크의 접근 가능 role count=1(기대 0) |
| UX-05 | 129 | 채소 탭 ArrowRight 시 다음 과일 탭 포커스 또는 선택 | FAIL: focused=false, selected=false |
| UX-06 | 163 | 홈 기준 기간 13px 텍스트 명암 대비 ≥4.5 | FAIL: 실제 computed color rgb(122,122,122) / rgb(236,237,239), **3.664215132091104** |
| UX-06 | 172 | 홈 가격 비쌈 15px 텍스트 명암 대비 ≥4.5 | FAIL: 실제 rgb(241,34,34) / rgb(228,230,233), **3.3641716253955964** |
| UX-01 | 181 | 주간 A→B 전이 뒤 홈·상세·구별 가격 기준 및 값 일치 | **PASS**: 초기 A 11/16~12/13 및 4,579원, 단일 fixture B 변경+실제 로컬 revalidate route 성공→새 홈 B 11/23~12/20 및 4,694원→상세 B 4,694원, 구별 B 마포구 4,694원. **공개 배포 기준 주 혼재 현상은 이 로컬 조건에서 재현되지 않음** |

UX-01 공개 화면 1회 이상 현상은 원인 미확정이다. 임의로 이전 응답을 mock하여 실패시키는 것은 실제 원인 검증이 아니므로 하지 않았다. 지금은 출발 경로(A 방문/구별 화면 warm cache, 동일 데이터 경계 B 변경, 실제 revalidate, 새 홈 B 도착 확인, 링크로 상세 및 구별 순서)에서 정상임을 확인하는 재발 방지 검증이다. 운영 경로의 RSC/캐시/프리페치/배포 특유 조건은 추가 재현이 필요하다. 공개 사이트 1회 오류가 사라졌다고 해석해서도 안 된다.

## 이후 기준

구현 후 동일 명령 재실행으로 **기존 4개 + 신규 13개 전부 통과**를 확인한다. 성공/실패는 UI에서 읽은 실제 내용, geometry, 접근 가능한 role 및 computed style로 판단한다. 이번 작업은 테스트/근거만 추가하고 제품 오류를 수정하거나 PR을 병합하지 않는다.
