# 서울물가 iOS 지원 타당성 및 개발 전환 보고서

> 작성·공식 자료 확인: 2026-12-31 (KST)
> 대상: priceView / develop / 기준 커밋 0ea7174ac944294384fa4bc4aee8f2b9146f461d
> 범위: **App Store 출시는 보류하고 개발·자기 기기 설치·검증 가능한 iOS 앱 구현**. 기존 접근성/여백 수정 작업의 변경 파일을 존중하며 본 보고서만 추가한다. 실제 iOS 빌드·실기기 실행은 이번 검토에서 하지 않았다.

## 1. 결론

- **가능하다.** 현재 Android 앱은 Next.js 웹을 Vercel에서 불러오는 Capacitor 래퍼다. iOS도 WKWebView와 Capacitor를 사용하므로 화면·가격 계산·차트·기존 DB·데이터 수집을 재사용할 수 있다. Swift 네이티브 모듈은 위치 권한·뒤로가기·외부 링크 보안·오프라인 복구·앱 버전/업데이트·safe area를 중심으로 전환한다.
- **새 서버나 DB가 필요 없다.** 기존 공개 웹과 데이터 API를 이용하면 Vercel, Neon, 주간 수집 작업은 그대로다. 트래픽 증가로 무료 한도를 초과할 경우에만 추가 비용 가능성이 있으므로 모니터링한다.
- **0원부터 시작한다.** 보유한 Mac이 M1 Air 2020이면 Apple 공식 호환 목록에 있다. Xcode 무료, Simulator 무료, 본인 기기 무료 Personal Team 서명 가능(7일 제한). iPhone이 없으면 Simulator 먼저. 지금 App Store/TestFlight 배포를 하지 않는다면 결제할 이유가 없다.
- **개발용 래퍼와 공개 출시 제품을 구분한다.** Capacitor 공식 문서는 server.url을 프로덕션 용도로 권장하지 않는다. Apple 최소 기능 4.2 및 다운로드 코드 2.5.2 규정 때문에 단순 원격 웹 포장이 공개 심사를 통과한다고 보장할 수 없다. 지금은 개발용 래퍼로 검증하고, 실제 출시 시 앱 번들에 UI/핵심 코드 포함 + 공개 API 사용 구조를 검토한다.

## 2. 실제 코드 및 네이티브 기능 전환

현재 pnpm workspace(pnpm@11.22.0, Node >=22, CI Node 24) 구성. apps/android/package.json: Capacitor core/cli/android ^9.2.0, App ^9.0.2, Geolocation ^9.0.1. apps/web: Next 16.5, React 19.3, Tailwind, Recharts, 공개 HTTP API, Neon/Drizzle. Android는 오프라인 안내와 라이선스만 번들하고 기본 URL은 https://price-view.vercel.app. iOS 프로젝트는 현재 Git 추적 파일에 없다.

| 영역 | 실제 구현 근거 | iOS 대응 | 난이도 |
|---|---|---|---|
| 가격 조회·비교·검색·시장 탭·차트 | apps/web, packages/shared, packages/db, jobs/collector | 기존 서버/화면/가격 그대로 재사용, WKWebView 렌더링·터치·키보드 확인 | 낮음 |
| Capacitor 기동 | apps/android/capacitor.config.ts: server.url, errorPath, WEB_URL, 배경색, SystemBars | 별도 apps/ios 패키지, Capacitor 9 동일 메이저, SPM(기본), Xcode target. Bundle ID io.github.chansoo1280.priceview 후보(가용성 확인). 디버그·운영 URL 분리 | 낮음 |
| 첫 시작·온보딩·언어 | features/app-intro, StartPage, ko/en/ja 경로, 저장 구로 바로 이동 | 웹 재사용, iOS 뒤로 스와이프와 온보딩의 이전 동작 충돌 방지, 큰 글자·스크린 리더; 앱 이름/권한 설명 iOS 현지화 | 낮음 |
| 위치 | features/district-select/model/location.ts, districtAt, geo/seoul-districts.json: Android FINE/COARSE, 8초 고정밀→8초 저정밀, 최대 캐시 60초, 경계 기기 측 판별 | Capacitor Geolocation iOS 사용, Precise Location 켜짐/꺼짐, 사용 중 허용/거부/기기 서비스 꺼짐 구분. iOS 권한 alias 실제 동작 검증, Android의 coarse 검사에만 의존하지 않음. 좌표 외부 전송·저장 금지; 구 경계 오차 안내·수동 선택 유지 | 중간 |
| 즐겨찾기·구·시장·언어 | shared/lib/storage/storage.ts: localStorage pv.district/favorites/marketType/lang, useSyncExternalStore | 1차 같은 origin의 영속 WKWebsiteDataStore에서 검증. 모바일 OS가 localStorage를 정리할 수 있다는 Capacitor 경고에 따라 2차 iOS Preferences(UserDefaults), 비동기 hydration과 일회성 이전 계획. 좌표 저장 금지 | 중간 |
| Android 하드웨어 back/두 번 눌러 종료 | NativeBridge.tsx, MainActivity.java, shared/lib/native/native.ts | 플랫폼 구분(Capacitor.getPlatform()). iOS 하드웨어 back/강제 종료 없음. 웹 BackButton, 온보딩 이전, modal 닫기 및 적절한 history gesture. App.exitApp 호출·종료 토스트 금지 | 낮음~중간 |
| 오프라인 첫 화면·복귀 | MainActivity.java: WebViewClient, SharedPreferences lastPath, window.PriceViewApp.lastPath(); offline.html, prepare-www.mjs | WKNavigationDelegate/Capacitor 공식 확장점 및 Swift UserDefaults로 마지막 성공한 main-frame URL의 path 기록. SPA 이동/언어 이동도 허용된 main-frame에서 확인. 로컬 번들 origin의 오프라인 안내는 사이트 localStorage 접근에 의존하지 않음. 실패한 URL은 마지막 성공 경로를 덮지 않음, 자동·수동 재시도 중복 방지 | 중간~높음 |
| 연결 끊김 표시 | NativeBridge.tsx ConnectionBanner, offline.html online/retry | Web API 재사용. navigator.onLine만으로 서버 성공을 보장하지 않으므로 DNS/500/timeout/WebContent process 종료와 복구 검증 | 중간 |
| 앱 버전/Play 업데이트 | PlayUpdate.java + UpdateProvider.tsx: /api/app-policy/android, App.getInfo, Play Core flexible/immediate/complete | **반드시 플랫폼 분리:** 현 UpdateProvider는 App plugin만 확인하여 iOS도 Android endpoint를 요청할 수 있다. iOS 현 버전만 표시, 개발에서는 업데이트·리뷰 링크 숨김. 출시 시 별도 iOS 정책/스토어 링크 검토. iOS Android 정책/PlayUpdate/exit 호출 0, 오류 fail-open | 중간 |
| 상태바·Safe area·스플래시 | MainActivity EdgeToEdge dark icon, SystemBars insetsHandling css, globals.css --sat/--sab/--sal/--sar, viewport-fit=cover, Android 세로모드, 아이콘/splash | iOS CSS env() 및 v9 SystemBars 지원 실측, 상태바 대비, 노치·홈 인디케이터·Dynamic Island·키보드·회전/iPad 검증. 중복 inset 금지. LaunchScreen 및 AppIcon 자산 공용 mark.svg 활용, 첫 화면 동일 배경 | 중간 |
| AI 비서 연결·문의·출처·라이선스 | AiAssistantItem.tsx navigator.clipboard.writeText, SettingsPage/DataSources/VersionItems/LicenseText 외부 링크 | HTTPS·사용자 탭에서 WKWebView clipboard 검증, 실패 시 명시적 텍스트 선택 또는 공식 Clipboard 플러그인의 버튼 동작만. Safari/메일 외부 열기. iOS native dependencies 고지 추가, Android 전용 고지 분리, 오프라인 공용/iOS 고지 유지 | 낮음~중간 |
| 광고·로그인·추적·푸시 | PrivacyPage.tsx, 앱 의존성/manifest: 광고·로그인·추적 기능 없음, 인터넷/위치만 사용, Vercel 접속기록 예외 명시 | 추가하지 않음. ATT/IDFA/APNs/백그라운드 위치/로그인 entitlement 불필요. 실제 제3자 SDK·PrivacyInfo·서버 로그 확인 후 출시용 개인정보 표기 검토 | 낮음 |
| 데이터 수집·DB | 서버 주간 수집, 공개 가격 읽기 API | DB URL/API 키/수집 로직/관리자 권한을 iOS 앱에 절대 포함하지 않음. 공개 API 및 서버 렌더링 데이터만 사용 | 없음 |

경로의 디렉터리: 웹 공용 모듈은 apps/web/src 내부, Java 파일은 apps/android/android/app/src/main/java/io/github/chansoo1280/priceview 내부. 공개 API는 /api/basis, /api/catalog, /api/cpi, /api/home/[gu], /api/groups/[gu]/[groupSlug], /api/items/[itemId]/districts 및 OpenAPI가 있다. 웹 entities/price/api/*, shared/api/db.ts 등에는 server-only가 지정되어 있으므로 전체 Next 앱을 단순 static export해서 iOS로 복사하는 것은 해결책이 아니다.

## 3. 개발용 iOS 설계

```text
기존 Vercel Next.js 공개 웹/API → 기존 Neon/collector
       ↑ HTTPS                         ↑ HTTPS
iOS Capacitor WKWebView          Android WebView 유지
       ↕ 제한된 bridge
App / Geolocation / Preferences
Swift offline·navigation·splash
```

추천 구조:
```text
apps/
  web/                       # 공용 화면 및 서버
  android/                   # 기존 릴리스 보존
  ios/
    package.json             # @priceview/ios
    capacitor.config.ts      # 디버그/운영 origin 검증
    scripts/prepare-www.mjs  # 공용 offline + iOS license marker
    ios/App/                 # Xcode, AppDelegate/Scene
      App/Info.plist
      App/InfoPlist.strings  # ko/en/ja 각 lproj
      App/PrivacyInfo.xcprivacy
      App/Assets.xcassets
    e2e/                     # iOS XCUITest
```

Windows에서 TS/Swift 소스 및 설정은 작성 가능하지만 Xcode 빌드·서명·시뮬레이터는 Mac에서 실행해야 한다. 첫 개발 검증은 기존 운영 웹을 읽기 전용 사용하고, 실제 수정 검증은 Mac 로컬 Next 개발 서버 또는 승인된 HTTPS 시험 URL로 한다. iOS Simulator에 Android emulator 주소 10.0.2.2를 사용하지 않는다. 실기기의 로컬 서버 접근에는 LAN 연결 및 필요 시 Local Network 권한을 확인하고, HTTP 예외가 있다면 디버그 구성에만 둔다.

### 3.1 위치 및 저장소

- Capacitor 9 Geolocation 공식 문서에 따라 Info.plist의 NSLocationWhenInUseUsageDescription과 NSLocationAlwaysAndWhenInUseUsageDescription 양쪽 설명이 필요하다(내부 의존성 API 사용 때문). **항상 위치를 요청한다는 뜻이 아니다.** 사용자 버튼 누를 때 사용 중 권한·1회 조회만 요청한다. Background Location mode·Always 권한 요청을 하지 않는다.
- 권한 문구: “현재 위치를 이용해 서울시 자치구를 찾습니다. 위치는 기기 안에서만 처리하며 서버로 전송하거나 저장하지 않습니다.” ko/en/ja 현지화. 거부·대략 위치·정밀 제한·기기 위치 꺼짐·서울 외부를 구분하고 직접 구 선택을 항상 유지한다.
- Preferences를 도입하면 UserDefaults required-reason API를 PrivacyInfo.xcprivacy에 기록한다(NSPrivacyAccessedAPICategoryUserDefaults, 공식 Preferences 문서의 CA92.1이 실제 목적에 맞는지 재확인). 저장값은 선택 구·품목군·시장 유형·언어·경로만. 좌표·추적 정보는 저장하지 않으며 별도 DB/클라우드 동기화 불필요.
- 모든 iOS 플러그인의 실제 권한과 privacy manifest/제3자 SDK 서명/라이선스 확인. 공개 출시 전 실제 접속 기록과 개인정보 정책의 일치 여부 재검토.

### 3.2 보안 및 오류 복구

- WKWebView도 ATS HTTPS 기본 검증 유지. NSAllowsArbitraryLoads 또는 NSAllowsArbitraryLoadsInWebContent 광범위 허용 금지.
- WKNavigationDelegate 등 공식 Capacitor 확장점에서 exact trusted origin(scheme+host+effective port/authority)만 허용. 로컬 번들 오프라인 페이지 예외는 좁게. 사용자 제스처의 HTTPS 외부 링크만 Safari 열기, mailto는 사용자 클릭에 한정한다. 임의 리디렉션, 신뢰하지 않는 subframe, window.open, 유사 도메인/사용자정보 포함 URL, file/javascript/임의 custom scheme을 차단한다. 외부 콘텐츠가 native plugin 호출하지 못하도록 시험한다.
- Swift bridge의 lastPath는 허용된 origin/frame에만 최소 응답. 마지막 성공한 메인프레임 path의 정확한 유효성(//, 백슬래시, percent-encoded 변형, /offline 차단), URL 생성 후 origin을 재확인하고 실패한 로드로 저장값을 덮지 않는다. 기존 오프라인 안내의 언어/수동 재시도/자동 재시도도 재사용한다.
- 원격 페이지가 JS bridge를 통해 기능을 호출하므로 단순 host 검증만으로 XSS/공급망 위험이 해결되지 않는다. CSP, 제3자 script 최소화, native bridge frame/origin 및 입력값 검증, 비밀값 미포함을 함께 지킨다. iOS에 새 plugin을 추가할 때 원격 공용 웹의 Android 구버전 호환성도 점검한다.

## 4. App Store 출시를 나중에 검토할 때

| 방식 | 공수/운영 | 공개 심사상 고려 |
|---|---|---|
| A. 원격 URL Capacitor 래퍼 | 빠른 개발·검증, 웹 수정 즉시 적용 | server.url 공식 프로덕션 비권장. Apple 4.2 단순 웹사이트 포장, 2.5.2 기능 코드 변경 위험 |
| B. 번들형 React/TS 클라이언트 + 기존 공개 API | 앱 실행 코드·UI assets를 번들, 필요 공용 presentation/UI/model을 추출. API 응답·오류·캐시·버전·CORS 계약 분리 | 코드/화면 변경 시 바이너리 업데이트, 오프라인 실용성 강화. 4.2 충족 위해 사용자 가치 검토 |
| C. 전체 SwiftUI 재작성 | 웹 UI·Android와 중복, 유지비 가장 큼. API 재사용 가능 | native UX에는 유리하나 현재 개발 목표에 과도 |

**추천: A를 개발용으로 먼저 완료하고, 실제 출시 결정 시 B로 전환.** B는 Next의 server-only 경계가 남도록 공용 React/TS UI/model을 추출하고 별도 client router/bundle(Vite 등 후보)을 만들며 공개 읽기 API와 같은 데이터 계약 검증을 한다. 앱에 DB/API key를 포함하지 않고, 현재 코드에서 수동 CORS 응답 헤더가 확인되지 않았으므로 실제 capacitor://localhost 등 앱 origin과 서버 API의 CORS 허용 정책을 설계·검증한다. 브리지에 임의 URL을 허용하여 CORS를 우회하지 않는다.

Apple 4.2는 단순 사이트 포장 이상으로 실질적이고 앱다운 유용한 기능/콘텐츠를 요구한다. 서울물가는 가공 데이터·지역 비교·즐겨찾기·기기 위치 등 유용하지만 승인 보장은 없다. Apple 2.5.2는 앱 기능의 추가/변경을 위한 원격 코드 다운로드·실행에 제한을 둔다. 시세 **데이터의 갱신 자체**와 원격 UI/실행 코드 기능 변경을 구분한다. 심사 전 기능을 숨기거나 제출 후 원격 코드로 기능을 교체하는 방식은 사용하지 않는다.

실제 출시 전 사용자 가치 후보(필수 아님):
1. **즐겨찾기 및 직전 물가 스냅숏 열람**: 네트워크 없이 마지막 확인값·기준일·오프라인 표시. 최신 값으로 오인하지 않게 갱신/만료 정책을 명시.
2. **iOS 공유 시트**: 품목 가격 및 기준일·출처·링크를 공유(민감 정보 배제).
3. **WidgetKit 홈 위젯**: 지정 구/즐겨찾기의 최근 비교값·기준일을 한눈에. 갱신 스케줄 제한 및 앱/위젯 App Groups 등 entitlement를 별도 검토. 무료 Personal Team 실기기 가능 여부도 별도 검증.

공개 심사 단계가 되면 App Store 심사용 지원/개인정보 URL·실제 내용 스크린샷·개인정보/권한·외부 자료 및 OSS 라이선스·서버/IPv6·iPhone/iPad 실제 기능 검증을 준비한다. 현재는 가입·심사·스토어 등록하지 않는다.

## 5. 개발 환경 및 비용

| 항목 | 2026-12-31 공식 확인 결과 |
|---|---|
| Mac/Xcode | Xcode 무료. Capacitor 9 공식 최소 Xcode 27 이상. Apple Xcode 27/27.1 표 macOS Tahoe 26.6 이상. Capacitor v9 배포 최소 iOS 16.0, Xcode 27.x 실제 device/simulator 지원 iOS 17 이상이므로 16 보장을 하려면 별도 장치/도구 검증 필요(첫 실제 지원 iOS17+ 권장). |
| MacBook Air M1(2020) | macOS Tahoe 26 및 macOS 27 공식 호환 목록 포함. 실제 사용자 Mac 모델·OS·저장공간 확인은 아직 못했다. 새 Mac 구매를 전제로 하지 않는다. |
| Simulator | Xcode 포함, 유료 멤버십 없이 로컬 실행/XCTest 가능. 실물 위치·배터리·네트워크·권한·서명을 대신하지 못함. |
| 무료 Apple Account/Personal Team | 개인 기기에 Xcode 직접 설치. 최대 10 App ID(7일), 등록 장치 최대 3대(7일), 장치 1대당 앱 3개, provisioning profile 발급 7일 후 만료·재빌드/재설치. 두 앱 기본 타깃은 수치상 가능하나 KIYO의 extension 등 고급 capability는 별도 제한 확인. TestFlight/App Store 배포 안 됨. 실기기는 개발자 모드·페어링·서명 필요. |
| Apple Developer Program | 공식 연 USD 99, 지역별 결제 통화·금액은 등록 중 표시. 한국 App Store Apple Developer 앱 IAP 표시 **129,000원**. 1년 멤버십 단위이므로 앱별 별도 연회비가 아니라 같은 계정에서 두 앱 관리 가능. 실제 결제 화면에서 가격·세금·갱신 재확인. 지금은 가입 불필요. |
| TestFlight/공개 배포 | 유료 멤버십 및 App Store Connect. 현재 계획에서 0원으로 제외. |
| Capacitor/공식 플러그인 및 개발 도구 | 오픈소스 도구, 이 개발 목표에 별도 상용 SDK 사용료 불필요. |
| 기존 Vercel·DB | 기존 공개 웹/API·DB 무료 한도 내 추가 고정비 0원 예상. 사용량 증가시 전송량/호출/DB 사용량 관측. 실제 과금량은 미실측. |
| 장비·CI | 보유 M1/공간 확보 전제 추가 비용 0원. iPhone이 없어도 simulator 가능. macOS CI/외부 임대는 추가 비용/무료량을 따로 검토, 이번 구현에 필요 없음. |

Mac에서 sw_vers, xcodebuild -version, xcode-select -p, xcrun simctl list devices available, df -h, Node/pnpm 버전 확인. M1 256GB 모델이라면 macOS/Xcode/iOS SDK 및 Simulator runtime 설치 공간 부족 가능성 있음. 설치 전 여유 공간 확인하고 필요한 runtime만 선택한다. SSD 구매를 전제로 하지 않으며 구체적 디스크 공간은 설치 구성에 따라 다르므로 확정하지 않는다.

### 예상 개발 공수 (1인, 실제 미측정 추정)

| 작업 | 인일 |
|---|---:|
| 환경 확인·iOS 워크스페이스/정확한 버전 고정·Xcode Debug build | 0.5–1 |
| NativeBridge/UpdateProvider 플랫폼 분리, 버전/설정, 위치 권한 | 1–2 |
| trusted navigation, offline lastPath+복구, 외부 링크·라이선스 | 1–2 |
| 스플래시/AppIcon/현지화·safe area, 저장소 동작 | 0.5–1.5 |
| iOS XCTest/Simulator 및 가능 실기기 E2E, Android/웹 회귀, 문서 | 1–2 |
| **A 개발 기능 수준 합계** | **4–8.5 인일** |

영속 저장소 이전·안정화 및 실제 위치 판별 보정 추가 1–3 인일, B 번들형 클라이언트·API 계약/CORS·공용 모듈 분리·오프라인 캐시·회귀까지 별도 6–12 인일 추가 추정, 위젯은 별도 2–5 인일 추정. Xcode 최초 다운로드 대기/심사 일정 제외. 실제 첫 빌드 및 오프라인 bridge 구현 결과로 재산정한다.

## 6. 구현·검증 순서

1. 환경 게이트: Mac 운영체제/Xcode 27/공간 확인, lockfile 및 Capacitor 동일 메이저로 apps/ios 추가. Xcode Simulator에서 첫 화면. 예시(실제 구축 시 lockfile 및 패키지 버전 검증): @capacitor/core@9.2.0, @capacitor/ios@9.2.0, @capacitor/cli@9.2.0, App/Geolocation 동일 major 설치 → package 내부 pnpm exec cap add ios → pnpm exec cap sync ios → pnpm exec cap open ios → Xcode Run.
2. 플랫폼 분기 먼저: Android에서만 PlayUpdate/Android 정책/Back/Exit/리뷰. iOS/브라우저 동작 차단 없이 기본값. 구버전 Android도 새 원격 웹을 쓰므로 브리지 기능 감지 및 호환성을 검사.
3. 핵심 UX: 위치/앱 내 경로/설정/즐겨찾기/다국어/검색/그래프 정상 작동, native links 보안·오프라인·세이프에어리어 검사.
4. 디버그 외부 연결 검증: 승인 시험 origin에서 redirect/frame/JS bridge/TLS/500 재현. 공개 웹 핵심 조회(읽기 전용), 운영 DB 수정·Android release 변경 안 함.
5. 개인 실기기: 보유 iPhone에 Xcode Accounts Apple Account 추가, Personal Team, automatically manage signing, 가용 Bundle ID 설정, 케이블 연결, Developer Mode 확인, Run. 만료 시 재서명 설치. 기기 보유 여부 미확인. Simulator 완료와 실기기 미검증은 구분한다.

### 합격 기준(실제 구현 때 증거 남기기)

| ID | 사용자 흐름 | 기준 |
|---|---|---|
| I-01 | 최초 소개→직접 구 선택→홈→재실행 | 26개 선택지, 저장 구 복원, 웹/Android 같은 가격 기간 |
| I-02 | 검색→품목군/품목→시장별 및 기간 차트→구별 비교→즐겨찾기 | 값 정확, 권한 없이도 접근, 저장값 재실행·웹뷰 재생성 후 보존 |
| I-03 | 사용자 위치 버튼→정확/대략 권한→서울 좌표→서울 외부/거부/위치 끔 | 위치 클릭 시만 요청, 8초×2 경로, 수동 선택 유지, 위경도 전송/저장 0 |
| I-04 | 이전 버튼과 swipe, 소개 내부 이전, modal 닫기 | 이중 이동·네이티브 종료 토스트 없음, Android exit 호출 0 |
| I-05 | 오프라인 cold/warm start, 서버 장애, reconnect, 반복 재시도 | 번들 안내·3개 언어, 마지막 유효 trusted 경로 복귀, 중복 요청 및 실패경로 덮기 없음 |
| I-06 | 외부 링크 클릭, 타 사이트 redirect/iframe/window.open, URL 경계 및 bridge | 신뢰 origin만 bridge, 외부 HTTPS Safari, 앱 경로 오염/좌표 노출·릴리스 ATS 예외 없음 |
| I-07 | 320/390pt급·대화면·노치/홈 인디케이터/회전/iPad 후보, 키보드, 텍스트 확대, VoiceOver | 가로 넘침·중복 inset·잘림·겹침 없음, 사용자가 보는 역할/텍스트 기반 포커스 검증, reduced-motion |
| I-08 | 설정→앱 버전·AI 비서 복사·외부 링크·오픈소스 라이선스, 백그라운드→복귀 | iOS App.version, Android 정책/PlayUpdate 호출 0, Android 리뷰 숨김, 복사 실패 대체, 고지 오프라인 열람 |
| I-09 | 웹/Android 기존 E2E, TypeScript/unit/FSD/build, native OSS | 회귀 없음, 신규 테스트는 visible text/role/label 우선, 불필요한 goto/test-id 금지 |
| I-10 | 실제 기기 설치·실행 및 7일 재서명 | 무료 서명 성공 증거, 만료 정책 확인. 기기 없으면 미검증 기록 |

iOS는 XCUITest/XCTest, GPX 시뮬레이션 좌표, Accessibility Inspector를 사용한다. 기존 Android e2e/의 Maestro/ADB/CDP 검사를 그대로 실행할 수 없으므로 iOS 별도 검증 작성. Playwright WebKit은 웹 레이아웃 회귀에 도움이 되지만 실제 WKWebView native 권한·서명 E2E를 대신하지 못한다.

## 7. 착수 시 추천 결정

- 개발용 iOS 앱 / 무료 Xcode + Simulator 우선. 유료 개발자 가입·출시 보류.
- apps/ios 독립 패키지, 공용 웹 및 API 재사용. 초기 지원 OS iOS17+, iOS16 지원 약속은 실측 확인 후.
- 오프라인 동등 안내+마지막 유효 경로, 이후 실제 가격 스냅숏/위젯은 필요에 따라.
- 추가 유료 서버/분석/광고/고급 Apple 기능은 이번 범위 제외.
- 실제 최초 빌드 결과로 공수와 저장소 강화 여부를 확정한다.

## 8. 근거 출처 (공식, 2026-12-31 확인)

1. [Apple Developer 계정 개요 및 Personal Team 한도](https://developer.apple.com/help/account/basics/about-your-developer-account/) — 무료 계정/7일 제한.
2. [한국 Apple Developer Program 가입](https://developer.apple.com/kr/programs/enroll/) — 연 USD 99, 지역 가격. [한국 App Store Apple Developer](https://apps.apple.com/kr/app/apple-developer/id640199958?platform=mac) — 129,000원 인앱 구입 표시. [멤버십](https://developer.apple.com/kr/programs/whats-included/) 및 [등록 도움말](https://developer.apple.com/kr/help/account/membership/program-enrollment/) — 비용과 배포.
3. [Xcode 시스템 요건](https://developer.apple.com/xcode/system-requirements/) — Xcode 27/27.1, macOS 26.6+, 배포/디바이스/Simulator 범위.
4. [macOS Tahoe 호환 Mac](https://support.apple.com/en-la/122867), [macOS 27 호환 Mac](https://support.apple.com/en-us/127255) — MacBook Air M1 2020 포함.
5. [Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device), [시뮬레이터/실기기 관리](https://developer.apple.com/documentation/xcode/managing-your-simulated-and-physical-devices-in-device-hub/) — 기기 개발 모드/페어링.
6. [Capacitor 환경 설정](https://capacitorjs.com/docs/getting-started/environment-setup), [지원 정책](https://capacitorjs.com/docs/main/reference/support-policy), [iOS 가이드](https://capacitorjs.com/docs/ios), [v9 업그레이드](https://capacitorjs.com/docs/updating/9-0) — Xcode 27, min iOS 16, SPM, WKWebView.
7. [Capacitor 설정 v9](https://next.capacitorjs.com/docs/config) — server.url/allowNavigation/cleartext 개발용 제한, errorPath.
8. [Capacitor Geolocation v9](https://next.capacitorjs.com/docs/apis/geolocation) — 권한 문구, 위치 API.
9. [Capacitor App v9](https://next.capacitorjs.com/docs/apis/app) — Android back/exit, app info·생명주기.
10. [Capacitor Preferences](https://capacitorjs.com/docs/apis/preferences) — localStorage 정리 가능성, UserDefaults, required reason API.
11. [Apple ATS](https://developer.apple.com/documentation/security/preventing-insecure-network-connections), [WKNavigationDelegate](https://developer.apple.com/documentation/webkit/wknavigationdelegate) — 보안·navigation.
12. [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) — 4.2, 2.5.2, 2.5.5, 5.1, 5.2; [Apple App Review](https://developer.apple.com/app-store/review/) — Web wrapping 사용성; [Widget HIG](https://developer.apple.com/design/human-interface-guidelines/widgets) — 위젯 후보.

### 레포 내부 근거

README.md, apps/android/README.md, apps/android/package.json, apps/android/capacitor.config.ts, AndroidManifest.xml, MainActivity.java, PlayUpdate.java, apps/android/scripts/prepare-www.mjs, apps/web/package.json, apps/web/src/app/native/NativeBridge.tsx, apps/web/src/app/layout/RootLayout.tsx, shared/lib/native/native.ts, shared/lib/storage/storage.ts, features/district-select/model/location.ts, features/app-update/ui/UpdateProvider.tsx, pages/settings/ui/VersionItems.tsx, AiAssistantItem.tsx, pages/privacy/ui/PrivacyPage.tsx, apps/web/public/offline.html, docs/android-native-e2e-plan.md, docs/specs/003-remote-web-compatibility, 005-precise-location, 006-intro-onboarding, 007-english-support, 008-japanese-support, docs/open-source-licenses.md 및 Git tracked files 조사.

**검증 한계:** 실제 Windows checkout 소스·스펙 및 공식 문서를 검토했으나 Apple 가입/결제, iOS target 생성/빌드, Simulator 및 실기기, App Store 심사, 실제 Vercel/Neon 과금량을 측정한 것은 아니다. 비용 및 공수는 조건부 추정이며 공개 출시는 별도 결정한다.
