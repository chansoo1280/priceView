# iOS 개발 지원 및 플랫폼별 자동 검증 Specification

> 상태: **개발 구현 완료 / 확대된 일반 iPhone 시뮬레이터 CI 통과 / 배포 제외** · 2026-12-31 · develop `626f2b86912d899336ef31cdea20aed0375fbae6`
> 관련: [원격 웹 호환성](../003-remote-web-compatibility/specification.md) · [위치 정확도](../005-precise-location/specification.md) · [온보딩](../006-intro-onboarding/specification.md) · [Android 네이티브 E2E](../../android-native-e2e-plan.md) · [iOS 실행 안내](../../../apps/ios/README.md)

## 1. 목표와 범위

- iOS 개발용 Capacitor 9.2 SwiftUI/WKWebView 앱을 추가한다. 공용 Next.js 화면·API·가격 데이터·기존 Android 앱은 재사용한다. 신규 서버, DB, 구독 비용을 추가하지 않는다.
- 현재 완료 기준은 iOS 시뮬레이터 빌드와 정의된 XCTest/XCUITest 전부 통과이다. iOS 17+ 타깃, Xcode 27+ 개발 환경. 실제 검증은 Xcode 27.1 / iOS 27.2 Simulator이다.
- 앱스토어/정식 배포, TestFlight, 유료 개발자 계정, 실기기 서명은 현재 범위 밖이다. 원격 WebView 구성은 개발 전용이며 Release 컴파일을 차단한다. 운영 공용 웹 배포 정책은 스펙 003의 Android 범위를 유지한다.

## 2. 기능 요구사항

| ID | 공통/Android | iOS 개발 제공 방식 |
|---|---|---|
| FR-01 공용 화면 | 기존 Next.js 시작·홈·품목·설정·즐겨찾기와 API | 같은 브랜치의 Next 후보/데이터 연결. 네이티브 코드에서 가격 계산·DB 접근을 새로 만들지 않는다. |
| FR-02 위치 | Android 정확/대략 권한 요청 | iOS Geolocation의 앱 사용 중 권한 요청; 정확도는 OS 결정. 동네 판별은 기기 내부, 좌표 저장·전송 금지. 거절/실패 시 직접 동네 선택을 유지한다. |
| FR-03 앱 시작/저장 | 기존 localStorage, Android 마지막 경로 | 제한된 `pv.district`, `pv.favorites`, `pv.marketType`, `pv.lang` 및 검증된 마지막 경로를 UserDefaults에 보존하고 공용 저장소와 복원한다. 처음에는 소개, 기존 사용자는 저장 동네 홈. |
| FR-04 탐색 | Android hardware back와 2회 종료 | iOS 시스템 방식 + 웹 화면 내 뒤로/설정 버튼. Android `backButton`/`exitApp` 호출하지 않는다. |
| FR-05 버전/업데이트 | 현재/최신 버전, Google Play 업데이트 및 리뷰 | 앱 현재 버전만 표시. Google Play 관련 확인·리뷰 비노출. iOS 업데이트/스토어 연동은 미구현·범위 밖. |
| FR-06 오프라인 | Android error path 및 수동·자동 복구 | HTTP 실패에 로컬 번들 오프라인 안내, 검증된 마지막 경로로 재시도. 실제 로컬 TCP 연결의 단절·복구는 자동재시도 검증 완료. Wi-Fi/셀룰러 물리 단절은 아직 미검증이다. |
| FR-07 경계 | 공식 웹, 네이티브 외부 동작 제한 | WKWebView에서 정확한 HTTPS 공식 origin 또는 개발 loopback HTTP만 신뢰. 외부 링크는 사용자에 의한 허용 scheme만; 신뢰되지 않는 script/iframe 이동, URL 경로·저장 키 위조 차단. |
| FR-08 플랫폼 UI | Android 밝은 상태바/safe area/세로 방향 | iOS SwiftUI 컨테이너, safe area 및 밝은 스타일, 아이콘/스플래시와 한국어·영어·일본어 권한 설명. 일반 iPhone 실제 상태바 픽셀/안전 영역/다크 모드/landscape 검증 완료. 특수 Duo 기종/VoiceOver·키보드는 별도. |

## 3. 최초 플랫폼별 테스트 범위 및 당시 증거 (PR #108)

공용 웹 E2E는 양 플랫폼에서 재사용하는 웹 기능을 브라우저로 검증한다. 그렇다고 Android에서 검증한 기기 고유 시나리오가 iOS에서도 검증되었다는 의미는 아니다.

| 범주 | Android 네이티브 E2E 실제 검사 | iOS 실제 시뮬레이터 검사 | iOS 남은 검증(현재 완료 기준 제외) |
|---|---|---|---|
| 공용 화면 | 별도의 공용 Playwright E2E; Android 후보 앱에도 동일 웹 연결 | 실제 Next 후보: 첫 소개 건너뛰기 → 홈 → 설정 → 앱 종료 및 재실행 시 홈 | 추가 iOS UI 기능을 전부 개별 검사한 것은 아님 |
| 위치 | 네이티브 권한창 정확/대략, 허용·거부, 홈 위치 이동 및 위치서비스 비활성(실제 Android 에뮬레이터) | 메시지·로직 웹 검증, iOS Geolocation 구현 및 빌드 | CoreLocation 시스템 권한창, 허용/거부/정밀·대략 및 위치 변경 실제 사용자 경로 |
| 상태바/safe area/회전 | 픽셀 색·아이콘·다크모드·헤더 좌표, 세로 고정 | 컨테이너 구현 및 앱 표시 | 실제 iOS 픽셀/노치/홈 인디케이터, 회전, VoiceOver·키보드 |
| 탐색·종료 | 하드웨어 back, 두 번 종료·토스트, 설정 및 오프라인 뒤로 | 일반 앱 종료·재실행, Android 전용 리스너 분리(웹 호환 테스트) | iOS 화면 내 뒤로 버튼 독립 XCUITest; Android 하드웨어 종료 제스처는 적용하지 않음 |
| 오프라인 | 비행기 모드, 수동·자동 재시도, 마지막 설정 경로 복귀 | fixture HTTP503 → 실제 오프라인 페이지 → 재시도 → 마지막 마포 경로 | 실제 네트워크 단절/재연결 시 자동복구·연결 상태 띠 |
| 저장·신뢰 경계 | 기존 Android 마지막 경로 | XCTest 3개로 origin/path·로컬 오프라인 URL·허용 preference/scheme, fixture 사용자 동작으로 설정 저장 확인·금지 이동 차단 | 외부 링크 실제 Safari 전환, 저장소 삭제/OS별 복구 등 |
| 버전/스토어 | Play 정책 흐름은 공용 웹 E2E로 검증, Play 실제 스토어 전환은 Android 네이티브 범위 아님 | 설정 현재 버전 `1.0`, Android 업데이트 버튼 없음 실제 확인 | iOS 스토어 업데이트/출시 자체가 범위 밖 |

Android 실제 자동화는 `apps/android/e2e/README.md` 및 `checks/native.mjs`, `flows/back.yaml`, `offline.yaml`, `location.yaml`, `location-off.yaml`을 기준으로 한다(계획서 N-13/N-15 미구현, N-35 웹 E2E만). iOS 실제 시나리오는 `apps/ios/ios/App/AppTests/PriceViewPolicyTests.swift` 3개와 `AppUITests/PriceViewUITests.swift` 2개이다. fixture와 실제 서비스 웹을 구분한다. 브라우저 mock은 네이티브 합격 증거가 아니다.

## 4. 최초 CI 및 출시 판정 (PR #108)

- `.github/workflows/ios-e2e.yml`: PR 및 develop 변경 경로, 공식 표준 `xcode-27` Mac runner. native-boundary(독립 fixture, XCTest + XCUITest), candidate-web(기존 E2E DB 읽기, 실제 Next 후보 XCUITest) 순차 실행. 후보 웹은 fork에서 비밀값 없이 실행하지 않는다. 시뮬레이터는 `CODE_SIGNING_ALLOWED=NO`, 개발자 유료 계정·정식 배포 없음.
- 최종 [iOS CI 전체 PASS](https://github.com/chansoo1280/priceView/actions/runs/52905368581): 검증 커밋 `02770c5c23d5be56a6078984219ccfbd4af98941`, native-boundary 18m24s, candidate-web 20m0s; XCTest 3/3, XCUITest 2/2. `testOnboardingHomeSettingsAndRelaunch` 120.309초, `TEST SUCCEEDED`. [Android CI PASS](https://github.com/chansoo1280/priceView/actions/runs/52905368641), [Web CI PASS](https://github.com/chansoo1280/priceView/actions/runs/52905368560), [Typecheck/unit CI PASS](https://github.com/chansoo1280/priceView/actions/runs/52905368706). 통합 후보 로컬 실제 DB 읽기 기반 Web E2E 104/104 PASS.
- [PR #108](https://github.com/chansoo1280/priceView/pull/108) develop 병합 커밋 `57ed57ec394223ba27933443e7ceb4dd80081b83`; 최종 CI 검증 커밋과 파일 tree 동일(`git diff --exit-code`). deploy/master 변경 없음.
- 실제 App Store 심사, 실제 iPhone 설치·서명, OS 버전별 테스트, 3절 남은 기기 시나리오는 현재 PASS에 포함되지 않는다. 필요 시 별도 사용자의 승인으로 범위를 확장한다. iOS 앱의 현 목표는 정의된 시뮬레이터 E2E 전체 통과로 충족했다.

## 5. 네이티브 E2E 확대 (추가 승인, 일반 iPhone 실제 CI 검증 완료)

- iOS 실제 시스템 권한: 허용/거부, 정밀/대략 UI 선택, 기기 지원 좌표를 XCUIDevice/XCUILocation으로 제공, OS 설정의 글로벌 위치 서비스 끄기(복구 포함). 좌표는 앱 외부로 보내지 않음. 실제 권한 창과 수동 동네 선택 안내를 검사하며 JS 위치 mock을 네이티브 증거로 쓰지 않는다.
- 실제 로컬 TCP 연결 단절: 테스트 서버가 HTTP 응답을 반환하지 않고 소켓/리스너를 닫았다가 재시작. iOS 오류 페이지는 고정된 안전 URL에 대해 읽기 전용 HEAD(리디렉션 불허, 쿠키·자격증명 없음)를 제한적으로 재확인하여 연결이 회복되면 마지막 경로로 자동 복귀한다. 이는 서버 연결 단절이며 실제 Wi-Fi/비행기 모드 전환과는 구분한다. HTTP503 수동 재시도는 별도 유지한다.
- 사용자에 의한 외부 링크 실제 Safari 전환 및 앱 복귀; 신뢰되지 않는 경로의 자동 팝업 금지 기존 규칙 유지.
- 실제 시뮬레이터의 화면 내 뒤로, 상태바/안전 영역 좌표와 밝은 배경·어두운 아이콘 픽셀, OS 다크 모드 전환, landscape 회전에도 사용 가능한 화면. iOS는 기존 landscape 지원을 유지하며 Android 2회 하드웨어 종료·Play 업데이트는 해당 없음.
- 통과 여부: 2026-12-31 PR #110의 최종 CI에서 XCTest 4/4 및 XCUITest 8/8, 실패 0/건너뛰기 0으로 통과했다. 실기기, 서명, 실제 물리적 Wi-Fi/셀룰러 단절 및 App Store 출시는 계속 현재 범위 밖이다.


### 시뮬레이터 기종 검증 경계 (2026-12-31)

iOS 27.2 자동 기종 선택에서 iPhone Duo는 기기 회전 이벤트가 발생해도 25초 후 앱 창 466×678, WebView 382×644(세로)를 유지했다. 일반 iPhone UX 검증과 다른 특수 창/디스플레이 기종이므로 별도 회전 지원 검토 대상으로 기록한다. 일반 번호형 iPhone 시뮬레이터에서 실제 landscape viewport와 화면 안전 영역 검증을 유지하며, Duo 회전 합격으로 간주하지 않는다.

### 확대 최종 CI 증거 (PR #110)

- [PR #110 정상 병합](https://github.com/chansoo1280/priceView/pull/110): `626f2b86912d899336ef31cdea20aed0375fbae6` (검증된 `093baf444f489895b5c1095c778c38fad3ec7552`와 동일 파일 tree).
- [iOS CI 최종 성공](https://github.com/chansoo1280/priceView/actions/runs/52934444336): 표준 `xcode-27` GitHub Mac, Xcode 27.1, iOS 27.2, 실제 iPhone 18 Pro Max Simulator. Native-boundary XCTest 4/4 + XCUITest 3/3, candidate-web XCUITest 5/5; **12/12 통과, 실패 0, 건너뛰기 0**. 최초 runner 미배정 취소는 실패 job만 무료 표준 runner 재실행하여 성공했다.
- Native: 정확한 origin/path·로컬 오프라인 URL·제한된 저장 키/외부 scheme, 네트워크 전송 오류와 HTTP 정책 취소 분류, 브리지 설정 저장/금지 이동/HTTP503 수동 복구, 실제 TCP 리스너 단절 후 자동 연결/마지막 경로, 외부 링크 Safari 전환·앱 복귀.
- Candidate: 실제 DB 읽기 기반 Next 웹에서 온보딩/홈/설정 버전/재실행, 실제 iOS 위치 권한 거부 후 허용·마포구 위치 판별, 실제 iOS Settings 정밀 위치 스위치 off 및 앱 사용자 결과, 글로벌 위치 서비스 off 및 수동 동네 선택 안내(설정 복원), 실제 시스템 화면 안전 영역/밝은·다크 appearance 상태바 픽셀과 어두운 아이콘, 개인정보처리방침 화면 내 뒤로 및 일반 iPhone landscape WebView.
- 동일 head [Web E2E PASS](https://github.com/chansoo1280/priceView/actions/runs/52942907196), [Android E2E PASS](https://github.com/chansoo1280/priceView/actions/runs/52942910685), [Typecheck/unit PASS](https://github.com/chansoo1280/priceView/actions/runs/52934444303). 경로 필터상 Web/Android 자동 실행 대상이 아니었으므로 동일 SHA에 수동 검증했다. Vercel PR preview 및 migration notice도 합격.
- 미검증 범위: Duo 특수 회전 실패는 위에 명시; 실제 iPhone 서명·설치, 물리 Wi-Fi/셀룰러 단절, VoiceOver/키보드 등 전체 접근성·기종별 검사, App Store 출시와 리뷰/업데이트. Android 하드웨어 두 번 종료와 Google Play 정책은 iOS에 적용하지 않는다. 가격 앱 공통 웹 흐름은 별도 Web E2E이다.

## 6. 2027-01-01 추가 사용자 여정 검증 (실제 Simulator 17/17 통과)

기존 PR #110의 실제 합격 기록(12/12)과 12월 31일 PR #113의 통합 검증은 역사적 증거로 보존한다. 이번 추가 여정은 동일한 합격으로 간주하지 않으며, 정확한 head의 최종 시뮬레이터 결과가 필요하다.

- 실제 WKWebView 후보는 더 이상 E2E_DATABASE_URL 또는 운영 DATABASE_URL을 전달받지 않는다. 새 loopback 전용 PostgreSQL 클러스터에 기존 9개 마이그레이션과 고정 합성 가격 25개 구/14개 품목을 넣고, SQL을 읽기 전용으로 실행한다. 테스트 한정 PostgreSQL adapter를 **일회성 CI checkout**에만 적용한다. 제품의 DB client, pnpm lockfile, 운영/웹/Android 워크플로는 그대로이며, 앱/실제 Next 화면·Drizzle SQL 컴파일·라우팅·사용자 동작은 변경하거나 모방하지 않는다. 합성 데이터는 실가격 정보가 아니다.
- 실제 district comparison 경로의 의미 있는 단일 gu 값만 안전하게 저장한다. /items/숫자/districts 및 언어 접두어의 비교 경로에 한정하며, 중복/기타 query·fragment·외부 URL은 지속하지 않는다. 실제 TCP listener 단절 → 앱 종료/재실행 → 연결 자동 복구 시 기존 조회 구 문맥을 잃지 않는 XCUITest와 XCTest를 추가한다.
- WKWebView 실제 저장소 삭제는 DEBUG 시뮬레이터의 127.0.0.1:3215 전용 테스트 harness로만 실행한다. Native UserDefaults는 유지한 상태에서 실제 WebKit 데이터 삭제 완료와 빈 레코드 확인 후 앱을 띄워 언어·동네·즐겨찾기·시장 유형의 복원을 확인한다. 이 harness는 공개 사이트/실기기/배포 기능이 아니며, mock 저장 API로 성공을 대체하지 않는다.
- 실제 사용 경로: 최초 소개 3장 → 시스템 위치 권한 거부/수동 선택 안내 → 허용/서울 외 위치 안내 → 서울 내 좌표 제공 후 마포구 이동. 홈 세로 스크롤에서 고정 헤더 유지, 채소·과일 패널 스와이프, 실제 키보드의 한글 입력, 품목에서 대형마트·월별 차트·구별 비교·뒤로 이동. 화면의 접근성 이름과 실제 시스템 컨트롤을 사용한다.
- 이전 테스트의 적용 범위 및 테스트 합격 조건은 유지한다. 최종 검증 기준 및 합격 수는 아래 실행 증거의 XCTest 5개 + 네이티브 XCUITest 4개 + 후보 실제 웹 XCUITest 8개, 총 17개이다.
- 남은 별도 범위: 실제 기기/서명/배포, 물리 Wi-Fi 전환, VoiceOver 및 모든 IME 구현·최소 지원 OS/특수 Duo 회전, 직접 편집과 비동기 복원 경합의 OS 단위 재현. 시뮬레이터 일반 키보드 입력이 한글 조합형 IME 전체를 검증한다는 뜻은 아니다.

- 2027-01-01 로컬 격리 검증: PostgreSQL 9개 migration 모두 성공, 25개 구/14개 품목/66,612 주간·16,380 월간 가상 가격 레코드 생성. CI 전용 adapter overlay를 적용한 실제 Next 빌드 170/170 정적 페이지 생성 성공, 동일 합성 데이터의 Chromium 사용자 흐름(소개·동네·검색·대형마트·차트·25구 비교·즐겨찾기·언어) 통과. 로컬 pnpm typecheck/test/licenses:check/FSD lint 통과. 이는 iOS Simulator 합격을 대신하지 않는다.

- [첫 확장 CI](https://github.com/chansoo1280/priceView/actions/runs/53052848662) (`e79b87f`): 실제 네이티브 XCTest 5/5, XCUITest 4/4, skip 0. 구별 비교 실제 TCP 단절 → 앱 종료/재실행 → 조회 구 유지 자동복구 78.227초 PASS. Mac 합성 DB/Next 빌드 통과. 기존 후보 iOS 실제 XCUITest 5/5 통과, 새 후보 3건은 실제 화면 마포구를 표시한 상태에서 같은 AX 이름의 StaticText를 잘못 선택해 공통 실패. AX Other인 실제 select와 선택값으로 검사하도록 교정 후 재실행하며, 새 후보 여정은 전체 통과 전까지 완료 기준에 포함하지 않는다.

- [두 번째 확장 CI](https://github.com/chansoo1280/priceView/actions/runs/53057894072) (`dceb321`): 네이티브 9/9, 후보 7/8, 총 16/17 통과(skip 0). 신규 최초 위치 권한/서울 외 안내/마포 진입 73.241초와 실제 세로 스크롤/가로 스와이프/한글 키보드/대형마트/차트/구별 비교 70.964초 통과. 저장소 복원 여정은 홈 링크 클릭 뒤 즐겨찾기 접근성 요소를 찾지 못해 실패(복원 단계에 아직 도달하지 않음). 실제 검색 결과 경로 및 그룹 헤더 확인을 추가하고 WebKit toggle accessibility 역할을 포함해 재검증한다.

- [세 번째 확장 CI](https://github.com/chansoo1280/priceView/actions/runs/53062393606) (`07d7a8d`): XCTest 5/5, 네이티브 XCUITest 3/4, 후보 job은 의존성으로 미실행. 공유 Mac에서 앱 재시작 준비만 약 75초 걸리며 45초 실제 listener 단절이 재실행 확인 전에 종료되어 홈 진입을 관찰했다. 이전 2회 같은 복구 검사는 통과했으나 느린 runner에서 유효한 단절 검사가 되도록 실제 단절 기간 180초 및 복구 관찰 한도를 늘린다. 앱 동작/검사 조건을 완화하지 않는다.

- [네 번째 확장 CI](https://github.com/chansoo1280/priceView/actions/runs/53065701500) (`a613d1b`): XCTest 5/5, 네이티브 XCUITest 2/4, 후보 미실행. 장기 단절에서 재실행 직후 실제 오프라인 페이지를 확인했으나 listener 복구 시점 후에도 계속 오프라인이었다. iOS 오프라인 초기 bridge 조회가 1.5초 timeout 또는 미주입에서 경로/자동 재연결 상태를 한 번만 읽고 영구 소실하는 경합을 발견, 초기 단기 대기/수동 재시도 가능 상태는 유지하면서 늦은 bridge 상태를 재조회한다. transport 아닌 HTTP 오류는 bridge 상태 확인 후 자동 probe 없이 종료한다. 하위 JS 단위 회귀 테스트와 실제 Simulator 재검증을 구분한다.

- [다섯 번째 확장 CI](https://github.com/chansoo1280/priceView/actions/runs/53068492110) (`ad28338`): XCTest 5/5, 네이티브 XCUITest 3/4. 수동 재시도 및 장기 단절→종료/재실행→정확한 조회 구 자동 복구(236.954초) 모두 실제 통과. 기존 단절 검사에서 단절 진입 전 홈의 지역 상세 링크 접근/탭만 느린 runner에서 20초 소요되고 다음 화면을 관찰하지 못했다. 실제 사용자 탭 및 대상 화면 검사 유지, 진단을 강화한다. 네이티브와 후보 job은 서로 다른 runner/fixture에 독립적이므로 이후 두 검사 결과를 별도로 실행해 네이티브 실패가 후보 저장소 테스트 결과 전체를 차단하지 않도록 한다(두 job 합격 기준은 유지).

### 최종 CI 증거

- [여섯 번째 확장 CI 전체 성공](https://github.com/chansoo1280/priceView/actions/runs/53071056623), 정확한 검증 head `e7fdb9461fd537e98ee7a08e327aaecc0b4453e1`. 네이티브 XCTest 5/5, XCUITest 4/4, 후보 실제 WKWebView XCUITest 8/8: **17/17 통과, 실패 0, skip 0**. 네이티브 및 후보 job은 각각 다른 표준 Mac runner에서 독립 검증했으며 둘 다 성공했다.
- 최초 설정에서 실제 OS 위치 권한 거부/허용 및 서울 외→서울 내 좌표 처리 69.669초, 실제 스크롤/스와이프/한글 키보드 입력·시장·월별 차트·구별 가격 및 뒤로 81.381초, 실제 WebKit 저장소 삭제 완료 후 native UserDefaults에서 언어·지역·즐겨찾기·시장 복원 140.860초.
- 실제 HTTP 503 수동 복구/허용 origin·브리지 121.335초, 180초 TCP 단절 중 앱 종료/재실행 및 정확한 조회 구 자동 복구 235.928초, 단기 TCP 단절 자동 연결 48.817초, Safari 외부 링크 전환 및 복귀 38.700초.
- 합성 local PostgreSQL 생성·마이그레이션·Next 후보 build 모두 성공. 실제 사용자 UI를 통한 증거이며, 운영 DB/유료 AI/API/배포/실기기에는 접근하지 않았다. 실제 iPhone 설치/VoiceOver·한글 IME 전체/물리 네트워크/최소 OS·특수 기종/App Store는 앞선 미검증 범위 유지. 향후 통합 head에서 동일 전체 CI 재검증 필요.
