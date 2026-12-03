# priceView Android 앱 마무리 + E2E 테스트 계획

- 작성일: 2026-12-03
- 상태: 초안 (구현 전, 4장 결정 필요 항목 확인 후 진행)
- 범위: (1) Capacitor 안드로이드 앱의 네이티브 기능 정리, (2) 웹(`apps/web`) E2E 테스트 추가
- 관련 문서: `docs/renewal-plan.md` 3-6, 3-7, 3-9, 진행 순서 6단계 / `docs/web-plan.md` 5장

## 0. 현재 상태 (PR #24 병합 기준)

| 항목 | 상태 | 위치 |
|---|---|---|
| 앱 구조 | 배포된 웹(`https://price-view.vercel.app`)을 로드, 오프라인 화면만 앱에 포함 | `apps/android/capacitor.config.ts` |
| 패키지명 | `io.github.chansoo1280.priceview` | `build.gradle`, `strings.xml` |
| SDK | minSdk 26, compileSdk/targetSdk 37 (Play 신규 앱 요구치 API 36 이상 충족) | `variables.gradle` |
| 네이티브 위치 | `@capacitor/geolocation` 설치, 웹 `lib/location.ts`가 앱 안에서는 플러그인을 씀 | **웹 재배포 전이라 앱에서는 아직 동작 안 함** |
| 오프라인 화면 | `errorPath: offline.html`, "다시 시도"는 배포 주소로 이동하도록 변환해 묶음 | `scripts/prepare-www.mjs` |
| 스플래시 | Android 12+ SplashScreen API, 아이콘 초록(#46A636) 배경 | `styles.xml`, `drawable/splash.xml` |
| 아이콘 | 기존 앱 아이콘으로 adaptive icon (전경 + 초록 배경) | `mipmap-*` |
| 상태바 | `EdgeToEdge.enable()`만 호출, 웹에는 safe area 처리 없음 | `MainActivity.java` |
| 뒤로 버튼 | `@capacitor/app` 설치만, 리스너 없음 | |
| 릴리스 서명 | `~/.priceview/keystore.properties`(저장소 밖)에서 읽음 | `build.gradle` |

먼저 할 일: 웹을 재배포해야 앱의 "내 위치로 찾기"가 네이티브 플러그인을 쓰게 됨 (앱은 배포된 웹 코드를 그대로 씀).

## 1. Android 네이티브 기능 정리

원칙: 앱은 껍데기만 유지하고 동작은 가능하면 웹 쪽 코드로 처리함 (앱 업데이트 없이 고칠 수 있음). 단, 오프라인 화면처럼 웹이 안 뜨는 상황에서도 동작해야 하는 것은 앱 쪽에 둠.

### 1-1. 위치 (네이티브 Geolocation)
- 웹 재배포 후 기기에서 확인할 것
  - 처음 누를 때 권한 창이 뜨고, 허용하면 해당 구로 이동
  - "대략적인 위치"만 허용해도 동작 (코드는 `coarseLocation` 허용도 받아들임)
  - 거부, "다시 묻지 않음" 후 재시도, 기기 위치 서비스 꺼짐 → 각각 안내 문구가 맞게 나오는지
  - 서울 밖 좌표(에뮬레이터 위치 조작) → "서울 안에서만…" 안내
- 권한 범위 검토: 자치구 판별에는 대략적 위치로 충분함. `ACCESS_FINE_LOCATION`을 빼고 `COARSE`만 두면 Play 심사와 권한 창이 단순해짐. 다만 Geolocation 플러그인이 두 권한을 모두 요구하는지 플러그인 버전 문서와 실제 동작으로 확인한 뒤 결정 (4장 결정 B)
- Play 데이터 보안 양식: 위치는 기기 안에서만 쓰고 전송하지 않으므로 "수집 안 함"으로 신고 가능. 개인정보처리방침 문구와 일치하는지 출시 전에 확인

### 1-2. 오프라인 화면
- `errorPath`는 **메인 프레임 로드가 실패할 때만** 쓰임. 확인할 상황
  1. 비행기 모드로 앱 실행 → 오프라인 화면
  2. 앱 사용 중 연결 끊김 → 다른 화면으로 이동: Next의 클라이언트 이동(RSC 요청)이 실패하면 전체 새로고침으로 바뀌고, 이때 오프라인 화면이 뜨는지 아니면 화면이 그대로 멈추는지
  3. 연결 복구 후 "다시 시도" → 배포 주소 첫 화면(`/`)으로 이동, 저장된 우리 동네로 다시 들어감
- 2번에서 멈춘다면 웹 쪽에 작은 처리 추가: 앱 안에서 `offline` 이벤트를 받으면 안내 띠를 보여주거나, 이동 실패 시 오프라인 화면으로 보냄
- 선택: `@capacitor/network`로 연결이 돌아오면 오프라인 화면에서 자동으로 다시 시도. 버튼이 있으므로 필수는 아님 (후속)
- 오프라인 화면에서 뒤로 버튼은 1-4 참고

### 1-3. 상태바와 내비게이션 바 (edge-to-edge)
문제: targetSdk 35 이상에서는 edge-to-edge가 강제되고(36부터는 끄는 옵션도 없음), `MainActivity`도 `EdgeToEdge.enable()`을 호출함. 웹에는 safe area 여백이 없어서 **헤더가 상태바 아래에 깔리고, 하단 내용이 내비게이션 바(제스처 바)에 가려질 수 있음**. 또 `StatusBar.setBackgroundColor`는 targetSdk 35 이상에서 효과가 없음.

계획 (Capacitor 8부터 코어에 들어간 SystemBars 기능 사용)
- 앱: SystemBars의 inset 처리를 `css` 모드로 두어 웹뷰에 `--safe-area-inset-*` CSS 변수가 들어가게 함 (Android WebView 140 미만에서는 `env(safe-area-inset-*)` 값이 부정확해서 생긴 우회책). 설정 키 이름은 Capacitor 9 문서와 `node_modules/@capacitor/core`의 system-bars 문서로 확인 후 적용
- 앱: 상태바 아이콘을 어두운 색(밝은 배경용)으로: `SystemBars.setStyle` 또는 테마의 `windowLightStatusBar`. 앱 테마에서 고정하면 웹 로드 전 스플래시 직후에도 맞게 보임
- 웹: `viewport`에 `viewportFit: "cover"` 추가, 상단 고정 헤더(`Header`, `MainHeader`)와 시작 화면에 `padding-top: var(--safe-area-inset-top, env(safe-area-inset-top, 0px))`, 페이지 하단에 같은 방식의 `bottom` 여백. 일반 브라우저에서는 값이 0이라 영향 없음
- 상태바 영역 배경은 웹이 그림: 헤더 배경(`$surface` #ecedef)이 상태바 뒤까지 이어지게 함. 시작 화면은 `$bg`
- 확인: 제스처 내비게이션과 3버튼 내비게이션, 노치(펀치홀) 기기, 가로 모드는 지원 안 함(세로 고정 검토, 1-6)

### 1-4. 뒤로 버튼 (하드웨어/제스처)
- 현재: `@capacitor/app`은 리스너가 없으면 웹뷰 기록이 있을 때만 뒤로 가고, 첫 화면에서는 아무 동작도 하지 않는다는 사용자 보고가 있음. 먼저 기기에서 실제 동작을 확인
- 원하는 동작
  - 웹뷰 기록이 있으면 뒤로
  - 기록이 없으면(우리 동네 홈 등 첫 화면) 앱 종료. 선택: "한 번 더 누르면 종료" 안내 (2초 안에 다시 누르면 종료)
  - 오프라인 화면에서는 바로 종료
- 구현 위치 (4장 결정 C)
  - 추천: 웹에 작은 클라이언트 컴포넌트(`NativeBridge`)를 레이아웃에 두고, 앱 안일 때만 `App.addListener("backButton", ({ canGoBack }) => canGoBack ? history.back() : App.exitApp())`. `lib/location.ts`처럼 `window.Capacitor.Plugins`를 직접 써서 웹 번들에 Capacitor 패키지를 넣지 않음. 앱 업데이트 없이 고칠 수 있음
  - 오프라인 화면은 웹 코드가 없으므로 묶음용 `offline.html`(prepare-www가 만드는 사본)에 같은 리스너를 한 줄 추가
  - 대안: `MainActivity`에서 `OnBackPressedCallback`으로 처리. 웹과 무관하게 동작하지만 고칠 때마다 앱 업데이트 필요
- 주의: 시작 화면 `/`는 `router.replace`로 우리 동네로 보내므로 기록에 남지 않음. 구별 가격 화면의 화면 안 뒤로 버튼(`BackButton`)과 하드웨어 뒤로가 같은 결과인지 확인
- 예측형 뒤로(Android 14+)는 지금 필요 없음 (애니메이션만 다름)

### 1-5. 스플래시와 아이콘
- 스플래시는 첫 프레임이 그려지면 사라지고, 그 뒤 원격 웹이 뜰 때까지 **흰 화면이 잠깐 보일 수 있음**
  - 1차: Capacitor 설정 `backgroundColor`를 웹 배경색(`#e4e6e9`)으로 지정해 흰 번쩍임을 없앰
  - 2차(선택): `@capacitor/splash-screen`을 `launchAutoHide: false`로 두고 웹 첫 렌더 후 `hide()`. 느린 망에서 스플래시가 오래 남는 대신 빈 화면은 안 보임. 타임아웃(예: 5초) 필수. 1차로 충분하면 생략
- 아이콘: Android 13+ 테마 아이콘을 위해 adaptive icon에 `<monochrome>` 레이어 추가 검토 (선택, 아이콘 단색 버전 필요)
- Play 등록물: 512×512 아이콘, 1024×500 그래픽 이미지, 휴대전화 스크린샷 2장 이상 (출시 준비 때, 기존 `docs/screenshots` 활용)

### 1-6. 그 밖에 점검할 것
| 항목 | 확인/처리 | 우선 |
|---|---|---|
| 외부 링크 | 설정의 데이터 출처 링크(`target="_blank"`), "리뷰 남기기"가 앱 안이 아니라 외부 브라우저/Play 스토어로 열리는지. Capacitor는 다른 호스트 이동을 외부로 넘기는 것이 기본이지만 `_blank` 처리는 기기에서 확인 | 높음 |
| 화면 방향 | 세로 고정 여부 (`android:screenOrientation="portrait"`). 가로 화면 레이아웃을 따로 만들 계획이 없으면 고정 추천 | 중간 |
| 글자 크기 | 시스템 글꼴 크기 130%~200%에서 카드, 탭이 깨지지 않는지 (웹뷰가 시스템 배율을 따름) | 중간 |
| 다크 모드 | 웹은 밝은 테마만 있음. 앱 테마가 Light 계열이라 웹뷰 자동 어둡게 처리는 안 걸리는지 확인 | 중간 |
| 릴리스 빌드 | `minifyEnabled true`인 릴리스 AAB를 실제 기기에 설치해 위치, 뒤로, 외부 링크 동작 확인 (R8로 플러그인이 깨지지 않는지) | 높음 |
| 버전 관리 | `versionCode`/`versionName`을 올리는 규칙 정하기 (업로드마다 versionCode +1) | 출시 때 |
| 백업 | `allowBackup="true"`: 웹뷰 localStorage(우리 동네, 즐겨찾기)가 백업됨. 민감 정보 없음, 그대로 둠 | 낮음 |
| 앱 링크 | `price-view.vercel.app` 링크를 앱으로 열기 (`assetlinks.json` 필요). 커스텀 도메인 결정 뒤로 미룸 | 후속 |
| 앱 버전 표시 | 설정 화면에 앱 버전(`App.getInfo`) 표시. 앱일 때만 | 낮음 |

### 1-7. 기기 확인 체크리스트
에뮬레이터(API 26, 34, 37) 한 대씩 + 실제 기기 1대, 디버그와 릴리스 빌드 각각.

1. 설치 후 첫 실행: 스플래시 → 흰 화면 없이 시작 화면, 상태바와 헤더가 겹치지 않음
2. 내 위치로 찾기: 허용/대략적 위치/거부/위치 꺼짐/서울 밖
3. 화면 이동 후 하드웨어 뒤로: 기록대로 돌아가고, 첫 화면에서 종료
4. 비행기 모드 실행 → 오프라인 화면 → 연결 후 다시 시도 → 우리 동네 홈
5. 사용 중 연결 끊김 → 이동 시 동작
6. 설정의 외부 링크, 개인정보처리방침
7. 제스처/3버튼 내비게이션에서 하단 내용이 가려지지 않음
8. 글꼴 크기 최대, 다크 모드 켠 상태

### 1-8. 무엇이 웹 재배포이고 무엇이 앱 업데이트인지
| 변경 | 웹 재배포 | 앱 다시 빌드 |
|---|---|---|
| 네이티브 위치 연결 (이미 코드 있음) | O | |
| safe area 여백, viewportFit | O | |
| 뒤로 버튼 리스너 (`NativeBridge`) | O | |
| SystemBars 설정, 상태바 아이콘 색, 웹뷰 배경색 | | O |
| 오프라인 화면 뒤로 버튼 | | O (`pnpm sync`) |
| 세로 고정, 모노크롬 아이콘, 권한 축소 | | O |

앱 쪽 변경을 한 번에 모아 비공개 테스트 빌드 하나로 올리는 것을 목표로 함.

## 2. E2E 테스트 (웹)

### 2-1. 도구: Playwright (`@playwright/test`)
- `apps/web`에 devDependency로 추가, 설정은 `apps/web/playwright.config.ts`, 테스트는 `apps/web/e2e/*.spec.ts`
- 브라우저: Chromium 하나 + 휴대전화 에뮬레이션(Pixel 계열 기기 프리셋). 사용자 대부분이 앱(안드로이드 웹뷰, Chromium 기반)이거나 모바일 브라우저이므로 충분함. WebKit(iOS 홈 화면 사용자)은 후속
- 실패 시에만 trace와 스크린샷 저장 (`trace: "retain-on-failure"`, CI 재시도 1회)
- 선택자는 역할과 보이는 문구(`getByRole`, `getByText`) 위주로 쓰고, 문구로 잡기 어려운 곳에만 `data-testid` 추가

### 2-2. 테스트 대상 서버
| 방식 | 장점 | 단점 |
|---|---|---|
| A. 로컬 `next build && next start` + Neon | 배포 전에 잡음, 실제 데이터 구조 그대로 | 빌드에 `DATABASE_URL` 필요, 데이터가 매주 바뀜 |
| B. 배포된 주소(Vercel 프리뷰/운영)에 실행 | 빌드 불필요, 배포 후 스모크로 좋음 | 배포 후에야 잡음 |
| C. CI에서 Postgres 컨테이너 + 고정 시드 데이터 | 값까지 검증 가능, 외부 의존 없음 | 시드 데이터와 집계 준비 작업이 큼 |

추천: A를 기본으로 하고, 같은 테스트를 `PLAYWRIGHT_BASE_URL`만 바꿔 B로도 돌릴 수 있게 만듦. 데이터가 매주 바뀌므로 **가격 숫자는 검증하지 않고** 화면 구조와 동작(목록이 비어 있지 않음, 이동, 저장)만 검증. C는 값 검증이 필요해질 때 후속.

- 품목군 슬러그나 품목 id는 테스트에 하드코딩하지 않고, 화면의 링크에서 읽어 따라감 (데이터가 바뀌어도 깨지지 않게)
- Neon 사용량: 빌드 한 번에 정적 페이지 약 70개 조회. 무료 한도에 큰 영향 없음. 가능하면 읽기 전용 DB 역할을 만들어 E2E와 웹에 사용 (4장 결정 E)

### 2-3. 시나리오
| # | 시나리오 | 확인 내용 |
|---|---|---|
| 1 | 첫 방문 `/` | 저장값 없음 → 동네 선택 화면, 25구 + 서울 전체 표시 |
| 2 | 동네 선택 | 구 선택 → `/mapo` 이동, localStorage `pv.district` 저장, 다시 `/` 열면 `/mapo`로 바로 이동 |
| 3 | 내 위치로 찾기 (브라우저 경로) | `grantPermissions(["geolocation"])` + 마포구 좌표 → `/mapo` / 서울 밖 좌표 → 안내 문구 / 권한 없음 → 거부 문구 |
| 4 | 홈 `/[gu]` | 카테고리 탭 전환, 품목군 카드가 1개 이상, 시장 유형 탭 전환 후 새로고침해도 유지 |
| 5 | 품목군 상세 | 카드 눌러 이동, 그래프(svg) 표시, 즐겨찾기 토글이 새로고침 후에도 유지되고 홈에 반영 |
| 6 | 구별 가격 | 26행(25구 + 서울 전체), 우리 동네 행 강조 |
| 7 | 화면 안 뒤로 버튼 | 기록 있으면 이전 화면, 주소로 직접 들어오면 우리 동네 화면으로 |
| 8 | 설정, 개인정보처리방침 | 열리고 외부 링크에 `target="_blank"` |
| 9 | 잘못된 주소 | `/nowhere`, `/seoul/nowhere`, `/items/0/districts` → 404 |
| 10 | 오프라인 화면 | `/offline.html` 열림, "다시 시도" 버튼 있음 |
| 11 | safe area (1-3 적용 후) | `--safe-area-inset-top`을 주입했을 때 헤더가 그만큼 내려감 |

- 함께 추가할 단위 테스트(`node --test`): `prepare-www.mjs`의 변환(다시 시도 버튼이 배포 주소로 바뀌는지), `lib/location.ts`의 `districtAt`(구 경계 안팎 좌표)
- 앱 안에서만 동작하는 경로(네이티브 위치, 하드웨어 뒤로)는 Playwright로 `window.Capacitor`를 가짜로 넣어 웹 쪽 분기만 검증할 수 있음 (선택)

### 2-4. CI에서 돌릴지
추천: 돌림. 다만 범위를 좁혀 무료 시간 안에 유지.
- 새 워크플로 `.github/workflows/e2e.yml`
  - 트리거: `develop`, `master` 대상 PR 중 `apps/web/**`, `packages/db/**`, 워크플로 파일이 바뀐 경우 + 수동 실행
  - 순서: checkout → pnpm 설치 → Playwright Chromium 설치(`playwright install --with-deps chromium`, 캐시) → `next build` → `next start` → 테스트 → 실패 시 리포트/trace를 아티팩트로 업로드
  - 비밀값: `DATABASE_URL`은 기존처럼 `API_KEY` 환경(environment)에서 읽음. 값은 로그에 찍지 않음. 포크에서 온 PR은 비밀값이 없으므로 건너뜀
  - 예상 시간 5~8분. 저장소가 비공개라 GitHub Actions 무료 시간(월 2,000분)을 씀. 주간 수집과 합쳐도 여유 있음
- 배포 후 스모크(선택, 후속): 주간 수집의 revalidate 직후 또는 Vercel 배포 완료 시 운영 주소에 1, 4, 6번만 실행해 빈 화면이나 500을 잡음
- 로컬 실행: `pnpm --filter @priceview/web e2e` (루트 `.env`의 `DATABASE_URL` 사용)

### 2-5. Android 앱 자동 테스트는 하지 않음
에뮬레이터를 띄우는 CI(Appium, Maestro 등)는 설정과 실행 시간이 크고, 앱이 웹을 감싸는 구조라 화면 동작은 2장 웹 E2E가 대부분 덮음. 앱 고유 동작은 1-7 체크리스트로 릴리스마다 수동 확인. 릴리스가 잦아지면 Maestro 도입 검토 (후속).

## 3. 진행 순서
1. 웹 재배포 (네이티브 위치 반영) 후 현재 APK로 1-7 체크리스트를 한 번 돌려 실제 문제 목록 확정
2. 웹 쪽 수정: safe area 여백, `NativeBridge`(뒤로 버튼), 필요 시 오프라인 이동 처리 → 재배포
3. 앱 쪽 수정: SystemBars 설정, 상태바 아이콘 색, 웹뷰 배경색, 오프라인 화면 뒤로, 세로 고정, (선택) 권한 축소, 모노크롬 아이콘
4. 릴리스 AAB로 1-7 체크리스트 재확인
5. Playwright 설정 + 시나리오 1~10 + 단위 테스트
6. `e2e.yml` CI 추가, PR에서 통과 확인
7. (선택) 배포 후 스모크
8. 이후는 renewal-plan 7단계: Play 개발자 계정, 비공개 테스트 14일

2~3과 5~6은 서로 독립이라 따로 진행 가능.

## 4. 결정 필요 항목 (추천안)
| # | 항목 | 추천 | 대안 |
|---|---|---|---|
| A | 상태바 처리 | SystemBars `css` 모드 + 웹 CSS 여백, 상태바 뒤는 헤더 색 | 네이티브에서 웹뷰에 여백(상태바 단색) |
| B | 위치 권한 | 플러그인이 허용하면 `COARSE`만 | 지금처럼 `FINE` + `COARSE` |
| C | 뒤로 버튼 구현 위치 | 웹 `NativeBridge` + 오프라인 화면 스크립트 | `MainActivity` 네이티브 처리 |
| D | 첫 화면 종료 방식 | 바로 종료 | "한 번 더 누르면 종료" |
| E | E2E 대상과 DB | 로컬 빌드 + Neon(가능하면 읽기 전용 역할), 숫자 검증 안 함 | 배포 주소만 / 시드 DB |
| F | CI 실행 | PR마다 웹 변경 시 실행 | 수동 실행만 |

## 결정 기록

| # | 항목 | 결정 | 비고 |
|---|------|------|------|
| - | 패키지명 | `io.github.chansoo1280.priceview` | 2026-12-03 확정, PR #24 |

## 후속 과제
- `@capacitor/network`로 연결 복구 시 자동 재시도 (1-2)
- 스플래시를 웹 첫 렌더까지 유지 (1-5)
- 모노크롬(테마) 아이콘 (1-5)
- 앱 링크(assetlinks.json), 커스텀 도메인 결정 후 (1-6)
- 배포 후 스모크 테스트, WebKit 테스트, 시드 DB 기반 값 검증 (2-2, 2-4)
- Maestro 등 앱 자동 테스트 (2-5)
