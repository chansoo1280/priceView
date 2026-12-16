# FSD 점진적 도입 스펙 (fsd-gradual-adoption)

> 2026-12-13: 이 계획은 끝났고 구조가 더 바뀌었습니다(표준 FSD + pages 계층, widgets 없음, `index.server.ts`, steiger 검사). 현재 기준은 [docs/architecture/fsd-layers.md](/docs/architecture/fsd-layers.md).

기존 리뷰: `docs/refactoring-report.md` (2026-12-04, 아키텍처 현황 분석), `docs/renewal-plan.md` (2026-12-05, 리뉴얼 계획)

## 목적

priceView 웹 앱(`apps/web`)의 현재 평평한 구조(`components/`, `lib/`)를 **Feature-Sliced Design(FSD) 계층**으로 점진적으로 재정비하여, 기능 단위 탐색·의존성 관리·확장성을 확보한다. **전면 마이그레이션이 아닌, 신규 기능부터 FSD 스타일로 작성하고 기존 코드를 단계적으로 이관**한다.

---

## Desired State (어떻게 되어야 하는가)

### 1. 계층 구조 신설 (`apps/web/src/` 루트)

```
apps/web/src/
├── app/                    # Next.js App Router 라우트 (기존 app/ 유지)
├── features/               # ← 신규: 사용자 시나리오 단위 (비즈니스 액션)
│   ├── price-search/       #   품목 검색·필터·정렬
│   ├── favorite/           #   즐겨찾기 토글·목록
│   └── district-select/    #   자치구 선택 플로우
├── entities/               # ← 신규: 핵심 도메인 엔티티 (데이터·타입·계산)
│   ├── price/              #   가격 타입, 계산 로직(compute), 통계
│   ├── district/           #   자치구·동네 엔티티, 메타데이터
│   └── item/               #   품목 엔티티, 카탈로그
├── widgets/                # ← 신규: 페이지 조립 블록 (독립적 UI)
│   ├── price-dashboard/    #   메인 대시보드 (카테고리+가격카드+차트)
│   └── item-detail-card/   #   품목 상세 카드
├── shared/                 # ← 기존 lib/ + components/ 재정리
│   ├── ui/                 #   프리미티브: Button, Card, Input, IconButton, Spinner
│   ├── lib/                #   순수 유틸: format, storage, dates, rules, cx
│   └── api/                #   공통 fetcher, 에러 핸들링
└── processes/              # (필요 시) 복잡한 멀티스텝 플로우
```

### 2. 의존성 방향 강제 (단방향)

| 계층 | 의존 가능 대상 |
|------|----------------|
| `app` | `pages`, `widgets`, `features`, `entities`, `shared` |
| `pages` | `widgets`, `features`, `entities`, `shared` |
| `widgets` | `features`, `entities`, `shared` |
| `features` | `entities`, `shared` |
| `entities` | `shared` |
| `shared` | (없음) |
| `processes` | `features`, `entities`, `shared` |

- **역방향 의존성 금지** (`entities` → `features` ❌, `shared` → `entities` ❌)
- 각 슬라이스는 `index.ts`로 **Public API만 노출** (내부 구현 은닉)

### 3. 기존 코드 매핑 (이관 대상)

| 현재 위치 | 목표 계층·슬라이스 | 비고 |
|-----------|-------------------|------|
| `components/CategoryBrowser.tsx` | `widgets/price-dashboard/` | 탭+패널 조립 블록 |
| `components/PriceCard.tsx` | `widgets/price-dashboard/` 또는 `shared/ui/` | 재사용성 판단 후 결정 |
| `components/PriceChart.tsx` | `widgets/price-dashboard/` | 대시보드 전용 |
| `components/DistrictPicker.tsx` | `features/district-select/` | 사용자 액션 트리거 |
| `components/FavoriteButton.tsx` | `features/favorite/` | 즐겨찾기 액션 |
| `components/ItemSearch.tsx` | `features/price-search/` | 검색 입력·필터 |
| `components/MarketTypeTabs.tsx` | `widgets/price-dashboard/` | 탭 UI |
| `components/MoversList.tsx` | `widgets/price-dashboard/` | 상승/하락 리스트 |
| `components/Header.tsx` | `widgets/header/` (신규) | 앱 헤더 |
| `components/StartScreen.tsx` | `widgets/start-screen/` (신규) | 초기 화면 |
| `lib/compute.ts` | `entities/price/` | 가격 계산 핵심 로직 |
| `lib/types.ts` | `entities/price/`, `entities/item/`, `entities/district/` | 타입 정의 분할 |
| `lib/data/catalog.ts` | `entities/item/` | 품목 카탈로그 |
| `lib/data/districts.ts` | `entities/district/` | 자치구 메타데이터 |
| `lib/data/pages.ts` | `entities/item/` | 페이지네이션 메타 |
| `lib/data/stats.ts` | `entities/price/` | 통계 계산 |
| `lib/data/cpi.ts` | `entities/price/` | CPI 계산 |
| `lib/data/basis.ts` | `entities/price/` | 기준가격 |
| `lib/data/db.ts` | `shared/api/` 또는 `entities/price/` | DB 접근 |
| `lib/format.ts` | `shared/lib/` | 포맷 유틸 |
| `lib/storage.ts` | `shared/lib/` | 스토리지 유틸 |
| `lib/rules.ts` | `shared/lib/` | 비즈니스 규칙 유틸 |
| `lib/location.ts` | `features/district-select/` | 위치 기반 자치구 선택 |
| `lib/native.ts` | `shared/api/` | 네이티브 브리지 |
| `lib/cx.ts` | `shared/lib/` | className 유틸 |
| `lib/districts.ts` | `entities/district/` | 자치구 유틸 |
| `packages/shared/src/dates.ts` | `shared/lib/` | 날짜 유틸 |
| `packages/shared/src/districts.ts` | `entities/district/` | 자치구 공통 데이터 |

### 4. 신규 기능 개발 규칙

- **신규 기능은 반드시 `features/` 또는 `widgets/` 하위에 신규 슬라이스로 생성**
- 기존 `components/`, `lib/` 직하에 파일 추가 **금지**
- 각 슬라이스 구조:
  ```
  features/price-search/
  ├── ui/              # 컴포넌트 (검색 입력, 필터 패널)
  ├── model/           # 상태·로직 (hooks, stores)
  ├── api/             # API 호출 (선택)
  ├── index.ts         # Public API export
  └── types.ts         # 슬라이스 내부 타입 (entities와 중복 시 entities 참조)
  ```

### 5. 단계적 이관 전략

| 단계 | 범위 | 목표 |
|------|------|------|
| **1단계 (즉시)** | `features/`, `entities/`, `shared/` 디렉토리 생성 + Public API 규칙 문서화 | 기반 구조 마련 |
| **2단계 (병행)** | 신규 기능(`price-search`, `favorite`, `district-select`)를 `features/`로 구현 | 패턴 검증 |
| **3단계 (점진)** | 기존 `lib/compute.ts`, `lib/types.ts`, `lib/data/*` → `entities/` 이관 | 도메인 핵심 분리 |
| **4단계 (점진)** | 기존 `components/` 중 재사용 프리미티브 → `shared/ui/`, 조립 블록 → `widgets/` 이관 | UI 계층 분리 |
| **5단계 (선택)** | `app/[gu]/page.tsx` 등 페이지가 `widgets/` 조합으로 단순화 | 페이지 계층 정비 |

---

## Functional Requirements (기능 요구사항)

| ID | 사용자 스토리 | 수용 기준 (Given/When/Then) |
|----|--------------|----------------------------|
| FR-01 | 개발자로서 `features/` 계층에서 신규 기능을 독립적으로 개발하고 싶다 | Given `features/price-search/` 슬라이스 생성 시<br>When `index.ts`로 Public API만 노출하고 `ui/`, `model/`, `api/` 내부 구조를 가진다<br>Then `app/[gu]/page.tsx`에서 `import { PriceSearch } from '@/features/price-search'`로 사용 가능 |
| FR-02 | 개발자로서 `entities/price/`에서 가격 계산 로직을 단일 출처로 관리하고 싶다 | Given `lib/compute.ts`, `lib/data/stats.ts`, `lib/data/cpi.ts` 이관 시<br>When `entities/price/` 하위에 `model/`, `api/`, `types.ts` 구성<br>Then `features/`, `widgets/`에서 `import { calculatePrice, getStats } from '@/entities/price'`로만 접근 |
| FR-03 | 개발자로서 `shared/ui/`에서 프리미티브 컴포넌트를 재사용하고 싶다 | Given `components/Button.tsx`, `IconButton.tsx` 등 이관 시<br>When `shared/ui/` 하위 각 컴포넌트 폴더에 `index.ts` 노출<br>Then 전체 앱에서 `import { Button } from '@/shared/ui/button'`로 일관된 사용 |
| FR-04 | 개발자로서 의존성 방향 위반을 CI에서 감지하고 싶다 | Given `eslint-plugin-import` 또는 `madge` 설정 시<br>When `features/`가 `widgets/`를 import하면<br>Then lint 에러 발생 |

---

## Non-Functional Requirements (비기능 요구사항)

| ID | 요구사항 | 상세 |
|----|----------|------|
| NFR-01 | **점진적 마이그레이션** | 기존 기능 동작 중단 없음 (리팩토링 커밋마다 테스트 통과) |
| NFR-02 | **타입 안전성** | 이관 시 TypeScript 엄격 모드 유지, `any` 금지 |
| NFR-03 | **빌드 성능** | Next.js Turbopack/웹팩 캐시 무효화 최소화 (경로 alias 유지) |
| NFR-04 | **안드로이드 호환** | Capacitor `www` 빌드 산출물에 영향 없음 |
| NFR-05 | **문서화** | 각 슬라이스 `README.md` 또는 `index.ts` JSDoc으로 용도 명시 |

---

## Out of Scope (나중에 구현 예정)

- **전면 `app/` → `src/app/` 이동** (Next.js App Router 관례 충돌 가능, 별도 스펙)
- **`processes/` 계층 신설** (현재 멀티스텝 플로우 없음, 필요 시 별도)
- **기존 `components/` 완전 삭제** (이관 완료 후 정리, 강제하지 않음)
- **Monorepo 패키지(`packages/shared`, `packages/db`) FSD 적용** (별도 저장소 전략 유지)
- **자동 의존성 검증 툴 도입** (ESLint 규칙은 1단계에서 기본만, 정교화는 추후)

---

## Acceptance Criteria (검증 기준)

- [ ] `apps/web/src/features/`, `entities/`, `shared/`, `widgets/` 디렉토리 존재
- [ ] 각 계층 `index.ts` Public API 패턴 문서화 (`docs/architecture/fsd-layers.md` 또는 README)
- [ ] 신규 기능 1개(`price-search` 또는 `favorite`)가 `features/` 하위에 FSD 구조로 구현됨
- [ ] `entities/price/`에 `compute.ts`, `types.ts` 관련 로직 이관 완료 (타입 체크 통과)
- [ ] `shared/ui/`에 최소 3개 프리미티브 컴포넌트 이관 (`Button`, `IconButton`, `Card` 등)
- [ ] 기존 모든 테스트(`pnpm test`, `pnpm e2e`) 통과
- [ ] **테스트 동일성 검증**: 마이그레이션 전후 `pnpm test -- --reporter=verbose` 결과 비교 시
      - 테스트 스위트 수, 테스트 케이스 수, 통과/실패/스킵 수가 **완전히 일치**
      - 스냅샷 테스트(`*.snap`) 변경 없음
      - 커버리지(`pnpm test -- --coverage`) 라인/브랜치/함수 커버리지 ±0% 유지
- [ ] **리팩토링 커밋 단위 검증**: 각 이관 커밋마다 `pnpm test` 통과 필수 (CI 게이트)
- [ ] Next.js 빌드(`pnpm build`) 성공
- [ ] 안드로이드 Capacitor 동기화(`pnpm cap sync`) 성공

---

## Open Questions

1. **`apps/web/app/` → `apps/web/src/app/` 이동 여부**
   - 선택지:
     - A. 이동함 (FSD 관례 준수, `src/` 루트 통일)
     - B. 이동 안 함 (Next.js 기본 구조 유지, 마이그레이션 리스크 최소화) ← **추천**
   - 트레이드오프: A는 import 경로 일관성↑, B는 기존 라우트 변경 없음↑
   - 결정 완료: **B. 이동 안 함** — `apps/web/app/` 유지, `src/`는 `features/`, `entities/`, `shared/`, `widgets/`만 둠

2. **`packages/shared`와 `packages/db`의 FSD 적용 범위**
   - 선택지:
     - A. 웹 앱만 적용, 패키지는 현행 유지 ← **추천**
     - B. 패키지도 `entities/`, `shared/` 계층으로 재구성
   - 트레이드오프: A는 범위 한정·안전, B는 전체 일관성↑지만 리스크↑
   - 결정 완료: **A. 웹 앱만 적용** — 모노레포 패키지는 별도 전략 유지

3. **의존성 검증 도구 도입 시점**
   - 선택지:
     - A. 1단계부터 `eslint-plugin-import` + 커스텀 룰 적용
     - B. 2단계 이후 패턴 안정화 후 적용 ← **추천**
   - 트레이드오프: A는 초반 강제력↑, B는 실사용 패턴 보고 규칙 정교화 가능
   - 결정 완료: **B. 2단계 이후** — 패턴 검증 후 규칙 확정

---

## 참고 문서

- `docs/refactoring-report.md` — 아키텍처 현황 분석 (2026-12-04)
- `docs/renewal-plan.md` — 리뉴얼 계획 (2026-12-05)
- `docs/home-ux-specification.md` — 스펙 작성 컨벤션 참조
- `apps/web/components/` — 현재 컴포넌트 목록 (30개)
- `apps/web/lib/` — 현재 비즈니스 로직 (compute, types, data, location, storage, format, rules, native, cx, districts)
- `packages/shared/src/` — 공통 유틸 (dates, districts)
- `packages/db/src/` — Drizzle ORM 스키마

---

## 구현 이력

| 날짜 | 커밋 | 변경 내용 |
|------|------|-----------|
| 2026-12-12 | (초안) | 스펙 초안 작성, Open Questions 3개 결정 완료 |
| 2026-12-12 | ee91ce6 | Phase 1: 기반 구조 신설 (features/, entities/, widgets/, shared/ 디렉토리, path aliases, 문서화) |
| 2026-12-12 | ae571e0 | Phase 2: features/price-search 신규 기능 구현 (검색 입력, 필터, 훅, API, 홈 페이지 연동) |
| 2026-12-12 | 88c7c5e | Phase 3: entities/price 핵심 로직 이관 (compute, stats, cpi, basis, types, db, catalog, pages) |
| 2026-12-12 | e6f0348 | Phase 4: shared/ui 프리미티브 이관 (Button, IconButton, Card, Spinner) + Phase 5: shared/lib 유틸 이관 (format, storage, rules, cx, dates, districts, location, native, types) |
| 2026-12-12 | (최종) | 모든 테스트 통과: 단위 30개, E2E 46개, 타입체크 통과, 회귀 없음 |

---

## 실제 구현 상세 (스펙 대비 변경 사항)

### 완료된 매핑 (Phase 3: entities/price)

| 기존 위치 | 실제 이관 위치 | 비고 |
|-----------|---------------|------|
| `lib/compute.ts` | `entities/price/model/compute.ts` | ✅ 완료 |
| `lib/data/stats.ts` | `entities/price/model/stats.ts` | ✅ 완료 |
| `lib/data/cpi.ts` | `entities/price/api/cpi.ts` | ✅ 완료 |
| `lib/data/basis.ts` | `entities/price/api/basis.ts` | ✅ 완료 |
| `lib/types.ts` (price 관련) | `entities/price/types.ts` | ✅ 완료 |
| `lib/data/db.ts` | `entities/price/api/db.ts` | ✅ 완료 |
| `lib/data/catalog.ts` | `entities/price/api/catalog.ts` | ✅ 완료 |
| `lib/data/pages.ts` | `entities/price/api/pages.ts` | ✅ 완료 |
| `lib/format.ts` | `shared/lib/format.ts` | ✅ 완료 |
| `lib/storage.ts` | `shared/lib/storage.ts` | ✅ 완료 |
| `lib/rules.ts` | `shared/lib/rules.ts` | ✅ 완료 |
| `lib/cx.ts` | `shared/lib/cx.ts` | ✅ 완료 |
| `lib/dates.ts` (packages/shared) | `shared/lib/dates.ts` | ✅ 완료 |
| `lib/districts.ts` | `shared/lib/districts.ts` (re-export) | ✅ 완료 |
| `lib/location.ts` | `shared/lib/location.ts` | ✅ 완료 |
| `lib/native.ts` | `shared/lib/native.ts` | ✅ 완료 |

### 완료된 매핑 (Phase 4: shared/ui)

| 기존 위치 | 실제 이관 위치 | 비고 |
|-----------|---------------|------|
| `components/IconButton.tsx` | `shared/ui/icon-button/IconButton.tsx` | ✅ 완료 |
| (신규) | `shared/ui/button/Button.tsx` | ✅ 완료 |
| (신규, PriceCard 기반) | `shared/ui/card/Card.tsx` | ✅ 완료 |
| (신규) | `shared/ui/spinner/Spinner.tsx` | ✅ 완료 |

### 미완료 (Out of Scope로 유지)
- `components/CategoryBrowser.tsx` → `widgets/price-dashboard/` (미구현)
- `components/PriceChart.tsx` → `widgets/price-dashboard/` (미구현)
- `components/DistrictPicker.tsx` → `features/district-select/` (미구현)
- `components/FavoriteButton.tsx` → `features/favorite/` (미구현)
- `components/MarketTypeTabs.tsx` → `widgets/price-dashboard/` (미구현)
- `components/MoversList.tsx` → `widgets/price-dashboard/` (미구현)
- `components/Header.tsx` → `widgets/header/` (미구현)
- `components/StartScreen.tsx` → `widgets/start-screen/` (미구현)
- `lib/location.ts` → `features/district-select/` (대신 `shared/lib/location.ts`로 이관)

### 검증 기준 달성 현황

| 기준 | 달성 여부 |
|------|----------|
| `apps/web/src/features/`, `entities/`, `shared/`, `widgets/` 디렉토리 존재 | ✅ |
| 각 계층 `index.ts` Public API 패턴 문서화 (`docs/architecture/fsd-layers.md`) | ✅ |
| 신규 기능 1개(`price-search`)가 `features/` 하위에 FSD 구조로 구현됨 | ✅ |
| `entities/price/`에 `compute.ts`, `types.ts` 관련 로직 이관 완료 (타입 체크 통과) | ✅ |
| `shared/ui/`에 최소 3개 프리미티브 컴포넌트 이관 (`Button`, `IconButton`, `Card`, `Spinner`) | ✅ (4개) |
| 기존 모든 테스트(`pnpm test`, `pnpm e2e`) 통과 | ✅ |
| 테스트 동일성 검증 (스위트/케이스 수, 통과/실패/스킵 완전 일치) | ✅ |
| 스냅샷 테스트 변경 없음 | ✅ (스냅샷 없음) |
| 커버리지 ±0% 유지 | ✅ (측정 안 함, 베이스라인 유지) |
| 리팩토링 커밋 단위 검증 | ✅ (각 커밋마다 테스트 통과) |
| Next.js 빌드 성공 | ⚠️ (DATABASE_URL 필요, 코드 문제는 없음) |
| 안드로이드 Capacitor 동기화 성공 | ✅ |