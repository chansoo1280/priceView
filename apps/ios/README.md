# 서울물가 iOS 개발용 앱

> 개발 전용. Capacitor 9.2 / iOS 17+ 우선, App Store·TestFlight 배포는 아직 진행하지 않는다. Android 및 데이터 서버는 그대로 유지한다.

## Mac에서 실행

- Xcode 27 이상(macOS 26.6 이상), Node 24, pnpm 11.22.0. M1 MacBook Air는 공식 OS 지원 모델. 실제 장치/공간 확인: sw_vers, xcodebuild -version, xcrun simctl list devices available, df -h.
- 저장소 루트에서 **pnpm install --frozen-lockfile --package-import-method=copy**. Capacitor v9의 SPM 동기화는 iOS 플러그인의 설치된 Package.swift를 수정한다. 다른 checkout/글로벌 저장소에 영향을 주지 않게 copy 모드를 사용한다.
- 개발 시 동일 브랜치 웹 서버를 Mac에서 실행한다(기존 개발 DB 연결은 사용자가 관리): pnpm --filter @priceview/web dev -H 127.0.0.1 -p 3215
- iOS 설정: PRICEVIEW_IOS_WEB_URL=http://127.0.0.1:3215 pnpm --filter @priceview/ios sync
- pnpm --filter @priceview/ios open → Xcode App 스킴 > Debug > iPhone Simulator > Run.
- 기본 설정은 기존 읽기 전용 웹 주소(https://price-view.vercel.app)로 연결한다. 현재 배포에 iOS 공용 웹 분기가 아직 반영되지 않았으므로 **개발 검증은 같은 브랜치의 로컬 웹**을 사용한다.
- Windows: pnpm --filter @priceview/ios www 및 해당 package에서 pnpm exec cap copy ios 가능. v9 cap sync ios는 Windows의 디렉터리 심볼릭 링크 정책에 따라 실패할 수 있다. Windows에서는 Xcode 및 실기기 빌드를 검증할 수 없다. Mac에서 sync를 실행한다.

## 본인 iPhone 무료 테스트

Xcode Accounts로 Apple Account 추가, Signing & Capabilities의 Personal Team 선택 및 필요하면 충돌 없는 Bundle ID 변경, iPhone 페어링/Developer Mode 확인 후 Debug Run. iOS 17+ 테스트 대상. 무료 기기당 3앱, 7일 서명 만료 후 재빌드·설치. App Store 비용 없음. 실제 기기에서 Mac의 localhost는 iPhone 자체이므로 배포 웹(아직 이전 버전) 또는 소유자가 승인한 시험 HTTPS 경로를 별도 검토해야 한다. 보안을 풀어 LAN IP에 임의 접근시키지 않는다.

## 구현된 플랫폼 차이

- Android만 Play Update / backButton / exitApp / 스토어 리뷰. iOS는 앱 현재 버전, 웹의 이전/설정 버튼만 사용.
- 위치: Capacitor Geolocation, 버튼 클릭에서만 while-in-use, 두 iOS Info.plist 키 및 한국어/영어/일본어 설명. 좌표는 기기 내 구 경계 계산에만 사용하고 외부 전송/저장하지 않는다.
- WKWebView 기본 trust + 엄격한 remote/local error path의 origin 검사, 제한된 외부 사용자 링크, iframe 및 비신뢰 이동 차단. ATS 임의 허용 없음. 로컬 네트워크 예외는 개발 목표의 loopback에 한정해 검토; URL 설정은 원격 공식 웹 또는 loopback HTTP만 허용.
- iOS 저장/오프라인: 네이티브 UserDefaults의 제한된 preference keys와 마지막 유효 페이지, WebView localStorage 복원, 접근 실패 시 기본 웹 흐름 유지. 사이트와 로컬 오류 페이지의 API 접근을 분리. iOS 오프라인 페이지에서 고지/재시도. 좌표를 보존하지 않는다.
- 공식 Capacitor v9 SwiftUI 컨테이너를 이용하며, 앱 아이콘/스플래시 공용 벡터를 재사용.
- 현재 앱은 원격 WebView 개발용. App Store 4.2/2.5.2 및 Capacitor server.url 프로덕션 제한 검토는 docs/reviews/2026-12-31-ios-support-feasibility.md 참조.

## 검증 및 CI

- pnpm --filter @priceview/ios test : 오프라인 번들/허용 origin 규칙.
- pnpm typecheck ; pnpm test ; pnpm licenses:check ; pnpm --filter @priceview/web lint:fsd
- 앱 사용자 화면 테스트: pnpm --filter @priceview/web exec playwright test ios-bridge.spec.ts update.spec.ts start.spec.ts (실제 Next 후보와 테스트 DB 필요; iOS 브리지 mock은 웹 호환 검증이고 iOS 네이티브 실행 아님).
- Mac: xcodebuild -project apps/ios/ios/App/App.xcodeproj -scheme App -configuration Debug -destination 'platform=iOS Simulator,id=<UDID>' CODE_SIGNING_ALLOWED=NO -parallel-testing-enabled NO -only-testing:AppTests test
- 네이티브 전용 fixture(실제 가격 화면과 구분) 및 후보 Next 웹의 XCUITest는 .github/workflows/ios-e2e.yml의 별도 작업. 공식 표준 xcode-27 러너, 공개 저장소 기준 무료. 후보 웹 CI는 새 loopback 전용 PostgreSQL + 고정 합성 가격으로 실제 Next를 빌드하고, 일회성 checkout에만 fixture DB adapter를 적용한다. 운영 DB/비밀값/API_KEY 환경이 필요 없으며 자동 배포 없음. fixture tooling은 apps/ios/scripts/fixture-db의 별도 npm lockfile에 고정하고 제품 의존성에 추가하지 않는다.
- 2027-01-01 [실제 Simulator 추가 검증 17/17 성공](https://github.com/chansoo1280/priceView/actions/runs/53071056623) (`e7fdb94`): XCTest 5 + 네이티브 XCUITest 4 + 실제 Next/WKWebView XCUITest 8. 새 스크롤·패널 스와이프·한글 키보드·시장/차트/구별 비교, 최초 위치 권한/서울 외 안내, 실제 WebKit 저장소 삭제 후 Native UserDefaults 설정 복원, 장기 TCP 단절 중 앱 재시작 및 정확한 조회 구 자동 복구를 포함한다.
- 실제 기기 검증이 필요한 부분: 위치 정밀/대략/권한 취소, 배경 전환·실제 오프라인/재연결, VoiceOver/safe-area/키보드, iOS 버전별 WKWebView, 개인 서명 만료, SPM/실기기 권한/라이선스 실제 빌드 산출물. Windows에서 Apple 빌드/시뮬레이터를 확인한 것이 아님.

공식 출처 (2026-12-31):
- https://capacitorjs.com/docs/ios
- https://developer.apple.com/xcode/system-requirements/
- https://developer.apple.com/help/account/basics/about-your-developer-account/
- https://github.com/actions/runner-images/issues/15397
- https://docs.github.com/en/actions/reference/runners/github-hosted-runners
