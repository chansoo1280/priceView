# 사용자 화면 전후 시각 회귀 검증

## 목적 및 기준

- 성능 후속 개선(36305d7e)으로 인해 기존 UI가 의도치 않게 달라지는지 확인합니다. 기준은 실제 변경 전 소스 a01903c1(이미 12/31 헤더/스와이프 개선이 반영된 상태)이며, 그 이전 의도된 디자인 변경을 되돌리는 검사가 아닙니다.
- 동일한 브라우저·OS·폰트·뷰포트·DPR·언어·시간·합성 데이터에서 이전 버전과 신규 버전을 각각 production build합니다. 스크린샷은 PR base로만 생성하며 head가 기준 이미지를 변경할 수 없습니다.
- 운영 DB/Neon 및 실제 수집 작업을 연결하지 않습니다. 허용된 합성 adapter 외에는 실제 DB client를 사용하지 않으며 dummy loopback DATABASE_URL, 고정 날짜 및 외부 브라우저 요청 차단을 적용합니다.

## 범위

| 범위 | 상태 |
|---|---|
| 24개 Next UI route template | KO/EN/JA 각각 8종: 첫 방문, 자치구 홈, 품목군 상세, 품목별 자치구 비교, 설정, 사용 안내, 라이선스, 개인정보 |
| 공통 화면 | 404, standalone offline/retry, native bridge 모의 설정/업데이트 |
| 온보딩 | 안내 3장, 위치 서울 외/거부, 자치구 선택 후 홈 |
| 홈 | 마포/서울, 6개 카테고리, 즐겨찾기 비어 있음/저장됨, 스크롤 sticky, 검색 결과 있음/없음, 가격 동향 모달, 실제 브라우저 offline 배너 |
| 상세 | 전체·전통시장·대형마트, 가격 그래프 펼침, 즐겨찾기 다시 접근, 서울 전체 상세 |
| 자치구 비교 | 세 시장 유형, 25개 자치구 행, 스크롤 및 링크 이동 |
| 설정 | 기여자/AI 도우미 모달 및 복사 상태, 개인정보, 안내 3장, 라이선스 펼침 |
| Native-like web | Android optional/required/ready, iOS 설정 UI (모의 bridge, 실제 기기 아님) |

**57개 사용자 흐름, 버전당 399개 스크린샷**: KO/EN/JA × 5개 흐름 × 3개 화면 크기 및 native-like web 4개 × 3개 크기. 320×568 / 390×844 / 1280×844, DPR1, light, reduced motion, KST. 지역/품목의 모든 데이터 조합을 캡처하는 것은 아니며 동적 경로는 대표 마포/서울, 감자·고구마 및 비교 화면으로 검증합니다. 25개 비교 행은 모두 확인합니다. 실제 OS 권한/키보드/설정 화면, 실제 WebView/WKWebView, 사용자 시스템 폰트 차이 및 동적 애니메이션 중간 프레임은 별도 기기 E2E와 성능 측정 영역입니다. 개발자용 API JSON/OpenAPI 및 외부 CDN Swagger 표시는 사용자 UI 비교 범위 밖이며 기존 API 테스트를 유지합니다.

페이지 캡처 전 폰트 및 이미지 로딩, 활성 탭의 위치/높이와 수평 overflow 없음, 실제 visible/accessibility 이름·선택 레이블·현재 URL을 확인합니다. 탭/온보딩은 임시 DOM 높이 변동에 의한 fullPage 캡처 오차가 있어 안정된 화면 viewport를 캡처하며, 홈/상세/비교/설정 등 전체 컨텐츠 대표 화면은 fullPage로 검증합니다. 누락되거나 새 경로가 추가되면 inventory/manifest가 실패합니다.

기준 버전 자체를 반복 캡처할 때에도 320px SVG 모서리에서 6~27픽셀의 미세 색상 차이를 확인했습니다. GPU 비활성화만으로 엄격 threshold 0에서 해결되지 않아 color threshold 0.04 (Playwright YIQ), maxDiffPixels 0으로 설정합니다. **마스킹 없음, threshold 초과 픽셀 한 개도 허용하지 않음**. PNG SHA-256 일치 수는 별도 기록합니다. 비교 통과는 모든 PNG 바이트 동일을 의미하지 않습니다.

## CI 및 재현

- 기존 Check PR workflow의 visual-regression job으로 true base/head SHA를 독립 checkout하고 각각 lockfile 설치합니다. 하나의 Chromium, 동일 runner·fonts-noto-cjk 및 fixture를 사용합니다.
- 격리된 두 Next production 서버(127.0.0.1:3231/3232)에 접속합니다. smoke 응답, UI route inventory, base 57 흐름, head 57 흐름 순으로 시행합니다.
- base는 --update-snapshots=all, head는 --update-snapshots=none. 누락 이미지, 차이, 외부 요청, 예외, 가로 overflow, route 범위 이탈은 실패입니다. 실패한 head도 manifest를 작성하고 expected/actual/Playwright diff, HTML report, 빌드·서버 로그를 14일 보관합니다. 기존 CI auto-merge는 Check workflow 결과를 기다리므로 성공 없는 병합을 허용하지 않습니다.
- 로컬 재현은 별도 clean detached worktree 두 곳에 prepare-visual-fixture.mjs를 적용하여 두 앱을 빌드하고 실행합니다. synthetic fixture는 PV_VISUAL_VARIANTS=1일 때만 혼합 변화율/누락 데이터 포함; 이전 성능 검증의 데이터는 변경하지 않습니다. 진짜 .env가 있는 작업트리는 거부합니다.
- 앱 실행 환경: NEXT_TELEMETRY_DISABLED=1, PV_VISUAL_VARIANTS=1, TZ=Asia/Seoul, DATABASE_URL=postgresql://unused:unused@127.0.0.1:1/synthetic.
- 검사 환경: VISUAL_ARTIFACTS=<절대 경로>, VISUAL_PHASE=base|head, VISUAL_BASE_URL=http://127.0.0.1:3231|3232. 후보의 apps/web에서 pnpm exec playwright test --config=playwright.visual.config.ts --update-snapshots=all|none 실행. 이후 node scripts/visual-manifest.mjs <절대 경로>로 399 쌍과 SHA-256을 확인합니다.

## 결과

로컬 Windows production 합성 빌드: 양쪽 281/281 경로 생성 성공. 기준 a01903c1: 57/57 흐름 성공, 399 기준 이미지 생성. 후보 비교 결과는 아래 후속 기록에서 확인합니다. 원격 CI는 아직 푸시/실행하지 않았으므로 성공 여부를 보장하지 않습니다.

후보 36305d7e: **57/57 PASS (2.1분), 399/399 화면 비교 성공**, 누락/추가 0, 390 PNG byte-identical, 9 PNG 미세 차이(YIQ threshold 0.04 초과 픽셀 0, 비교 통과). 기준 57/57 PASS (2.1분), 총 114개 흐름. 9개는 desktop-1280의 ja/ko intro-2, ko group-chart-open/group-market-2; mobile-320 en/ja home-mapo; mobile-390 ko/en/ja intro-to-home입니다. 의도치 않은 유의미한 화면 차이는 검출되지 않았습니다. Visual route inventory 24+offline.html, Typecheck, FSD lint, diff check 통과.

검사가 실제로 차이를 탐지하는지 확인하기 위해 후보 모바일 390px 홈에 테스트 내에서만 header 빨간색/h1 파란색을 적용하는 negative probe를 시행했습니다. **32,768픽셀 차이(약 7%), exit 1**, expected/actual/diff 3장 생성. 테스트 임시 코드 제거, 실제 소스 및 기준 이미지 변경 없음.

로컬 증적: apps/web/test-results/visual-20270101-final/manifest.json 및 base-report/head-report, expected/actual; negative probe: apps/web/test-results/visual-20270101-probe-colored/head-test-results. 이 폴더들은 Git에 커밋하지 않습니다. 원격 PR 실행 시 같은 형식으로 artifact에 보관됩니다.
