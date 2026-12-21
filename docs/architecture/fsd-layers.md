# 웹 앱 폴더 구조 (Feature-Sliced Design)

`apps/web`의 폴더 구조와 코드 규칙은 이 문서 하나가 기준입니다. 계층 import 규칙은 PR마다
`pnpm --filter @priceview/web lint:fsd`([steiger](https://github.com/feature-sliced/steiger), FSD 공식 린터)가
검사합니다(`.github/workflows/check.yml`).

참고: [FSD 공식 문서](https://feature-sliced.design/kr/), [Next.js와 함께 쓰기](https://feature-sliced.design/kr/docs/guides/tech/with-nextjs)

---

## 1. 한눈에 보기

```
apps/web/
├── app/                 Next.js App Router. 라우팅만 (아래 2장)
│   ├── (ko)/            한국어 화면: 지금 주소 그대로 (`/`, `/mapo`, …). 루트 레이아웃 lang="ko"
│   ├── en/              영어 화면: 같은 경로 앞에 `/en` (스펙 007). 루트 레이아웃 lang="en"
│   ├── ja/              일본어 화면: 같은 경로 앞에 `/ja` (스펙 008). 루트 레이아웃 lang="ja"
│   └── api/             공개 읽기 API (언어 없음, 한글 이름)
├── pages/README.md      빈 폴더. src/pages가 Pages Router로 읽히지 않게 막는 용도. 파일을 넣지 않음
└── src/                 FSD 계층. `@/` = `src/`
    ├── app/             전역 설정: layout/RootLayout(언어별 <html>, 저장된 언어로 이동), native/NativeBridge (앱 뒤로 가기·연결 끊김 배너)
    ├── pages/           화면 하나 = 슬라이스 하나
    │   ├── start/          `/` 첫 실행 소개 카드 + 동네 고르기 (저장된 동네가 있으면 홈으로)
    │   ├── home/           `/[gu]` 우리 동네 홈 (싼/비싼 품목, 분류 탭, 품목 검색)
    │   ├── group/          `/[gu]/[group]` 품목군 카드·그래프
    │   ├── item-districts/ `/items/[id]/districts` 구별 가격
    │   ├── settings/       `/settings`
    │   ├── app-intro/      `/settings/intro` 소개 카드 다시 보기
    │   └── privacy/        `/privacy`
    ├── features/        두 화면 이상에서 쓰는 사용자 동작
    │   ├── app-intro/          소개 카드 3장 (시작·다시 보기, 스펙 006)
    │   ├── district-select/    동네 고르기, 내 위치로 찾기, 우리 동네 기억
    │   ├── favorite/           즐겨찾기
    │   ├── language-select/    한국어·English 셀렉트 (소개 카드·설정, 스펙 007)
    │   └── market-type-select/ 전체·전통시장·대형마트 탭
    ├── entities/
    │   └── price/       가격 도메인: 판단 규칙, 계산, 타입, DB 조회, 등락 표시
    └── shared/          도메인 모름
        ├── api/         DB 연결과 SQL 도우미 (server-only)
        ├── i18n/        화면 언어: 사전(dictionaries/ko.ts가 기준), 언어별 경로, LangProvider·useI18n
        ├── lib/         cx, format(숫자·날짜), native(Capacitor), storage(localStorage)
        └── ui/          back-button, button, card, header, icon-button, spinner
```

widgets 계층은 없습니다. 여러 화면에서 같이 쓰는 큰 블록이 생길 때 만듭니다. 빈 계층·빈 슬라이스는 만들지 않습니다.

## 2. 계층과 import 방향

위 계층은 아래 계층만 가져다 씁니다. 같은 계층의 다른 슬라이스는 가져다 쓰지 않습니다.

```
app/(라우트) → src/app → pages → features → entities → shared
```

| 계층 | 넣는 것 | 넣지 않는 것 |
| --- | --- | --- |
| 루트 `app/` | `page.tsx`, `layout.tsx`, `route.ts`, `globals.css`. 라우트 설정(`revalidate`, `dynamicParams`, `generateStaticParams`)과 `src/pages` 다시 내보내기 | 화면 마크업, 데이터 가공 |
| `src/app` | 모든 화면에 한 번 붙는 것 (`NativeBridge`) | 특정 화면 코드 |
| `pages` | 화면 조립, 그 화면에서만 쓰는 컴포넌트·훅 (예: `home/ui/CategoryBrowser`, `group/ui/PriceChart`) | 다른 화면과 같이 쓰는 것 → `features`·`entities`로 |
| `features` | 두 화면 이상에서 쓰는 사용자 동작 (UI + 상태 훅) | 한 화면에서만 쓰는 동작 → 그 화면 `pages` 슬라이스로 |
| `entities` | 도메인 데이터: 타입, 순수 계산, DB 조회, 도메인 표시 조각(`Change`) | 사용자 동작, 화면 조립 |
| `shared` | 도메인을 모르는 도구와 UI 기본 조각 | `@/entities` 등 위 계층 import |

화면 하나에서만 쓰던 것을 두 번째 화면이 쓰게 되면 그때 `features`나 `entities`로 올립니다
(steiger `insignificant-slice` 규칙이 참조 1곳짜리 슬라이스를 알려 줌). 예: 품목 검색은 홈에서만 써서 `pages/home`에 있습니다.

### 계층 밖 공용 코드: `@priceview/shared`

`packages/shared`(`@priceview/shared/districts`, `@priceview/shared/dates`)는 웹과 수집기가 같이 쓰는 **워크스페이스 패키지**입니다.
FSD의 `src/shared` 계층(`@/shared/...`)과 이름만 같고 다른 것입니다. 외부 라이브러리처럼 어느 계층에서든 바로 import합니다
(자치구·시장 유형·분류 목록, KST 날짜 함수). 웹 안에서 다시 내보내는 파일은 두지 않습니다.

### 화면 언어 (스펙 007)

- 화면 문구는 컴포넌트에 직접 쓰지 않고 `@/shared/i18n` 사전에 넣습니다. 서버 컴포넌트는 `lang` prop + `getDictionary(lang)`, 클라이언트 컴포넌트는 `useI18n()`(`t`, `lang`, `path`)을 씁니다.
- 링크·이동 주소는 한국어 경로로 만들고 `localePath(lang, path)`(클라이언트는 `path()`)로 감쌉니다.
- 자치구·분류·시장 유형 영어 이름은 `@priceview/shared`의 `nameEn`, 품목·품목군 영어 이름은 DB(`name_en`)에서 `getNames(lang)`(`@/entities/price/index.server`)으로 바꿉니다. 공개 API는 바꾸지 않습니다.
- 언어 추가: `shared/i18n/config.ts`의 `LANGS`, 사전 파일, `app/<lang>/` 라우트 폴더(영어 폴더 복사)를 추가합니다.

## 3. 슬라이스 안: 세그먼트와 공개 API

| 세그먼트 | 용도 |
| --- | --- |
| `ui/` | 컴포넌트 |
| `model/` | 타입, 상태 훅, 순수 계산 |
| `api/` | DB 조회 (`import "server-only"`) |
| `lib/` | 슬라이스 안에서 쓰는 도우미 (예: `entities/price/lib/format.ts`의 `trend`, `basisText`) |
| `config/` | 상수 (예: `entities/price/config/rules.ts`) |

`types.ts`, `components/`, `hooks/`처럼 "무엇인지"로 이름 짓지 않고 "무엇에 쓰는지"로 짓습니다(steiger `segments-by-purpose`).

**공개 API**: 슬라이스 밖에서는 `index.ts`로만 가져옵니다. `@/features/favorite/ui/FavoriteButton` 같은 안쪽 경로 import는 금지입니다.
슬라이스 안에서는 상대 경로(`../model/types`)를 씁니다. `shared`는 슬라이스가 없으므로 `@/shared/lib/format`, `@/shared/ui/header`처럼
라이브러리·컴포넌트 폴더마다 `index.ts`가 있습니다. 계층 전체를 묶는 `index.ts`(예: `src/shared/index.ts`)는 두지 않습니다.

### 서버 전용 진입점: `@/entities/price/index.server`

`entities/price`는 진입점이 둘입니다.

- `@/entities/price` (`index.ts`): 타입, 판단 규칙(`WINDOW_WEEKS`, `isFlat`), 표시 함수(`basisText`, `trend`, `formatUsual`), `Change`. 클라이언트 컴포넌트에서도 import 가능
- `@/entities/price/index.server` (`index.server.ts`): `getBasis`, `getCatalog`, `getHome`, `getGroupDetail`, `getItemByDistricts`, `getSeoulCpi`.
  `import "server-only"`라 클라이언트 컴포넌트가 가져오면 빌드가 실패합니다. 서버 컴포넌트(`pages/*/ui/*Page.tsx`)와 루트 `app/`만 씁니다

FSD 도구는 `index.*.ts`를 모두 공개 API로 인정합니다. 다른 슬라이스에 서버 조회가 생기면 같은 방식으로 `index.server.ts`를 둡니다.

## 4. 코드 규칙 (2026-12-03 리팩토링 보고서에서 옮김)

1. **화면 판단 기준 숫자는 한 파일**: `src/entities/price/config/rules.ts` (4주 창, 1% 보합, 평소 가격 12개월, 싼/비싼 품목 수, 그래프 12개월, CPI 표시 기한).
   다른 파일에 숫자를 직접 쓰지 않습니다. 수집기 쪽 기준은 `jobs/collector/src/aggregate.ts`, `validate.ts` 상단
2. **DB 조회는 `api` 세그먼트에만**: `entities/<slice>/api/*.ts`, 각 파일 첫 줄 `import "server-only"`. 연결·SQL 도우미는 `shared/api`.
   페이지가 빌드될 때만 실행되고 방문자마다 DB에 접속하지 않습니다(`revalidate = false` + 수집 후 `/api/revalidate`)
3. **순수 계산은 `model`, 단위 테스트는 옆에**: `entities/price/model/compute.ts` ↔ `compute.test.ts`. DB도 React도 import하지 않습니다.
   `pnpm test`가 `src/**/*.test.ts`를 돌립니다
4. **공유 타입은 엔티티 `model/types.ts`**: 서버 페이지와 클라이언트 컴포넌트가 같이 쓰는 모양(`Stat`, `ItemDetail` 등). DB 행 모양(`StatRow`, `MonthRow`)은 `compute.ts` 안
5. **저장값은 `shared/lib/storage` 한 곳**: 키(`KEYS`)와 `useStored`만 둡니다. 즐겨찾기·시장 유형 훅은 각 feature의 `model`에
6. **스타일**: Tailwind 클래스. 토큰은 루트 `app/globals.css`의 `@theme` 하나

## 5. 검사

| 명령 | 내용 |
| --- | --- |
| `pnpm typecheck` | 타입 |
| `pnpm test` | 단위 테스트 |
| `pnpm --filter @priceview/web lint:fsd` | 계층 방향, 공개 API 우회, 세그먼트 이름, 참조 1곳짜리 슬라이스 |
| `pnpm --filter @priceview/web e2e` | 화면 E2E (CI `e2e.yml`) |

새 파일을 어디 둘지 헷갈리면: 한 화면에서만 쓰면 그 `pages` 슬라이스, 두 화면 이상이 쓰는 사용자 동작이면 `features`, 가격 데이터 자체면 `entities/price`, 도메인을 모르면 `shared`.

## 6. 옛 경로 → 현재 위치

오래된 문서(`docs/refactoring-report.md`, `docs/home-ux-specification.md` 등)에 나오는 경로를 찾을 때 씁니다.

| 옛 경로 | 현재 |
| --- | --- |
| `app/[gu]/page.tsx` 등 화면 본문 | `src/pages/<화면>/ui/*Page.tsx` (루트 `app/`에는 라우트 설정만) |
| `components/CategoryBrowser`, `MoversList`, `CpiLine`, `GroupIcon`, `ItemSearch` | `src/pages/home/ui/` (`ItemSearch`는 `PriceSearch*`로 대체) |
| `components/GroupView`, `PriceCard`, `PriceChart`, `UsualLine` | `src/pages/group/ui/` |
| `components/DistrictPriceList` | `src/pages/item-districts/ui/` |
| `components/CreditsItem`, `settingList` | `src/pages/settings/ui/` |
| `components/StartScreen` | `src/pages/start/ui/StartPage.tsx` |
| `components/DistrictPicker`, `RememberDistrict`, `lib/location.ts` | `src/features/district-select/` |
| `components/FavoriteButton`, `useFavorites` | `src/features/favorite/` |
| `components/MarketTypeTabs`, `useMarketType` | `src/features/market-type-select/` |
| `components/Change` | `src/entities/price/ui/Change.tsx` |
| `components/Header`, `BackButton`, `IconButton` | `src/shared/ui/` |
| `components/NativeBridge` | `src/app/native/NativeBridge.tsx` |
| `lib/rules.ts` | `src/entities/price/config/rules.ts` |
| `lib/compute.ts`, `lib/types.ts` | `src/entities/price/model/` |
| `lib/data/*` (`queries.ts`) | `src/entities/price/api/`, 연결은 `src/shared/api/db.ts` |
| `lib/format.ts` | 숫자·날짜는 `src/shared/lib/format/`, 등락·평소 대비·기준 기간 문구는 `src/entities/price/lib/format.ts` |
| `lib/storage.ts`, `native.ts`, `cx.ts` | `src/shared/lib/<이름>/` |
| `lib/districts.ts`, `dates.ts` | `@priceview/shared/districts`, `@priceview/shared/dates` 직접 import |
| `test/compute.test.ts` | `src/entities/price/model/compute.test.ts` |
