# Android 네이티브 E2E

앱에서만 확인할 수 있는 동작을 에뮬레이터에서 자동으로 확인함. 화면 내용과 웹 동작은 `apps/web/e2e`(Playwright)가 맡음. 계획과 시나리오 번호(N-xx)는 `docs/android-native-e2e-plan.md`.

| 무엇 | 어디서 | 시나리오 |
|---|---|---|
| 상태바 색, 어두운 아이콘(다크 모드 포함), 헤더가 상태바 아래 | `checks/native.mjs` (스크린샷 픽셀 + WebView DevTools) | N-01, N-03, N-05 |
| 위치 권한이 정확한 위치와 대략적 위치 둘 다 | `checks/native.mjs` | N-10 |
| 세로 고정 | `checks/native.mjs` | N-40 |
| 두 번 눌러 종료 토스트 (2초 안 키 입력이 필요해 adb로 누름) | `checks/native.mjs` | N-20~N-23, N-25, N-34(오프라인 화면) |
| 하위 화면에서 하드웨어 뒤로 | `flows/back.yaml` (Maestro) | N-24 |
| 오프라인 화면, 다시 시도, 자동 재시도와 마지막 화면 복귀 | `flows/offline.yaml` | N-26, N-30~N-33 |
| 내 위치로 찾기 (정확한/대략적 위치를 묻는 권한 창, 허용, 거부, 홈 버튼) | `flows/location.yaml` | N-11, N-12, N-16 |
| 위치 서비스 꺼짐 | `flows/location-off.yaml` (러너가 위치 서비스를 끄고 켬) | N-14 |

## 준비 (Windows, 한 번만)
1. Android Studio에서 Pixel 9 에뮬레이터를 켬 (`adb devices`에 하나만 보이게, 여러 대면 `ANDROID_SERIAL`)
2. `ANDROID_HOME` = `%LOCALAPPDATA%\Android\Sdk`
3. Maestro CLI: [GitHub 릴리스](https://github.com/mobile-dev-inc/Maestro/releases)의 `maestro.zip`을 `%USERPROFILE%\.maestro`에 풀기 (러너가 `~/.maestro/bin`을 찾음, 다른 곳이면 `MAESTRO_BIN`). Java 17 이상 필요

## 실행
```
pnpm --filter @priceview/android e2e                 # 배포된 사이트를 띄우는 디버그 APK
pnpm --filter @priceview/android e2e --web local     # apps/web을 이 PC에서 빌드해 띄움 (DATABASE_URL: 환경 변수 또는 루트 .env)
pnpm --filter @priceview/android e2e --no-build      # 설치된 APK 그대로 (--web local이면 기존 웹 빌드도 그대로)
pnpm --filter @priceview/android e2e --only back     # 이름에 back이 들어간 것만
```
- 앱의 뒤로 버튼, safe area 처리는 웹 코드라서, 웹 변경이 아직 배포되지 않았으면 `--web local`로 확인함
- `--web local`: 웹을 포트 3200에서 띄우고 앱을 `http://10.0.2.2:3200`(에뮬레이터에서 본 이 PC)으로 빌드함. 비행기 모드가 실제 연결처럼 끊음. 디버그 빌드만 평문 HTTP와 Android 17 로컬 네트워크 권한을 가짐 (`android/app/src/debug`). 이 설정으로 동기화된 상태에서는 릴리스 빌드가 실패함: 릴리스 전에 `pnpm sync`를 다시 실행
- 실패하면 스크린샷과 Maestro 로그가 `e2e/output/`에 남음
- CI에서는 CI 에뮬레이터가 가끔 오래 멈춰서, 실패한 Node 검사와 Maestro 플로를 한 번씩 다시 돌림. 다시 돌려서 통과한 검사는 로그에 `flaky`와 `ok … (retry)`로 남음. 검사 전에 앱을 한 번 띄워 둠(설치 직후 첫 실행은 20초 넘게 걸리기도 함)
- 화면 녹화(에뮬레이터만): `--record retries`는 실패해서 다시 도는 Maestro 플로만 녹화함(CI 기본). `--record all`은 Node checks와 모든 플로를 녹화하지만 CI 에뮬레이터가 1.5~2배 느려지고 일부 검사가 시간 초과로 실패했음(PR #35). 로컬 기본은 `off`. 영상은 `e2e/output/videos/NN-이름-PP.webm`, 에뮬레이터가 직접 녹화(`adb emu screenrecord`)하고 3분 제한 때문에 170초마다 다음 조각(PP)으로 넘어감
  - CI: 실행 페이지 Artifacts의 `android-e2e-videos`(7일 보관, 360px·10fps MP4로 줄여서 올림). 전체 녹화는 Actions 탭 → Android E2E → Run workflow에서 record를 `all`로
  - 실패한 Maestro 플로는 실패 직후 화면이 `e2e/output/maestro/<플로>/failure.png`에 남음
- 실행 중에 애니메이션을 끄고 화면 꺼짐을 막았다가 끝나면 되돌림. 비행기 모드, 위치 서비스, 다크 모드, 회전도 원래대로 되돌림
- 앱 화면 상태 확인용: `node e2e/lib/probe.mjs` (현재 주소, viewport, 주입된 inset)

빠진 시나리오(N-13, N-15)와 이유는 계획서 "테스트가 찾은 앱 문제"에 있음. N-35(연결 끊김 띠)는 웹 동작이라 웹 E2E(`apps/web/e2e/offline.spec.ts`)만 확인함.

## 판정 기준 (checks)
- 상태바 영역(시스템이 알려주는 높이) 픽셀의 75% 이상이 헤더 색 `#ecedef`(동네 선택 화면은 `#e4e6e9`), 어두운 픽셀 150개 이상, 흰 픽셀은 어두운 픽셀의 1/4 미만
- `--safe-area-inset-top` × 화면 배율 ≈ 상태바 높이, `h1` 위쪽 ≥ 상태바 아래쪽, 헤더 위 여백 ≥ inset
