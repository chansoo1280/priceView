# 알고싶은 서울물가

[![검사](https://github.com/chansoo1280/priceView/actions/workflows/check.yml/badge.svg?branch=develop)](https://github.com/chansoo1280/priceView/actions/workflows/check.yml)
[![라이선스: MIT](https://img.shields.io/github/license/chansoo1280/priceView)](LICENSE)
[![웹사이트](https://img.shields.io/website?url=https%3A%2F%2Fprice-view.vercel.app&label=%EC%9B%B9)](https://price-view.vercel.app)

서울특별시의 생필품 가격을 서울 전체와 자치구별로 살펴보는 웹 앱입니다. 최근 4주 평균과 직전 4주 평균을 비교해 특정 품목이 우리 동네에서 지금 싼지 비싼지, 월별로 어떻게 움직였는지 보여 줍니다. 같은 웹 앱을 Android 앱으로도 제공합니다.

- 웹: https://price-view.vercel.app
- Android: Google Play 비공개 테스트 중

## 주요 기능

- 서울 전체와 25개 자치구의 생필품 가격 조회
- 전체·전통시장·대형마트별 가격 비교
- 품목군별 가격과 최근 6개월 추이 확인
- 자치구별 가격 비교, 즐겨찾기, 위치를 이용한 자치구 선택
- 홈 화면의 서울 소비자물가지수 전년 동월 대비 한 줄
- AI 비서가 실제 가격 데이터를 조회할 수 있는 공개 읽기 API
- 서울 열린데이터광장 가격 자료 주간 수집 및 집계

## 화면 미리보기

| 시작 | 우리 동네 | 품목군 |
| --- | --- | --- |
| ![첫 실행 소개 화면](docs/screenshots/start.png) | ![홈 화면](docs/screenshots/home.png) | ![품목군 화면](docs/screenshots/group.png) |

## 프로젝트 구성

```text
apps/
  web/        Next.js 웹 앱 및 데이터 조회 화면
  android/    Capacitor Android 프로젝트
jobs/
  collector/  가격 데이터 수집·정제·집계 작업
packages/
  db/         Neon PostgreSQL 스키마와 마이그레이션
  shared/     공유 타입과 서울 자치구·날짜 유틸리티
docs/         설계 문서, 기능 스펙(docs/specs), 화면 자료
```

웹 코드는 Feature-Sliced Design 계층을 따릅니다. 규칙은 [docs/architecture/fsd-layers.md](docs/architecture/fsd-layers.md)에 있습니다.

## 기술 스택

- 웹: Next.js(App Router), React, TypeScript, Tailwind CSS, Recharts, Vercel
- Android: Capacitor
- 데이터베이스: Neon PostgreSQL, Drizzle ORM
- 패키지 관리: pnpm workspace
- 데이터 수집: 서울 열린데이터광장 API, 선택적 KOSIS 소비자물가지수 API

## 개발 환경 설정

### 요구 사항

- Node.js 22 이상 (CI는 Node.js 24 사용)
- pnpm 11.22.0
- 웹 데이터 연결을 위한 Neon PostgreSQL 데이터베이스

이 저장소는 pnpm 워크스페이스라서 `npm install`, `npm run dev`는 동작하지 않습니다. pnpm이 없다면 Node.js에 포함된 corepack으로 `package.json`의 `packageManager`(pnpm@11.22.0)를 활성화합니다.

```sh
corepack enable
pnpm --version   # 11.22.0
```

`corepack` 명령이 없다면 `npm install -g corepack` 후 다시 실행하거나, `npm install -g pnpm@11.22.0`으로 직접 설치합니다.

저장소를 내려받은 뒤 의존성을 설치합니다.

```sh
git clone https://github.com/chansoo1280/priceView.git
cd priceView
pnpm install
```

저장소 루트에서 `.env.example`을 `.env`로 복사한 뒤 값을 채웁니다. 웹 앱만 실행한다면 `DATABASE_URL`만 있으면 됩니다. 값은 [Neon 콘솔](https://console.neon.tech)의 프로젝트 Dashboard에서 Connect를 눌러 나오는 연결 문자열(pooled)을 복사해 쓰며, 저장소 관리자에게 공유받아도 됩니다. `.env`는 Git에서 제외되어 있으니 커밋하지 마세요.

```sh
cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
```

| 변수 | 용도 |
| --- | --- |
| `DATABASE_URL` | Neon PostgreSQL 연결 문자열. 웹 조회와 DB 작업에 필요 |
| `API_KEY` | 서울 열린데이터광장 생필품 가격 API 키. 데이터 수집에 필요 |
| `KOSIS_API_KEY` | KOSIS 소비자물가지수 API 키. 선택 항목 |
| `REVALIDATE_SECRET` | 웹 페이지 재검증 API와 배포 자동화에서 공유하는 비밀값 |

### 웹 앱 실행

```sh
pnpm --filter @priceview/web dev
```

기본 개발 주소는 [http://localhost:3000](http://localhost:3000)입니다. 개발 서버는 루트가 아니라 위 명령(`--filter @priceview/web`)으로 실행합니다. 데이터베이스가 준비되어 있고 `DATABASE_URL`이 설정되어 있어야 가격 데이터가 표시됩니다.

### 데이터베이스 준비 및 수집

DB 스키마 변경을 적용하고 기본 품목군 데이터를 넣을 수 있습니다.

```sh
pnpm db:migrate
pnpm db:seed
```

운영 DB는 손으로 바꾸지 않아도 됩니다. `packages/db/drizzle`의 마이그레이션은 master에 병합되면 [Production smoke](.github/workflows/production-smoke.yml) 워크플로가 운영 점검 전에 `pnpm db:migrate`로 적용합니다. 그래서 스키마를 바꿀 때는 다음을 지켜 주세요.

- 코드가 바로 읽는 첫 데이터(예: 기본 설정 행)는 `fixes/` SQL이 아니라 마이그레이션 SQL에 넣습니다(`pnpm db:generate --custom`).
- 배포가 끝나기 전 1~2분은 옛 코드가 새 스키마를 읽습니다. 컬럼·테이블 삭제나 이름 변경은 "새 코드 배포 → 다음 PR에서 삭제"처럼 두 번에 나눕니다.
- 마이그레이션이 든 PR에는 검사 요약에 "DB 마이그레이션 포함"이 표시됩니다.

최근 4주 데이터를 미리 확인하려면 `--dry-run`을 사용합니다. 실제 저장에는 `API_KEY`와 `DATABASE_URL`이 필요합니다.

```sh
pnpm collect weekly --dry-run
pnpm collect weekly
```

주간 수집에는 최근 데이터 재수집, 집계 갱신, 오래된 데이터 정리가 포함됩니다. 수집 명령과 옵션은 [`jobs/collector/src/cli.ts`](jobs/collector/src/cli.ts)에 정리되어 있습니다.

### Android 앱

Android 앱은 배포된 웹 앱을 불러오며 오프라인 안내 페이지만 앱에 포함합니다. Android Studio 및 Android SDK 설정이 필요합니다.

```sh
pnpm --filter @priceview/android sync
```

이후 디버그 APK 생성, 릴리스 번들 서명 등은 [Android 안내](apps/android/README.md)를 참고하세요.

### iOS 개발용 앱

App Store 출시 전 개발 전용 iOS 프로젝트는 [iOS 실행 안내](apps/ios/README.md)를 참고하세요. Android와 웹은 유지하며 Mac/Xcode Simulator 또는 본인 기기에서 Debug로 실행합니다.

## 검사 명령

```sh
pnpm typecheck
pnpm test
pnpm --filter @priceview/web lint:fsd   # FSD 계층 규칙 검사
```

웹 E2E(Playwright)는 `pnpm --filter @priceview/web e2e`로 실행합니다. Pull request마다 같은 검사가 GitHub Actions에서 실행됩니다.

## 공개 API와 AI 비서 연결

가격 데이터는 누구나 읽을 수 있는 JSON API로도 제공합니다. 인증 없이 쓸 수 있으며 과도한 호출은 제한됩니다.

- API 문서(Swagger UI): https://price-view.vercel.app/api/docs
- OpenAPI 명세: https://price-view.vercel.app/api/openapi.json

앱의 설정 화면에서 "AI 비서 연결하기"를 누르면 ChatGPT, Claude 같은 AI 비서에 붙여 넣을 프롬프트를 복사할 수 있습니다. 자세한 내용은 [스펙 002](docs/specs/002-openapi/specification.md)를 참고하세요.

## 데이터 자동화

GitHub Actions가 매주 수요일 오전 4시(KST)에 최근 가격 데이터를 수집합니다. 웹 재검증과 작업에 필요한 키는 저장소의 `API_KEY` GitHub Actions 환경에 설정합니다. 자세한 설정과 실행 기록은 [워크플로](.github/workflows/collect-weekly.yml)를 참고하세요.

## 문의와 버그 제보

버그, 데이터 오류, 기능 제안은 [GitHub Issues](https://github.com/chansoo1280/priceView/issues)에 남겨 주세요. 가능하면 화면(자치구·품목)과 재현 방법, 스크린샷을 함께 적어 주세요. 보안 문제는 공개 이슈 대신 GitHub 프로필([@chansoo1280](https://github.com/chansoo1280))의 연락처로 알려 주세요.

## 기여하는 방법

버그 수정, 데이터 오류 제보, 기능 제안 모두 환영합니다.

1. **이슈 먼저**: 작업을 시작하기 전에 [Issues](https://github.com/chansoo1280/priceView/issues)에서 비슷한 이슈가 있는지 찾아보고, 없으면 새 이슈로 무엇을 왜 바꾸려는지 남겨 주세요. 작은 오타 수정은 바로 PR을 보내도 됩니다.
2. **포크와 작업 브랜치**: 저장소를 포크한 뒤 `develop`에서 작업 브랜치를 만듭니다(예: `fix/district-picker`, `feat/item-search`).
3. **로컬 실행**: 위 [개발 환경 설정](#개발-환경-설정)대로 `pnpm install` 후 `pnpm --filter @priceview/web dev`로 확인합니다.
4. **규칙 지키기**: 웹 코드는 [FSD 계층 규칙](docs/architecture/fsd-layers.md)을 따릅니다. 가격 판단 숫자는 `src/entities/price/config/rules.ts`에, 순수 계산은 테스트와 함께 둡니다.
5. **검사**: PR을 보내기 전에 아래 명령이 모두 통과하는지 확인합니다.

   ```sh
   pnpm typecheck
   pnpm test
   pnpm --filter @priceview/web lint:fsd
   ```

6. **Pull request**: `develop` 브랜치를 대상으로 PR을 엽니다(`master`는 배포용). 무엇을 바꿨는지, 관련 이슈 번호, 화면이 바뀌면 스크린샷을 적어 주세요. CI 검사가 통과하고 리뷰가 끝나면 병합됩니다.

비밀값(`.env`, API 키, DB 연결 문자열)은 절대 커밋하지 마세요. 포크 PR에서는 저장소 시크릿이 필요한 E2E 검사가 돌지 않을 수 있습니다.

## 데이터 출처

- 생필품 가격: [서울 열린데이터광장](https://data.seoul.go.kr) 생필품 농수축산물 가격 정보
- 소비자물가지수: [KOSIS 국가통계포털](https://kosis.kr)

## 라이선스

이 프로젝트 자체는 [MIT License](LICENSE)로 배포됩니다. 외부 라이브러리와 자료는 각자의 라이선스를 따릅니다. 설정 > 오픈소스 라이선스와 [고지 유지 관리 안내](docs/open-source-licenses.md)에서 전문과 출처를 확인할 수 있습니다.
