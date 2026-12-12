# features 계층 (Features Layer)

사용자 시나리오 단위 비즈니스 기능. 사용자 액션(클릭, 입력, 제출 등)을 트리거로 하는 로직을 담습니다.

## 구조

```
features/
├── price-search/    # 품목 검색·필터·정렬 (신규 기능 예시)
├── favorite/        # 즐겨찾기 토글·목록
├── district-select/ # 자치구 선택 플로우
└── index.ts         # Public API barrel export
```

## 슬라이스 내부 구조 (권장)

```
features/price-search/
├── ui/              # 컴포넌트 (검색 입력, 필터 패널)
├── model/           # 상태·로직 (hooks, stores)
├── api/             # API 호출 (선택)
├── types.ts         # 슬라이스 내부 타입
└── index.ts         # Public API export
```

## 의존성 규칙

- **의존 가능**: `entities/*`, `shared/*`
- **의존 불가**: `widgets/*`, `features/*` (다른 슬라이스), `app/*`, `pages/*`

## Public API 패턴

각 슬라이스는 `index.ts`에서만 공개 API를 export합니다:

```ts
// features/price-search/index.ts
export { PriceSearchInput } from './ui/PriceSearchInput';
export { PriceSearchFilters } from './ui/PriceSearchFilters';
export { usePriceSearch } from './model/usePriceSearch';
```

내부 구현(`ui/`, `model/`, `api/`)은 외부에서 직접 import하지 않습니다.