# 웹 E2E 테스트 (Playwright)

`docs/android-e2e-plan.md` 2장의 시나리오를 휴대전화 크기 Chromium(Pixel 7 에뮬레이션)에서 확인합니다.
데이터가 매주 바뀌므로 **가격 숫자는 검증하지 않고** 화면 구성, 이동, 기기에 저장되는 값만 봅니다.
품목군 슬러그와 품목 id는 화면의 링크에서 읽어 따라가므로 데이터가 바뀌어도 깨지지 않습니다.

| 파일 | 시나리오 (계획 2-3) |
|---|---|
| `start.spec.ts` | 1 첫 방문 소개 카드 3장(다음·이전·건너뛰기), 2 셀렉트로 동네 선택과 저장, 건너뛰면 서울 전체, 3 내 위치로 찾기 (마포구 좌표, 서울 밖, 권한 없음) |
| `home.spec.ts` | 4 홈: 카테고리 탭, 즐겨찾기 빈 안내, 동네 바꾸기, 설정 이동 |
| `districts.spec.ts` | 조회 구 우선·서울 전체 가로 전체·저장 동네 유지·직접 진입과 뒤로가기 |
| `group.spec.ts` | 5 품목군 상세(그래프, 시장 유형 유지, 즐겨찾기), 6 서울·우리 동네 요약과 25개 구 가격 비교표, 7 화면 안 뒤로 버튼 |
| `api.spec.ts` | 공개 API 응답이 `/api/openapi.json` 스키마와 일치, 404·CORS, `/api/docs` |
| `settings.spec.ts` | 8 설정 외부 링크 `target="_blank"`, 문의하기·버그 제보 GitHub 이슈 양식 링크, 도움을 주신 사람들 팝업, AI 비서 연결하기 팝업·복사, 개인정보처리방침, 사용자 가이드 앱 소개 다시 보기 |
| `errors.spec.ts` | 9 잘못된 주소는 404 |
| `offline.spec.ts` | 10 오프라인 화면(다시 시도, 아직 끊김 안내), 사용 중 끊김 띠, 11 safe area (`--safe-area-inset-*`를 넣었을 때 헤더와 띠 여백) |

모든 테스트는 페이지에서 잡히지 않은 오류(하이드레이션 오류 등)가 나면 실패합니다 (`fixtures.ts`).

## 로컬에서 실행

```sh
pnpm install
pnpm --filter @priceview/web exec playwright install chromium   # 처음 한 번
pnpm --filter @priceview/web e2e
```

- 저장소 루트 `.env`의 `DATABASE_URL`로 `next build` 후 `next start -p 3100`을 띄우고 테스트합니다.
  3100 포트에 이미 서버가 떠 있으면 그 서버를 씁니다.
- `E2E_NO_BUILD=1`: 빌드를 건너뛰고 이미 만든 `.next`로 실행
- `PLAYWRIGHT_BASE_URL=https://price-view.vercel.app`: 빌드 없이 배포된 사이트에 같은 테스트 실행
- `E2E_PORT`: 로컬 서버 포트 (기본 3100)
- `E2E_CHROMIUM_PATH`: 이미 설치된 Chromium 실행 파일을 쓸 때
- 실패하면 `test-results/`에 trace와 스크린샷이 남습니다. `pnpm exec playwright show-trace <trace.zip>`로 열어 봅니다.

## CI

`.github/workflows/e2e.yml`: `develop`, `master`로 가는 PR 중 `apps/web`, `packages/db`, 잠금 파일,
워크플로가 바뀐 경우와 수동 실행 때 돕니다. 실패하면 리포트와 trace를 `playwright-report` 아티팩트로 올립니다
(14일 보관). 수동 실행에서 `base_url`을 넣으면 빌드 없이 그 주소에 테스트합니다.

자동 PR/수동 기본 실행은 운영 DB 및 Neon 권한과 무관하게 합성 데이터로 격리합니다. CI 전용 checkout의 웹 DB adapter와 날짜 기본값을 두 파일만 덮어씁니다. 실제 DB client는 호출하지 않고 미지원 SQL shape은 실패합니다. API_KEY 환경이나 DB secret을 읽지 않으며 DATABASE_URL도 loopback의 연결 불가능한 포트만 사용합니다. 화면·탐색·저장·API 응답 스키마의 검증은 유지됩니다. 실제 DB의 SQL 동작·마이그레이션은 이 합성 adapter 테스트의 검증 범위가 아닙니다. iOS의 별도 PostgreSQL 합성 fixture와 기존 운영 smoke 검증 범위를 구분합니다.

- 자동 PR 검사에는 실제 운영/외부 DB를 사용하지 않습니다.
- 로컬에서도 합성 데이터 실행을 권장합니다: 별도의 clean detached worktree에서 `prepare-visual-fixture.mjs`를 실행하고 NEXT_TELEMETRY_DISABLED=1, PV_VISUAL_VARIANTS=1, DATABASE_URL=postgresql://unused:unused@127.0.0.1:1/synthetic를 명시합니다. 해당 worktree를 빌드해 E2E_NO_BUILD=1로 검사합니다. 사용자 원본 checkout에 합성 adapter를 덮지 않습니다.
- 명시적으로 배포 URL로 수동 smoke를 실행하는 옵션은 별도 목적이며 운영 시스템 접근 권한을 확인한 뒤 사용합니다. CI가 배포된 서비스의 환경변수를 읽지는 않습니다.

2027-01-01: 합성 production build에서 전체 웹 사용자 흐름 및 API contract 106/106 PASS (45초). 운영 서비스 연결하지 않음.
