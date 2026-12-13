# FSD 점진적 도입 — 구현 계획 (Plan)

> 2026-12-13: 이 계획은 끝났고 구조가 더 바뀌었습니다(표준 FSD + pages 계층, widgets 없음, `index.server.ts`, steiger 검사). 현재 기준은 [docs/architecture/fsd-layers.md](/docs/architecture/fsd-layers.md).

**기반 스펙**: `docs/specs/001-fsd-gradual-adoption/specification.md`  
**생성일**: 2026-12-12  
**브랜치**: `feature/fsd-gradual-adoption`

---

## Goal

priceView 웹 앱(`apps/web`)에 FSD 계층(`features/`, `entities/`, `widgets/`, `shared/`)을 신설하고, 신규 기능 1개(`price-search`)를 `features/`로 구현하며, 기존 `lib/compute.ts`·`lib/types.ts`·`lib/data/*`를 `entities/price/`로 이관한다. **모든 리팩토링 커밋마다 테스트 76개(단위 30 + E2E 46) 통과·커버리지 ±0% 유지**.

---

## Architecture

1. **디렉토리 신설**: `apps/web/src/{features,entities,widgets,shared}` 생성, 각 계층 `index.ts`로 Public API 패턴 정의
2. **Path Alias 설정**: `tsconfig.json`에 `@/features/*`, `@/entities/*`, `@/widgets/*`, `@/shared/*` 추가 (기존 `@/lib/*`, `@/components/*` 유지)
3. **1단계(기반)**: 디렉토리·alias·문서화 → 2단계(신규기능): `features/price-search/` 구현 → 3단계(이관): `entities/price/`로 핵심 로직 이동 → 4단계(UI): `shared/ui/` 프리미티브 이관
4. **의존성 방향**: 상위→하위만 허용 (`features` → `entities`/`shared`, `widgets` → `features`/`entities`/`shared`, `entities` → `shared`)

---

## Tech Stack

- TypeScript 6.0, Next.js 16.5 (App Router), React 19
- Vitest (단위), Playwright (E2E), pnpm 워크스페이스
- ESLint + `eslint-plugin-import` (의존성 검증은 2단계 이후 도입)

---

## Files (Create / Modify)

### 1단계: 기반 구조 신설

| 경로 | 액션 | 비고 |
|------|------|------|
| `apps/web/src/features/index.ts` | Create | Public API 패턴 예시 export |
| `apps/web/src/entities/index.ts` | Create | Public API 패턴 예시 export |
| `apps/web/src/widgets/index.ts` | Create | Public API 패턴 예시 export |
| `apps/web/src/shared/index.ts` | Create | Public API 패턴 예시 export |
| `apps/web/src/features/README.md` | Create | 슬라이스 구조 가이드 |
| `apps/web/src/entities/README.md` | Create | 엔티티 구조 가이드 |
| `apps/web/src/widgets/README.md` | Create | 위젯 구조 가이드 |
| `apps/web/src/shared/README.md` | Create | 공통 유틸/UI 가이드 |
| `apps/web/tsconfig.json` | Modify | Path alias 4개 추가 |
| `docs/architecture/fsd-layers.md` | Create | 계층·의존성·네이밍 문서 |

### 2단계: 신규 기능 `features/price-search/`

| 경로 | 액션 | 비고 |
|------|------|------|
| `apps/web/src/features/price-search/ui/PriceSearchInput.tsx` | Create | 검색 입력 컴포넌트 |
| `apps/web/src/features/price-search/ui/PriceSearchFilters.tsx` | Create | 필터 패널 (시장 유형, 정렬) |
| `apps/web/src/features/price-search/model/usePriceSearch.ts` | Create | 검색 상태·로직 훅 |
| `apps/web/src/features/price-search/api/search.ts` | Create | 검색 API 호출 (선택) |
| `apps/web/src/features/price-search/types.ts` | Create | 슬라이스 내부 타입 |
| `apps/web/src/features/price-search/index.ts` | Create | Public API: `PriceSearchInput`, `PriceSearchFilters`, `usePriceSearch` |
| `apps/web/app/[gu]/page.tsx` | Modify | 기존 검색 UI → `features/price-search` 컴포넌트로 교체 |

### 3단계: `entities/price/` 이관

| 경로 | 액션 | 비고 |
|------|------|------|
| `apps/web/src/entities/price/model/compute.ts` | Create | `lib/compute.ts` → 이관 (함수명 유지) |
| `apps/web/src/entities/price/model/stats.ts` | Create | `lib/data/stats.ts` → 이관 |
| `apps/web/src/entities/price/model/cpi.ts` | Create | `lib/data/cpi.ts` → 이관 |
| `apps/web/src/entities/price/model/basis.ts` | Create | `lib/data/basis.ts` → 이관 |
| `apps/web/src/entities/price/types.ts` | Create | `lib/types.ts` 중 price 관련 타입 추출 |
| `apps/web/src/entities/price/api/db.ts` | Create | `lib/data/db.ts` → 이관 (또는 `shared/api/`) |
| `apps/web/src/entities/price/index.ts` | Create | Public API: `calculatePrice`, `getStats`, `getCpiChange`, `getBasisPrice`, types |
| `apps/web/lib/compute.ts` | Delete | 이관 후 삭제 |
| `apps/web/lib/data/stats.ts` | Delete | 이관 후 삭제 |
| `apps/web/lib/data/cpi.ts` | Delete | 이관 후 삭제 |
| `apps/web/lib/data/basis.ts` | Delete | 이관 후 삭제 |
| `apps/web/lib/types.ts` | Modify | price 타입 제거, 잔여 타입만 유지 |
| `apps/web/lib/data/index.ts` | Modify | stats/cpi/basis export 제거 |

### 4단계: `shared/ui/` 프리미티브 이관

| 경로 | 액션 | 비고 |
|------|------|------|
| `apps/web/src/shared/ui/button/Button.tsx` | Create | `components/` 내 Button류 → 이관 |
| `apps/web/src/shared/ui/button/index.ts` | Create | `Button` export |
| `apps/web/src/shared/ui/icon-button/IconButton.tsx` | Create | `components/IconButton.tsx` → 이관 |
| `apps/web/src/shared/ui/icon-button/index.ts` | Create | `IconButton` export |
| `apps/web/src/shared/ui/card/Card.tsx` | Create | `components/PriceCard.tsx` 기반 Card 프리미티브 추출 |
| `apps/web/src/shared/ui/card/index.ts` | Create | `Card` export |
| `apps/web/src/shared/ui/spinner/Spinner.tsx` | Create | 로딩 스피너 (신규) |
| `apps/web/src/shared/ui/spinner/index.ts` | Create | `Spinner` export |
| `apps/web/src/shared/ui/index.ts` | Create | 전체 UI export barrel |
| `apps/web/components/IconButton.tsx` | Delete | 이관 후 삭제 |
| `apps/web/components/PriceCard.tsx` | Modify | `shared/ui/card` 사용하도록 리팩토링 |

### 5단계: 유틸 이관 (`shared/lib/`)

| 경로 | 액션 | 비고 |
|------|------|------|
| `apps/web/src/shared/lib/format.ts` | Create | `lib/format.ts` → 이관 |
| `apps/web/src/shared/lib/storage.ts` | Create | `lib/storage.ts` → 이관 |
| `apps/web/src/shared/lib/rules.ts` | Create | `lib/rules.ts` → 이관 |
| `apps/web/src/shared/lib/cx.ts` | Create | `lib/cx.ts` → 이관 |
| `apps/web/src/shared/lib/dates.ts` | Create | `packages/shared/src/dates.ts` → 이관 |
| `apps/web/src/shared/lib/index.ts` | Create | 전체 lib export barrel |

---

## Tasks (순차 실행, 각 2-5분)

### Phase 1: 기반 구조 (즉시)

- [ ] T1.1 `apps/web/src/{features,entities,widgets,shared}` 디렉토리 생성
- [ ] T1.2 각 계층 `index.ts` + `README.md` 생성 (Public API 패턴 문서화)
- [ ] T1.3 `apps/web/tsconfig.json`에 path alias 4개 추가 (`@/features/*` 등)
- [ ] T1.4 `docs/architecture/fsd-layers.md` 생성 (계층·의존성·네이밍 규칙)
- [ ] T1.5 `pnpm test` + `pnpm typecheck` 통과 확인 (베이스라인 유지)

### Phase 2: 신규 기능 `features/price-search/` (병행 가능)

- [ ] T2.1 `features/price-search/{ui,model,api}` 디렉토리 생성
- [ ] T2.2 `PriceSearchInput.tsx` 구현 (기존 `ItemSearch.tsx` 로직 참고)
- [ ] T2.3 `PriceSearchFilters.tsx` 구현 (시장 유형 탭 + 정렬 셀렉트)
- [ ] T2.4 `usePriceSearch.ts` 훅 구현 (검색어, 필터 상태, 디바운스)
- [ ] T2.5 `search.ts` API 함수 스텁 (실제 API 연동은 추후)
- [ ] T2.6 `types.ts` + `index.ts` Public API 구성
- [ ] T2.7 `app/[gu]/page.tsx`에서 기존 검색 UI 제거, `features/price-search` 컴포넌트로 교체
- [ ] T2.8 `pnpm test` + `pnpm e2e` 통과 확인 (회귀 없음)

### Phase 3: `entities/price/` 이관 (핵심 로직)

- [ ] T3.1 `entities/price/{model,api}` 디렉토리 생성
- [ ] T3.2 `compute.ts` → `entities/price/model/compute.ts` 복사·수정 (import 경로만 변경)
- [ ] T3.3 `stats.ts` → `entities/price/model/stats.ts` 복사·수정
- [ ] T3.4 `cpi.ts` → `entities/price/model/cpi.ts` 복사·수정
- [ ] T3.5 `basis.ts` → `entities/price/model/basis.ts` 복사·수정
- [ ] T3.6 `lib/types.ts`에서 price 관련 타입 추출 → `entities/price/types.ts`
- [ ] T3.7 `lib/data/db.ts` → `entities/price/api/db.ts` (또는 `shared/api/`) 이관
- [ ] T3.8 `entities/price/index.ts` Public API 구성
- [ ] T3.9 기존 import 경로 일괄 변경: `@/lib/compute` → `@/entities/price` 등
- [ ] T3.10 원본 파일 삭제 (`lib/compute.ts`, `lib/data/stats.ts`, `lib/data/cpi.ts`, `lib/data/basis.ts`)
- [ ] T3.11 `lib/types.ts` 정리, `lib/data/index.ts` export 정리
- [ ] T3.12 `pnpm test` + `pnpm typecheck` + `pnpm build` 통과 확인 (커버리지 ±0%)

### Phase 4: `shared/ui/` 프리미티브 (UI 계층)

- [ ] T4.1 `shared/ui/{button,icon-button,card,spinner}` 디렉토리 생성
- [ ] T4.2 `Button.tsx` 추출·일반화 (기존 버튼 컴포넌트 참고)
- [ ] T4.3 `IconButton.tsx` 이관 (기존 `components/IconButton.tsx`)
- [ ] T4.4 `Card.tsx` 프리미티브 추출 (PriceCard 공통 부분)
- [ ] T4.5 `Spinner.tsx` 신규 생성 (로딩 상태용)
- [ ] T4.6 각 `index.ts` + barrel `shared/ui/index.ts` 구성
- [ ] T4.7 `components/IconButton.tsx` 삭제, `PriceCard.tsx` → `shared/ui/card` 사용 리팩토링
- [ ] T4.8 `pnpm test` + `pnpm e2e` 통과 확인

### Phase 5: `shared/lib/` 유틸 (선택, 병행 가능)

- [ ] T5.1 `shared/lib/` 디렉토리 생성, 각 유틸 파일 이관
- [ ] T5.2 `shared/lib/index.ts` barrel 구성
- [ ] T5.3 기존 import 경로 변경 (`@/lib/format` → `@/shared/lib/format` 등)
- [ ] T5.4 `pnpm test` + `pnpm typecheck` 통과 확인

---

## Tests / Validation

| 단계 | 실행 명령어 | 성공 기준 |
|------|-------------|-----------|
| **베이스라인** | `cd apps/web && pnpm test -- --reporter=verbose` | 7개 통과, 0 실패 |
| | `cd apps/web && pnpm e2e` | 46개 통과, 0 실패 |
| | `cd apps/web && pnpm typecheck` | 오류 0개 |
| **각 커밋 후** | `pnpm test` (전체 워크스페이스) | 30개 단위 테스트 통과 |
| | `cd apps/web && pnpm e2e` | 46개 E2E 통과 |
| | `cd apps/web && pnpm typecheck` | 오류 0개 |
| | `cd apps/web && pnpm test -- --coverage` | 라인/브랜치/함수 커버리지 ±0% |
| **최종** | `pnpm -r test` | 전체 30개 통과 |
| | `cd apps/web && pnpm e2e` | 46개 통과 |
| | `cd apps/web && pnpm build` | 빌드 성공 (DATABASE_URL 설정 시) |
| | `cd apps/web && pnpm cap sync` | 안드로이드 동기화 성공 |

---

## Risks / Tradeoffs / Open Questions

| 리스크 | 완화 방안 |
|--------|-----------|
| **Path alias 충돌** | 기존 `@/lib/*`, `@/components/*` 유지, 신규 alias만 추가 |
| **Next.js App Router 동적 경로 빌드** | `DATABASE_URL` 없는 로컬 빌드 실패는 정상 — E2E·CI에서 검증 |
| **의존성 방향 위반 미검출** | 2단계 이후 `eslint-plugin-import` 룰 도입 전까지 코드 리뷰로 강제 |
| **기존 컴포넌트 import 경로 대량 변경** | `tsconfig.json` path alias로 점진적 전환, 한 번에 전체 변경 지양 |
| **Capacitor `www` 빌드 영향** | 각 단계 후 `pnpm cap sync`로 확인, 웹 빌드 산출물만 변경되므로 저위험 |

---

## 결정된 Open Questions (스펙에서 확정)

1. **`apps/web/app/` → `apps/web/src/app/` 이동**: **안 함** (Next.js 기본 구조 유지)
2. **`packages/shared`, `packages/db` FSD 적용**: **웹 앱만 적용**, 패키지는 현행 유지
3. **의존성 검증 도구 도입**: **2단계 이후** 패턴 안정화 후 `eslint-plugin-import` 룰 적용

---

## 이 문서를 쓰면서 발견한 오류 / 재확인 사항

- `pnpm build`는 로컬에서 `DATABASE_URL` 필요 — CI/E2E 환경에서만 통과하므로 계획에서 "빌드 성공" 기준은 `DATABASE_URL` 설정 시로 한정
- `pnpm e2e`는 `mobile-chromium` 단일 프로젝트만 실행 — 멀티 브라우저 불필요
- `packages/shared`와 `packages/db`는 별도 `package.json`의 `test` 스크립트로 독립 실행됨 — 워크스페이스 루트 `pnpm -r test`로 전체 커버 가능
- `lib/data/db.ts`는 `entities/price/api/db.ts`로 이관하되, DB 클라이언트 초기화 로직이므로 `shared/api/`가 더 적절할 수 있음 → 구현 시 판단
- `PriceCard.tsx`는 위젯(`widgets/price-dashboard/`)이자 공통 UI(`shared/ui/card/`) 양쪽 성격 — 프리미티브 `Card` 추출 후 `PriceCard`가 이를 감싸는 형태로 리팩토링

---

## 다음 단계

이 계획 승인 시 → **Tasks 단계**(`speckit-tasks`)로 각 Task를 실행 단위로 분해하여 구현 시작.