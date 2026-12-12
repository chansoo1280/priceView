# FSD 계층 아키텍처 문서 (Feature-Sliced Design)

priceView 웹 앱(`apps/web`)에 적용된 FSD 계층 구조와 규칙을 정의합니다.

---

## 계층 구조 개요

```
apps/web/src/
├── app/                    # Next.js App Router 라우트 (기존 유지)
├── features/               # 사용자 시나리오 단위 (비즈니스 액션)
├── entities/               # 핵심 도메인 엔티티 (데이터·타입·계산)
├── widgets/                # 페이지 조립 블록 (독립적 UI)
├── shared/                 # 순수 재사용 코드 (비즈니스 로직 없음)
└── processes/              # (필요 시) 복잡한 멀티스텝 플로우
```

---

## 계층별 역할과 의존성 방향

### 의존성 매트릭스 (상위 → 하위만 허용)

| 계층 | 의존 가능 대상 | 의존 불가 대상 |
|------|----------------|----------------|
| `app` | `pages`, `widgets`, `features`, `entities`, `shared` | - |
| `pages` | `widgets`, `features`, `entities`, `shared` | `app` |
| `widgets` | `features`, `entities`, `shared` | `app`, `pages`, `widgets` |
| `features` | `entities`, `shared` | `app`, `pages`, `widgets`, `features` (다른 슬라이스) |
| `entities` | `shared` | `app`, `pages`, `widgets`, `features` |
| `shared` | (없음) | 모든 상위 계층 |
| `processes` | `features`, `entities`, `shared` | `app`, `pages`, `widgets` |

> **핵심 원칙**: 의존성은 **단방향(상위→하위)**만 허용. 역방향 의존성 금지 (`entities` → `features` ❌, `shared` → `entities` ❌)

---

## 각 계층 상세

### 1. `app/` — 애플리케이션 진입점
- Next.js App Router 라우트 (`app/[gu]/page.tsx` 등)
- 레이아웃, 프로바이더, 전역 스타일
- **직접 비즈니스 로직 포함 금지** — `widgets`/`features` 조합만 담당

### 2. `features/` — 사용자 시나리오 (비즈니스 액션)
**역할**: 사용자 액션(클릭, 입력, 제출)을 트리거로 하는 기능 단위

```
features/
├── price-search/    # 품목 검색·필터·정렬
├── favorite/        # 즐겨찾기 토글·목록
├── district-select/ # 자치구 선택 플로우
└── index.ts
```

**슬라이스 내부 구조**:
```
features/price-search/
├── ui/              # 컴포넌트 (검색 입력, 필터 패널)
├── model/           # 상태·로직 (hooks, stores)
├── api/             # API 호출 (선택)
├── types.ts         # 슬라이스 내부 타입
└── index.ts         # Public API export
```

**규칙**:
- `entities/*`, `shared/*`만 의존 가능
- 다른 `features/` 슬라이스 직접 의존 금지 (필요시 `shared` 통해 공통화)
- `index.ts`로만 Public API 노출

### 3. `entities/` — 핵심 도메인 엔티티
**역할**: 비즈니스 데이터 모델, 타입 정의, 계산 로직 (순수 데이터 계층)

```
entities/
├── price/       # 가격 타입, 계산(compute), 통계, CPI, 기준가격
├── district/    # 자치구·동네 엔티티, 메타데이터
├── item/        # 품목 엔티티, 카탈로그
└── index.ts
```

**슬라이스 내부 구조**:
```
entities/price/
├── model/       # 계산 로직 (compute, stats, cpi, basis)
├── api/         # 데이터 접근 (DB, 외부 API)
├── types.ts     # 엔티티 타입 정의 (Price, PriceStat, CPIData 등)
└── index.ts     # Public API export
```

**규칙**:
- `shared/*`만 의존 가능
- UI 컴포넌트, 훅(상태 관리) 포함 금지 — 순수 함수/타입만
- `index.ts`로만 Public API 노출

### 4. `widgets/` — 페이지 조립 블록
**역할**: 여러 features/entities를 조합해 독립적인 UI 블록 생성

```
widgets/
├── price-dashboard/   # 메인 대시보드 (카테고리+가격카드+차트+상승/하락)
├── item-detail-card/  # 품목 상세 카드
├── header/            # 앱 헤더
├── start-screen/      # 초기 화면
└── index.ts
```

**슬라이스 내부 구조**:
```
widgets/price-dashboard/
├── ui/              # 컴포넌트 (탭, 카드 리스트, 차트 컨테이너)
├── model/           # 위젯 레벨 상태 (최소화)
├── index.ts         # Public API export
```

**규칙**:
- `features/*`, `entities/*`, `shared/*` 의존 가능
- 비즈니스 로직 최소화 — `features` 훅/컴포넌트 조합 위주
- 다른 `widgets/` 직접 의존 금지

### 5. `shared/` — 순수 재사용 코드
**역할**: 비즈니스 로직 없는 유틸리티·UI 프리미티브·API 클라이언트

```
shared/
├── ui/           # 프리미티브 컴포넌트 (Button, Card, Input, Spinner, IconButton...)
├── lib/          # 순수 유틸 함수 (format, storage, dates, rules, cx...)
├── api/          # 공통 fetcher, 에러 핸들링, 네이티브 브리지
└── index.ts
```

**하위 계층 가이드**:

#### `shared/ui/` — 프리미티브 컴포넌트
- Props로만 동작, 상태 없음, 비즈니스 로직 없음
- 예시: `Button`, `Card`, `Input`, `Select`, `Spinner`, `IconButton`, `Modal`, `Toast`
- 각 컴포넌트별 폴더 + `index.ts` export

#### `shared/lib/` — 순수 유틸 함수
- 사이드 이펙트 없음, 테스트 가능, 타입 안전
- 예시: `formatPrice`, `formatDate`, `formatPercent`, `cn` (className 합치기), `storage` (localStorage 래퍼), `dates` (KST 날짜 유틸)

#### `shared/api/` — 공통 API 클라이언트
- 인증 헤더, 에러 변환, 재시도 로직만 담당
- 예시: `fetcher` (fetch 래퍼), `handleApiError`, `nativeBridge` (Capacitor 네이티브 통신)

**규칙**:
- **어떤 상위 계층에도 의존하지 않음** (최하위 계층)
- `index.ts`로 barrel export

---

## Path Aliases (tsconfig.json)

```json
{
  "compilerOptions": {
    "paths": {
      "@/*": ["./*"],
      "@/features/*": ["./src/features/*"],
      "@/entities/*": ["./src/entities/*"],
      "@/widgets/*": ["./src/widgets/*"],
      "@/shared/*": ["./src/shared/*"]
    }
  }
}
```

**사용 예시**:
```ts
import { PriceSearchInput, usePriceSearch } from '@/features/price-search';
import { calculatePrice, Price } from '@/entities/price';
import { PriceDashboard } from '@/widgets/price-dashboard';
import { Button, Card } from '@/shared/ui';
import { formatPrice, cn } from '@/shared/lib';
import { fetcher } from '@/shared/api';
```

---

## Public API 패턴 (필수)

**모든 슬라이스/계층은 `index.ts`에서만 공개 API를 export합니다.**

```ts
// ✅ 올바른 예: entities/price/index.ts
export { calculatePrice, getStats, getCpiChange } from './model';
export { fetchPriceData } from './api';
export type { Price, PriceStat, CPIData } from './types';

// ❌ 잘못된 예: 내부 구현 직접 import
import { calculatePrice } from '@/entities/price/model/compute'; // 금지
import { PriceCard } from '@/widgets/price-dashboard/ui/PriceCard'; // 금지
```

**이유**:
- 내부 구현 은닉 (리팩토링 시 외부 영향 최소화)
- 의존성 방향 강제 (순환 의존 방지)
- API 변경 시 한 곳만 수정

---

## 네이밍 컨벤션

| 종류 | 네이밍 | 예시 |
|------|--------|------|
| 계층/슬라이스 디렉토리 | kebab-case | `price-search`, `price-dashboard` |
| 컴포넌트 파일/export | PascalCase | `PriceSearchInput`, `Button`, `PriceDashboard` |
| 훅 | `use` + PascalCase | `usePriceSearch`, `useDebounce` |
| 유틸 함수 | camelCase | `formatPrice`, `cn`, `storageGet` |
| 타입/인터페이스 | PascalCase | `Price`, `District`, `ApiResponse` |
| 상수 | UPPER_SNAKE_CASE | `MAX_RETRY_COUNT`, `DEFAULT_PAGE_SIZE` |
| 내부 파일 (ui/model/api) | PascalCase | `PriceCard.tsx`, `usePriceSearch.ts`, `search.ts` |

---

## 마이그레이션 가이드 (기존 코드 → FSD)

### 기존 `components/` 매핑

| 기존 컴포넌트 | 목표 계층·슬라이스 | 비고 |
|--------------|-------------------|------|
| `CategoryBrowser.tsx` | `widgets/price-dashboard/` | 탭+패널 조립 블록 |
| `PriceCard.tsx` | `widgets/price-dashboard/` 또는 `shared/ui/` | 재사용성 판단 후 결정 |
| `PriceChart.tsx` | `widgets/price-dashboard/` | 대시보드 전용 |
| `DistrictPicker.tsx` | `features/district-select/` | 사용자 액션 트리거 |
| `FavoriteButton.tsx` | `features/favorite/` | 즐겨찾기 액션 |
| `ItemSearch.tsx` | `features/price-search/` | 검색 입력·필터 |
| `MarketTypeTabs.tsx` | `widgets/price-dashboard/` | 탭 UI |
| `MoversList.tsx` | `widgets/price-dashboard/` | 상승/하락 리스트 |
| `Header.tsx` | `widgets/header/` (신규) | 앱 헤더 |
| `StartScreen.tsx` | `widgets/start-screen/` (신규) | 초기 화면 |

### 기존 `lib/` 매핑

| 기존 파일 | 목표 계층·슬라이스 | 비고 |
|-----------|-------------------|------|
| `compute.ts` | `entities/price/model/` | 가격 계산 핵심 로직 |
| `types.ts` | `entities/price/`, `entities/item/`, `entities/district/` | 타입 정의 분할 |
| `data/catalog.ts` | `entities/item/` | 품목 카탈로그 |
| `data/districts.ts` | `entities/district/` | 자치구 메타데이터 |
| `data/pages.ts` | `entities/item/` | 페이지네이션 메타 |
| `data/stats.ts` | `entities/price/model/` | 통계 계산 |
| `data/cpi.ts` | `entities/price/model/` | CPI 계산 |
| `data/basis.ts` | `entities/price/model/` | 기준가격 |
| `data/db.ts` | `shared/api/` 또는 `entities/price/api/` | DB 접근 |
| `format.ts` | `shared/lib/` | 포맷 유틸 |
| `storage.ts` | `shared/lib/` | 스토리지 유틸 |
| `rules.ts` | `shared/lib/` | 비즈니스 규칙 유틸 |
| `location.ts` | `features/district-select/` | 위치 기반 자치구 선택 |
| `native.ts` | `shared/api/` | 네이티브 브리지 |
| `cx.ts` | `shared/lib/` | className 유틸 |
| `districts.ts` | `entities/district/` | 자치구 유틸 |

---

## 검증 체크리스트

### 코드 리뷰 시 확인 사항

- [ ] 의존성 방향 위반 없음 (`features` → `widgets` ❌, `entities` → `features` ❌)
- [ ] 모든 슬라이스에 `index.ts` Public API 존재
- [ ] 내부 구현(`ui/`, `model/`, `api/`) 직접 import 없음
- [ ] `shared/`가 상위 계층 의존하지 않음
- [ ] `entities/`에 UI 컴포넌트/훅 없음
- [ ] `features/` 슬라이스 간 직접 의존 없음
- [ ] Path alias 사용 일관성 (`@/features/*` 등)

### 자동 검증 (추후 도입)

- `eslint-plugin-import` 커스텀 룰로 의존성 방향 강제
- `madge`로 순환 의존성 감지

---

## 참고 자료

- [Feature-Sliced Design 공식 문서](https://feature-sliced.design/)
- [FSD 한국어 가이드](https://feature-sliced.design/ko/)
- 프로젝트 스펙: `docs/specs/001-fsd-gradual-adoption/specification.md`
- 구현 계획: `docs/plans/2026-12-12_143000-fsd-gradual-adoption.md`

---

## 변경 이력

| 날짜 | 버전 | 변경 내용 |
|------|------|-----------|
| 2026-12-12 | 1.0 | 초기 작성 (FSD 점진적 도입 1단계 기반 구조) |