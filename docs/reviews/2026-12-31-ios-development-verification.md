# 서울물가 iOS 개발 구현 검증 기록

- 구현 기준: develop 0ea7174 (2026-12-31), 별도 feat/ios-development-20261231 워크트리. 주 develop 디자인 변경/3207 서버는 수정하지 않음.
- 목적: 개발용 iOS 프로젝트 및 실제 웹 호환·네이티브 검증 워크플로 준비. App Store 출시·사용자 계정/요금·원격 배포 없음. Release 컴파일은 의도적으로 차단됨.
- 공식 Capacitor CLI 9.2.0의 SPM 템플릿과 앱/GeoLocation 9.x를 사용. 실제 Windows cap add ios 성공, cap copy ios 성공. cap sync ios는 Windows 디렉터리 symlink 권한(EPERM)으로 SPM 단계 중단. Mac에서는 공식 sync 명령 사용, pnpm copy import 방식으로 npm hardlink 공유 충돌 방지. 실제 Xcode/SwiftPM / native build는 이번 Windows 검증 범위 밖.
- native Swift: AppTests(정책)와 AppUITests(별도 fixture로 native 경계/오프라인 복구 및 실제 Next 후보 사용자 동선) 대상 및 shared scheme 추가. 네이티브 테스트 실행은 Xcode 27 표준 ARM64 CI로 구성(실행되거나 성공한 것은 아님).
- web: Android 전용 back/update/exit 분리, iOS App.getInfo·온보딩/저장소 복원·위치 권한 처리, 설정/라이선스. 실제 데이터 API와 공용 웹 재사용, 위치 좌표 미전송·미보존 유지.
- native: URL/trust frame 제한, 사용자 제스처 외부 링크, HTTP 오류 로컬 안내, 마지막 적합한 path 저장 및 복귀, 제한된 Preferences, 상태바·기존 이미지/현지화된 권한, privacy manifest.

## 실행한 검증

| 검증 | 결과 |
|---|---|
| pnpm 의존성 install 및 lockfile | PASS, iOS 고정 9.2.0 |
| 공식 cap add ios / cap copy ios | PASS |
| cap sync ios | Windows 디렉터리 symlink EPERM으로 SPM만 중단, Mac에서 재시도 필요 |
| Node의 iOS asset/offline origin 검사 | 2/2 PASS |
| pnpm typecheck (전체) | PASS |
| pnpm test (전체) | 106/106 PASS (root 5 + iOS 2 + shared 5 + DB 3 + web 36 + collector 55) |
| pnpm licenses:check | PASS (runtime 143, Android Maven127, Android release archive notices95; iOS SwiftPM 3.0.0 공식 MIT 고지 추가) |
| FSD lint | PASS |
| Next 후보 build 및 지역 데이터 연동 | PASS, 기존 DB 읽기, 별도 3213 포트 |
| Chrome 모바일 Playwright iOS bridge + 시작 + Android 업데이트 | 21/21 PASS |
| Chrome 모바일 Playwright 전체 | 96/96 PASS |
| Xcode project 정적 구문 검사 | pbxproj 파서로 App/AppTests/AppUITests 3개 타깃 확인. 실제 xcodebuild 검증은 아님 |

## 남은 검증

1. Mac Xcode 27 또는 표준 xcode-27 CI에서 pnpm sync → SPM 3.0.0 resolve → iOS Debug simulator build → XCTest/XCUITest 결과.
2. 실제 WKWebView에 대한 Swift delegate, 오류 응답, 권한(위치 정밀/대략/거부) 및 앱 재진입/세이프에어리어/VoiceOver 확인. 로컬 fixture native test와 실제 Next 후보 테스트를 분리했으며 아직 둘 다 실행 전이다.
3. Pinpoint 실제 Apple 서명(무료 Personal Team, 7일), iOS 17+와 최신 기기, 공식 HTTPS 환경의 연결 확인. 같은 브랜치 웹은 Mac Simulator에서는 127.0.0.1로 연결 가능하나 실제 iPhone은 Mac loopback에 도달할 수 없다. 실제 iPhone에서 후보 화면은 승인된 HTTPS 시험 환경 별도 준비 후(현재 앱 설정은 운영 주소·명시적 loopback만 허용).
4. 공개 출시 결정 시 번들/서버 설계, Apple 4.2/2.5.2 검토, App Store privacy manifest 실제 산출물 및 추가 native library 검토, 유료 가입 여부를 별도로 정한다.

실행 안내: apps/ios/README.md. 타당성 상세: docs/reviews/2026-12-31-ios-support-feasibility.md.
