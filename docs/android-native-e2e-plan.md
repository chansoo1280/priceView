# priceView Android 앱 네이티브 기능 E2E 테스트 계획

- 작성일: 2026-12-03
- 상태: 결정 완료 (2026-12-03), 구현 전
- 범위: Capacitor 안드로이드 앱(`apps/android`, 패키지 `io.github.chansoo1280.priceview`)의 **네이티브 기능만** 자동 테스트
- 관련 문서: `docs/android-e2e-plan.md` 1장(네이티브 기능 정의), 1-7(수동 체크리스트), 2-5(앱 자동 테스트는 후속으로 미룸)

> 2026-12-31: iOS 개발용 시뮬레이터 테스트가 추가되었다. 공통 웹과 각 플랫폼의 실제 네이티브 검증 차이·최종 합격 증거는 [스펙 009](specs/009-ios-development/specification.md)를 참조한다. 본 계획서의 Android 시나리오와 iOS 시나리오의 동일성을 뜻하지 않는다.

## 0. 목표와 범위

`docs/android-e2e-plan.md` 1-7의 수동 체크리스트 중 **기기에서만 확인할 수 있는 것**을 자동화해, 앱 빌드나 `NativeBridge`, 오프라인 화면을 고칠 때 Pixel 9 에뮬레이터에서 명령 한 번으로 확인할 수 있게 함.

### 0-1. 웹 E2E(Playwright, `apps/web/e2e`, 38개)와 나누는 기준
웹 E2E는 브라우저에서 흉내 낼 수 있는 것을 이미 검증함. 앱 E2E는 같은 화면 동작을 다시 검증하지 않고, **진짜 안드로이드 시스템이 끼어드는 부분**만 검증함.

| 기능 | 웹 E2E가 이미 검증 | 앱 E2E가 새로 검증 |
|---|---|---|
| 위치 | 브라우저 Geolocation 경로: 서울 안/밖/권한 없음 문구, 저장 (`start.spec.ts`) | 시스템 권한 창에 **정확한/대략적 위치** 선택지가 있는지, 허용/거부/다시 묻지 않음/위치 서비스 꺼짐, 네이티브 플러그인 경로로 구 이동 |
| 상태바, safe area | `--safe-area-inset-*`를 주입하면 헤더와 띠가 그만큼 밀리는지 (`offline.spec.ts` safe area) | 실제 기기에서 값이 들어오는지, 상태바 뒤가 `#ecedef`인지, 아이콘이 어두운지(다크 모드 포함), 헤더 글자가 상태바와 겹치지 않는지 |
| 뒤로 버튼 | 화면 안 뒤로 버튼(`BackButton`)만 (`group.spec.ts`, `settings.spec.ts`) | 하드웨어/제스처 뒤로: 홈 토스트, 2초 안 두 번째에 종료, 2초 뒤엔 다시 토스트, 다른 화면은 뒤로, 기록 없으면 홈 |
| 오프라인 화면 | `/offline.html` 열림, 오프라인 다시 시도 안내 (`offline.spec.ts`) | 앱이 **실제로** `errorPath`로 묶음 사본을 띄우는지, 연결 복구 시 자동 재시도로 마지막 화면 복귀, 오프라인 화면에서 두 번 눌러 종료 |
| 연결 끊김 띠 | `context.setOffline`으로 띠 표시/사라짐 | 기기 네트워크를 끊었을 때 웹뷰가 `offline` 이벤트를 받아 띠를 띄우는지 (1개 시나리오만) |
| 세로 고정 | 없음 | 기기를 가로로 돌려도 세로 유지 |

가격 숫자, 품목군 목록, 즐겨찾기 등 화면 내용은 검증하지 않음 (웹 E2E 몫).

## 1. 도구 비교

| 항목 | A. Maestro | B. Playwright `_android` | C. Appium (UiAutomator2) | D. Espresso / UIAutomator (Gradle 계측 테스트) |
|---|---|---|---|---|
| 작성 언어 | YAML 흐름 + 선택적 JS | TypeScript (웹 E2E와 같음) | JS/TS (WebdriverIO 등) | Java/Kotlin |
| 상태 | 정식, 활발히 유지 (CLI 2.x, Android 17 지원) | **실험적 API** (`_android`) | 정식, 무거움 | 정식 (Google) |
| 웹뷰 안 요소 | 접근성 트리로 글자 찾기 (`androidWebViewHierarchy: devtools` 옵션도 있음) | CDP로 웹뷰 페이지에 직접 붙어 DOM, 계산된 스타일까지 검사 | 웹뷰 컨텍스트 전환 + chromedriver 버전 맞추기 필요 | Espresso-Web으로 가능, 코드량 많음 |
| 시스템 창 (권한 창) | 기본 지원 (`id:`로 버튼 지정) | `device.tap({ res: … })`로 가능 | 가능 | UIAutomator로 가능 |
| 뒤로 키, 비행기 모드, 위치 조작 | `back`, `setAirplaneMode`, `setLocation`, `launchApp permissions` 내장 | `device.shell("input keyevent 4")` 등 adb 명령 직접 | adb/Appium 명령 | 테스트 코드에서 `UiDevice` |
| 픽셀 검사 (상태바 색) | 스크린샷만, 판정은 별도 스크립트 | `device.screenshot()` + 같은 스크립트 안에서 판정 | 스크린샷 + 별도 판정 | 비트맵으로 직접 판정 |
| 설치 (Windows) | Java 17+ 와 CLI 압축 파일 (WSL 불필요). Android Studio의 JBR 사용 가능 | 이미 있는 Playwright로 끝 | Appium 서버 + 드라이버 + Node | Gradle에 의존성 추가 |
| 앱 코드 변경 | 없음 | 없음 (디버그 빌드는 웹뷰 디버깅이 켜져 있음) | 없음 | `androidTest` 소스 추가, 앱 빌드에 묶임 |
| 흔들림(flaky) | 자동 대기, 재시도가 기본 | 웹뷰 재연결(오프라인 화면 전환 시 페이지가 바뀜) 처리 필요 | 설정이 많아 흔들림 많음 | 낮음, 대신 작성 비용 큼 |

검토 결과
- **C(Appium)**: 이 앱 규모에 비해 서버, 드라이버, chromedriver 버전 맞추기 부담이 큼. 제외.
- **D(Espresso)**: 앱 코드와 함께 컴파일되어 단단하지만, 테스트 대부분이 웹뷰 안 글자 확인이라 작성량이 가장 많음. 제외.
- **A(Maestro)** 와 **B(Playwright `_android`)** 가 후보.
  - A는 시스템 창, 뒤로, 비행기 모드 같은 기기 조작이 목적에 딱 맞고 흐름 파일이 읽기 쉬움. 픽셀/좌표 판정만 작은 Node 스크립트로 보완.
  - B는 도구가 하나로 끝나고 기존 Playwright 경험을 그대로 씀. 다만 실험적 API이고, 앱이 원격 웹 ↔ 묶음 오프라인 화면을 오갈 때 웹뷰 페이지를 다시 잡아야 해서 오프라인 시나리오가 까다로움.

**추천: A. Maestro + 작은 Node 판정 스크립트(adb 스크린샷, uiautomator 덤프).** (결정 1)

## 2. 테스트 대상 빌드와 웹 주소

앱은 배포된 웹(`WEB_URL = https://price-view.vercel.app`)을 불러오고, 뒤로 버튼과 연결 끊김 띠는 **웹 코드**(`NativeBridge.tsx`)에 있음. 그래서 "앱이 어느 웹을 띄우는가"가 테스트 결과를 바꿈.

| 방식 | 내용 | 장점 | 단점 |
|---|---|---|---|
| a. 운영 주소 그대로 | 디버그 APK를 그대로 사용 | 설정 없음, 사용자가 보는 그대로 | PR에서 바꾼 `NativeBridge`나 웹 쪽 수정은 배포 전까지 검증 못 함 |
| b. 로컬 웹 빌드 | E2E용 빌드에서만 `server.url`을 `http://localhost:3000`으로 바꾸고 `adb reverse tcp:3000 tcp:3000`. `next build && next start`는 웹 E2E와 같은 방식 | PR의 웹 변경까지 앱 안에서 검증 | E2E용 빌드에만 평문 HTTP 허용(`server.cleartext`) 필요, 빌드에 DB 필요 |
| c. Vercel 프리뷰 주소 | PR 프리뷰 URL을 주입 | 실제 배포와 가장 가까움 | 프리뷰 완료를 기다려야 하고 배포 보호 설정에 따라 우회 토큰 필요 |

구현: `capacitor.config.ts`의 `server.url`을 환경 변수(예: `PRICEVIEW_WEB_URL`)로 덮어쓸 수 있게 하고, 이 값이 `http://localhost`일 때만 `cleartext: true`. 릴리스 빌드는 항상 기본값(운영 주소)을 쓰도록 `pnpm sync` 스크립트에서 막음. 묶음 오프라인 화면의 `HOME`도 같은 값으로 (`prepare-www.mjs`).

**추천: 로컬 실행은 a를 기본으로(빠름), CI와 `NativeBridge` 수정 PR은 b.** 같은 흐름 파일을 두 방식 모두에서 돌림. (결정 2)

## 3. 시나리오

표기: N-번호. "사전 조건"은 흐름 앞부분이나 공통 서브플로에서 맞춤. 권한 창 버튼은 기기 언어와 무관하게 리소스 id(`com.android.permissioncontroller:id/permission_allow_foreground_only_button`, `…permission_deny_button`)로 누름.

### 3-1. 상태바와 safe area
| # | 시나리오 | 확인 방법 |
|---|---|---|
| N-01 | 홈(`/mapo`)에서 상태바 영역 배경이 `#ecedef` | 스크린샷의 상태바 높이(시스템 `status_bar_height` 또는 uiautomator 덤프의 상태바 bounds) 안에서 아이콘을 뺀 대부분 픽셀이 `#ecedef` ±2 |
| N-02 | 상태바 아이콘이 어두움 | 같은 영역의 시계, 배터리 아이콘 픽셀 중 어두운 픽셀(밝기 < 40%)이 있고 흰 픽셀이 거의 없음 |
| N-03 | 다크 모드(`cmd uimode night yes`)에서도 아이콘이 어두움 | N-02와 같음 (웹은 밝은 테마만이라 `MainActivity`가 밝은 막대 스타일로 고정) |
| N-04 | 헤더 글자가 상태바와 겹치지 않음 | uiautomator 덤프에서 헤더 글자 노드("우리 동네 물가" 등)의 위쪽 좌표 ≥ 상태바 아래쪽 좌표 |
| N-05 | 동네 선택 화면, 설정 화면, 오프라인 화면도 N-01, N-04 | 같은 판정, 오프라인 화면은 "알고싶은 물가" 헤더 |
| N-06 | 3버튼 내비게이션에서 하단 "다시 시도" 버튼과 연결 끊김 띠가 내비게이션 바에 가려지지 않음 (선택) | `cmd overlay enable com.android.internal.systemui.navbar.threebutton` 후 버튼 노드 아래쪽 좌표 ≤ 내비게이션 바 위쪽 |

### 3-2. 위치 (정확한 위치와 대략적 위치, 네이티브 Geolocation)
| # | 시나리오 | 확인 방법 |
|---|---|---|
| N-10 | 매니페스트에 `ACCESS_COARSE_LOCATION`과 `ACCESS_FINE_LOCATION`이 모두 있음 (2026-12-20 변경, [스펙 005](specs/005-precise-location/specification.md)) | `adb shell dumpsys package io.github.chansoo1280.priceview`의 요청 권한 목록 (빌드 결과 검사, 에뮬레이터 동작 전) |
| N-11 | 첫 실행 소개 3장(동네 고르기)에서 "내 위치로 찾기" → 권한 창에 "정확한/대략적" 선택지가 있음 → 앱 사용 중에만 허용 → 마포구 홈 | `setLocation`(마포구청 근처 좌표) 후 진행, 권한 창에 정확한 위치 선택지가 있음, 이동 후 마포구 화면 글자 |
| N-12 | 거부 → "위치 권한이 없어요. 동네를 직접 골라 주세요." | 권한 창 거부 버튼 |
| N-13 | 두 번 거부(다시 묻지 않음 상태) 후 다시 누르면 권한 창 없이 같은 문구 | 권한 창이 뜨지 않음 |
| N-14 | 기기 위치 서비스 꺼짐 → "위치를 찾지 못했어요. 동네를 직접 골라 주세요." | `adb shell cmd location set-location-enabled false` |
| N-15 | 서울 밖 좌표(예: 부산) → "서울 안에서만 자동으로 고를 수 있어요." | `setLocation` |
| N-16 | 홈 화면의 위치 버튼("내 위치로 동네 찾기")도 권한 허용 상태에서 구 이동 | 권한 허용 상태로 `launchApp`, 다른 구 좌표 |

각 시나리오 앞에서 `pm reset-permissions` 대신 `launchApp: clearState: true` + 권한 초기화로 상태를 맞춤 (clearState는 localStorage의 우리 동네도 지우므로 필요한 경우 동네를 다시 고름).

### 3-3. 뒤로 버튼
| # | 시나리오 | 확인 방법 |
|---|---|---|
| N-20 | 홈에서 뒤로 한 번 → "한 번 더 누르면 종료됩니다" 토스트, 앱은 그대로 | 토스트 글자 보임 |
| N-21 | 이어서 2초 안에 한 번 더 → 앱 종료 | 앱 화면 글자 안 보임 + 판정 스크립트로 `dumpsys activity activities`의 resumed 활동이 이 패키지가 아님 |
| N-22 | 토스트가 사라진 뒤(2초 후) 다시 뒤로 → 종료되지 않고 토스트가 다시 뜸 | 토스트 사라질 때까지 대기 후 `back` |
| N-23 | 첫 실행 소개 1장(`/`)도 N-20, N-21과 같음 | `clearState` 후 첫 화면 |
| N-24 | 홈 → 설정 → 개인정보처리방침에서 뒤로 두 번 → 설정 → 홈 (종료 안 됨, 토스트 없음) | 화면 글자 |
| N-25 | 홈 ↔ 설정을 여러 번 오간 뒤 홈에서 뒤로 → 기록이 남아 있어도 토스트 (뒤로 가지 않음) | 토스트 보임, 화면 그대로 |
| N-26 | 기록이 없는 하위 화면에서 뒤로 → 우리 동네 홈 | N-33으로 설정 화면이 기록 없이 열린 상태에서 뒤로 → 우리 동네 홈 (토스트 없음) |
| N-27 | 첫 실행 소개 2·3장에서 뒤로 → 앞 장 (토스트 없음, [스펙 006](specs/006-intro-onboarding/specification.md)) | `back.yaml`: 2장에서 `back` 후 "이전" 버튼이 사라짐 |

### 3-4. 오프라인 화면과 연결 끊김 띠
| # | 시나리오 | 확인 방법 |
|---|---|---|
| N-30 | 비행기 모드로 앱 실행 → 묶음 오프라인 화면 ("인터넷에 연결되어 있지 않아요", "다시 시도") | `setAirplaneMode: enabled` 후 `launchApp` |
| N-31 | 오프라인 상태에서 "다시 시도" → "연결 확인 중…" → "아직 연결되지 않았어요" | 글자 순서 |
| N-32 | 오프라인 화면에서 연결 복구 → 버튼을 누르지 않아도 자동으로 우리 동네 홈 | `setAirplaneMode: disabled`, 홈 글자 대기 (최대 20초) |
| N-33 | 마지막 화면 복귀: 설정 화면에서 앱 종료(`stopApp`) → 비행기 모드로 다시 실행 → 오프라인 화면 → 복구 → 설정 화면 | `pv.lastPath` 동작, N-26으로 이어짐 |
| N-34 | 오프라인 화면에서 뒤로 한 번 → 토스트, 2초 안 한 번 더 → 종료 | N-20, N-21과 같은 판정 |
| N-35 | 앱 사용 중 비행기 모드 → 하단 "인터넷 연결이 끊겼어요" 띠, 복구 → 사라짐 | 뺌: 웹 동작이라 웹 E2E(`offline.spec.ts`)가 띠 표시와 위치를 모두 확인함 (네이티브만 검사하는 범위에 맞춤) |

비행기 모드 대신 `svc wifi disable` + `svc data disable`도 가능. Maestro의 `setAirplaneMode`가 사용하는 에뮬레이터 API 버전에서 동작하는지 구현 때 먼저 확인.

### 3-5. 화면 방향
| # | 시나리오 | 확인 방법 |
|---|---|---|
| N-40 | 자동 회전을 끄고 가로(`settings put system user_rotation 1`)로 바꿔도 앱은 세로 | 스크린샷 가로 < 세로, 또는 `dumpsys window`의 회전값 0 |

### 3-6. 제외한 것
- 스플래시, 아이콘, 외부 링크(브라우저/Play 스토어로 열림), 글꼴 크기 200%: 릴리스 전 수동 체크리스트(android-e2e-plan 1-7)에 남김
- 릴리스(R8 축소) 빌드: 4-3, 결정 6

## 4. 구조와 실행

### 4-1. 파일 배치 (안)
```
apps/android/e2e/
  README.md              실행 방법, 에뮬레이터 준비
  config.yaml            Maestro 설정 (흐름 순서, 공통 env)
  flows/
    _setup.yaml          애니메이션 끄기, 앱 상태 초기화, 동네 고르기 (서브플로)
    statusbar.yaml       N-01~N-05 (스크린샷을 남기고 판정 스크립트가 읽음)
    location.yaml        N-11~N-16
    back.yaml            N-20~N-26
    offline.yaml         N-30~N-35
    orientation.yaml     N-40
  checks/
    statusbar.mjs        스크린샷 픽셀 판정, uiautomator 덤프 좌표 비교 (pngjs 정도만 사용)
    package.mjs          N-10 권한 목록, N-21 앱 종료 판정
  run.mjs                에뮬레이터 확인 → APK 설치 → 기기 설정 → maestro test → checks
```
- `apps/android/package.json`에 `"e2e": "node e2e/run.mjs"` 추가. 실행: `pnpm --filter @priceview/android e2e`
- 기기 설정(`run.mjs`가 시작할 때): 애니메이션 배율 0, 화면 꺼짐 방지, 자동 회전 끔. 끝나면 원래대로
- 실패하면 Maestro 스크린샷과 로그를 `apps/android/e2e/output/`에 남김 (`.gitignore`)

### 4-2. 로컬 (Windows, Android Studio의 Pixel 9 에뮬레이터)
1. Android Studio에서 Pixel 9 AVD 실행 (API는 지금 쓰는 이미지 그대로. Google APIs 이미지 권장. Play 이미지는 adb 권한 조작 일부가 막힐 수 있어 확인 필요)
2. Maestro CLI 설치: GitHub 릴리스 압축 파일을 풀고 `bin`을 PATH에 추가, `JAVA_HOME`은 Android Studio JBR (WSL 불필요)
3. `pnpm --filter @priceview/android exec cap sync android` 후 `gradlew assembleDebug` (README와 같음)
4. `pnpm --filter @priceview/android e2e` (기본: 운영 주소, 2장 a) / `PRICEVIEW_WEB_URL=http://localhost:3000`이면 웹을 로컬에서 띄우고 b 방식
- 예상 시간: 전체 5~8분 (위치, 오프라인 시나리오의 대기 시간이 대부분)
- 키스토어(`~/.priceview`)는 쓰지 않음. 디버그 빌드만

### 4-3. GitHub Actions (비공개 저장소, 무료 월 2,000분)
- 러너: `ubuntu-latest`(x86_64). KVM을 켜는 udev 단계 후 `reactivecircus/android-emulator-runner@v2`로 에뮬레이터 실행. Linux 러너는 분 배율 1배 (macOS는 10배라 쓰지 않음). arm64 러너는 `/dev/kvm`이 없어 사용 불가
- 에뮬레이터: Google APIs x86_64 이미지 1개(API 35 또는 36), `profile: pixel_9`(없으면 가까운 Pixel 프로필). AVD 스냅샷과 Gradle을 캐시
- 순서: checkout → JDK, pnpm → (2장 b면) 웹 빌드와 `next start` → `cap sync` + `assembleDebug` → 에뮬레이터 부팅 → `adb reverse` → Maestro 설치 → `run.mjs` → 실패 시 `output/`을 아티팩트로 업로드
- 비밀값: 2장 b 방식일 때만 `DATABASE_URL`(웹 E2E와 같은 `API_KEY` 환경, `E2E_DATABASE_URL` 우선). 키스토어는 CI에 넣지 않음
- 예상 시간: 첫 실행 20분 안팎, 캐시가 찬 뒤 12~15분
- 예상 사용량: Android 관련 파일이 바뀐 PR이 월 10개면 약 150분 + 웹 E2E와 주간 수집. 2,000분 안에서 여유 있음. 다만 웹 PR마다 돌리면 웹 E2E(5~8분)의 두 배 이상이 더 들어감
- 흔들림 대응: 시나리오 단위 재시도 1회, 부팅 대기 시간 넉넉히, 실패 시 스크린샷 업로드

트리거 (결정 3)
| 방식 | 대상 | 월 예상 |
|---|---|---|
| ① PR + 경로 필터 (추천) | `develop`/`master` 대상 PR 중 `apps/android/**`, `apps/web/public/offline.html`, `apps/web/components/NativeBridge*`, `apps/web/shared/lib/native.ts`, `apps/web/shared/lib/location.ts`, 워크플로 파일이 바뀐 경우 + 수동 실행 | 수십~150분 |
| ② 수동 + 릴리스 전 | `workflow_dispatch`만. 앱 빌드를 올리기 전에 직접 실행 | 수십 분 |
| ③ 매주 한 번 | 주간 수집 뒤 운영 주소로 (2장 a) | 약 60분 |

## 5. 진행 순서
1. 결정 1~6 확정 (2026-12-03 완료)
2. (2장 b를 고르면) `capacitor.config.ts`, `prepare-www.mjs`에 웹 주소 덮어쓰기 추가, 릴리스 빌드에는 못 들어가게 막기
3. 로컬에서 Maestro 설치, `_setup` + 뒤로(N-20~N-26) 흐름부터 작성. 가장 단순하고 가치가 큼
4. 오프라인(N-30~N-35), 위치(N-10~N-16), 방향(N-40)
5. 상태바 판정 스크립트(N-01~N-05), (선택) N-06
6. `run.mjs`와 README, Pixel 9 에뮬레이터에서 3회 연속 통과 확인
7. `.github/workflows/android-e2e.yml` 추가, PR에서 통과 확인
8. android-e2e-plan 2-5와 1-7 체크리스트에서 자동화된 항목 표시

3~5는 흐름 파일이 서로 독립이라 나눠 진행 가능.

## 6. 결정 항목

모두 결정됨 (2026-12-03). 아래 결정 기록 참고. 당시 검토한 선택지:

| # | 질문 | 선택지 | 추천 |
|---|---|---|---|
| 1 | 테스트 도구 | A. Maestro + Node 판정 스크립트 / B. Playwright `_android`(실험적) / C. Appium / D. Espresso | **A**. 기기 조작(권한 창, 뒤로, 비행기 모드)이 내장되어 있고 정식 지원. 픽셀 판정만 스크립트로 보완 |
| 2 | 테스트 때 앱이 띄우는 웹 | a. 운영 주소 / b. 로컬 웹 빌드(`adb reverse`) / c. Vercel 프리뷰 | **로컬은 a, CI는 b**. PR의 `NativeBridge` 변경을 앱 안에서 검증하려면 b가 필요 |
| 3 | CI 실행 시점 | ① PR + 경로 필터 / ② 수동, 릴리스 전 / ③ 매주 | **①**. 관련 파일이 바뀔 때만 돌아 무료 시간 안에 들어옴. 처음 한 달은 사용량을 보고 조정 |
| 4 | 에뮬레이터 API 범위 | 로컬 Pixel 9 하나 + CI API 35/36 하나 / CI에 최소 API 26 또는 29 추가(매트릭스) | **하나씩만**. 최소 API는 릴리스 전 수동 체크리스트로. 매트릭스는 시간이 두 배 |
| 5 | 상태바 색, 아이콘 판정 방법 | 픽셀 판정 스크립트 / 기준 스크린샷과 비교 / 자동화 안 함(수동) | **픽셀 판정**. 기준 스크린샷은 시계, 배터리, 데이터 변화로 자주 깨짐 |
| 6 | 릴리스(R8 축소) 빌드도 자동 테스트할지 | 지금은 안 함(디버그만) / 디버그 키로 서명한 축소 빌드 변형(`e2eRelease`)을 추가해 같은 흐름 실행 | **지금은 안 함**. 업로드 전 수동 1-7 체크리스트에서 릴리스 빌드를 확인하고, 플러그인이 R8에 깨진 적이 생기면 추가. 실제 업로드 키는 어느 경우에도 CI에 넣지 않음 |

## 결정 기록

| # | 항목 | 결정 | 비고 |
|---|------|------|------|
| 1 | 테스트 도구 | Maestro + Node 판정 스크립트 (상태바 픽셀, 앱 종료, 권한 목록) | 2026-12-03 사용자 결정 |
| 2 | 테스트 때 앱이 띄우는 웹 | 로컬 실행은 운영 주소(a), CI는 로컬 웹 빌드(b). E2E 빌드에서만 `server.url` 덮어쓰기와 평문 HTTP 허용 | 2026-12-03 사용자 결정. 구현 메모 참고 |
| 3 | CI 실행 시점 | ① PR + 경로 필터(앱, `offline.html`, `NativeBridge`, `native.ts`, `location.ts`, 워크플로 파일) + 수동 실행. 흔들림 대비로 실패한 흐름만 1회 재실행, 에뮬레이터 부팅 실패도 1회 재시도 | 2026-12-03 사용자 결정 |
| 4 | 에뮬레이터 범위 | 로컬 Pixel 9 하나 + CI에 Google APIs x86_64 이미지(API 35 또는 36, Pixel 프로필) 하나. 최소 API는 릴리스 전 수동 체크리스트로 | 2026-12-03 사용자 결정 |
| 5 | 상태바 확인 방법 | 스크린샷 픽셀 판정 스크립트 (배경 `#ecedef`, 어두운 아이콘, 헤더 좌표 비교). 기준 스크린샷 비교는 안 함 | 2026-12-03 사용자 결정 |
| 6 | 릴리스(R8) 빌드 자동 테스트 | 지금은 안 함 (디버그 빌드만). 릴리스 빌드는 업로드 전 수동 체크리스트로 확인, 업로드 키는 CI에 넣지 않음 | 2026-12-03 사용자 결정 |

## 구현 메모 (2026-12-03)
- 로컬 웹 연결은 `adb reverse` 대신 `http://10.0.2.2:3200`(에뮬레이터에서 본 이 PC)을 씀. `adb reverse`로 연결한 localhost는 비행기 모드에서도 끊기지 않아 오프라인 시나리오를 확인할 수 없었음. 10.0.2.2는 Android 17(API 37)에서 로컬 네트워크로 취급되어 WebView가 `ERR_LOCAL_NETWORK_PERMISSION_MISSING`으로 막으므로, **디버그 빌드에만** `ACCESS_LOCAL_NETWORK` 권한과 평문 HTTP를 넣고 러너가 권한을 줌 (`apps/android/android/app/src/debug`). 릴리스 빌드는 동기화된 `server.url`이 `WEB_URL`이 아니면 빌드가 실패함
- 상태바, safe area 판정은 스크린샷 픽셀과 함께 WebView DevTools(디버그 빌드)로 `--safe-area-inset-top`, 헤더 위치를 직접 읽음 (`apps/android/e2e/checks/native.mjs`). 권한 목록(N-10), 세로 고정(N-40)도 같은 스크립트. 앱 종료(N-21)는 Maestro에서 앱 화면 글자가 사라졌는지로 판정
- 2026-12-03 현재 운영 사이트에는 develop의 앱용 웹 변경(`viewport-fit=cover`, `NativeBridge`)이 배포되지 않아, 운영 주소로 돌리면 상태바와 뒤로 버튼 시나리오가 실패함. develop을 master로 배포하기 전까지 로컬에서도 `--web local`로 확인
- CI: `.github/workflows/android-e2e.yml`, API 36 Google APIs x86_64 이미지, `pixel_9` 프로필

## 테스트가 찾은 앱 문제 (2026-12-03, Pixel 9 API 37 에뮬레이터)
테스트에서는 해당 단계를 빼고 흐름 파일에 이유를 적어 둠. 고치면 단계를 되살림.

| # | 문제 | 원인 | 영향 |
|---|---|---|---|
| N-33, N-26 | **고침 (2026-12-03)** 오프라인 화면에서 다시 연결되면 마지막 화면이 아니라 항상 우리 동네 홈으로 감 | 오프라인 화면은 `https://localhost`(앱 묶음) 출처라 사이트 출처의 localStorage `pv.lastPath`를 읽지 못함. 수정: `MainActivity`가 사이트 경로를 이동할 때마다(클라이언트 이동 포함) 앱 저장소에 기억하고 `window.PriceViewApp.lastPath()`로 오프라인 화면에 넘김 | 테스트 단계 되살림 |
| N-34 | **고침 (2026-12-03)** 오프라인 화면에서 뒤로를 눌러도 토스트가 안 뜨고 앱이 종료되지 않음 | Capacitor가 브리지 스크립트를 사이트 출처(`server.url`)에만 넣어서 오프라인 화면에는 `window.Capacitor`가 없음. 수정: 오프라인 화면일 때만 `MainActivity`가 뒤로를 직접 처리 (첫 번째는 화면의 토스트, 2초 안 두 번째는 종료) | 테스트 단계 되살림 |
| N-13 | "허용 안함" 뒤 다시 "내 위치로 찾기"를 누르면 버튼이 "위치 찾는 중…"에 머물고 권한 창이 약 20초 뒤에 뜸 | 미확인 (에뮬레이터만의 현상일 수 있음) | 실제 기기에서 확인 필요 |
| N-15 | 서울 밖 좌표로 바꿔도 바로 직전 위치(10분 이내)가 쓰임 | 플러그인 호출의 `maximumAge: 10분` (의도된 설정이었으나 2026-12-20 1분으로 줄임, [스펙 005](specs/005-precise-location/specification.md)) | 문제 아님. 서울 밖 문구는 웹 E2E가 검증 |
| - | 운영 사이트에 앱용 웹 변경이 아직 없음 (구현 메모 참고) | develop 미배포 | 배포 전까지 앱 상태바, 뒤로 버튼이 계획대로 동작하지 않음 |

N-26, N-33, N-34는 `MainActivity` 수정으로 해결하고 테스트에 되살림 (N-26, N-33은 `flows/offline.yaml`, N-34는 `checks/native.mjs`). 앱 업데이트가 필요한 수정이라 기존 설치본에는 다음 앱 버전부터 적용됨.

## 7. 위험과 확인할 것
- Maestro가 웹뷰 안 토스트(`role="status"` div)를 접근성 트리로 잡는지: 안 되면 `androidWebViewHierarchy: devtools` 설정
- `setAirplaneMode`가 쓰는 에뮬레이터 이미지에서 동작하는지, 비행기 모드 해제 뒤 웹뷰 `online` 이벤트까지 걸리는 시간
- 권한 창 리소스 id가 API 버전마다 같은지 (API 31+ 기준으로 작성, 다르면 서브플로에서 분기)
- 운영 주소(2장 a)로 돌릴 때 원격 웹 로딩 시간으로 인한 흔들림: 첫 화면 대기 시간을 넉넉히(20초)
- Play 스토어 이미지 에뮬레이터는 `pm`/`settings` 일부 명령이 막힐 수 있음: Google APIs 이미지 권장
