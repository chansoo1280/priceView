# shared 계층 (Shared Layer)

순수 재사용 코드. 비즈니스 로직을 포함하지 않으며, 프로젝트 어디서든 import 가능한 유틸리티·UI 프리미티브·API 클라이언트를 제공합니다.

## 구조

```
shared/
├── ui/           # 프리미티브 컴포넌트 (Button, Card, Input, Spinner, IconButton...)
├── lib/          # 순수 유틸 함수 (format, storage, dates, rules, cx...)
├── api/          # 공통 fetcher, 에러 핸들링, 네이티브 브리지
└── index.ts      # Public API barrel export
```

## 하위 계층별 가이드

### `shared/ui/` — 프리미티브 컴포넌트

- **원칙**: props로만 동작, 상태 없음, 비즈니스 로직 없음
- **예시**: `Button`, `Card`, `Input`, `Select`, `Spinner`, `IconButton`, `Modal`, `Toast`
- **구조**: 각 컴포넌트별 폴더 + `index.ts` export

```
ui/
├── button/
│   ├── Button.tsx
│   └── index.ts
├── card/
│   ├── Card.tsx
│   └── index.ts
└── index.ts  // export { Button } from './button'; export { Card } from './card'; ...
```

### `shared/lib/` — 순수 유틸 함수

- **원칙**: 사이드 이펙트 없음, 테스트 가능, 타입 안전
- **예시**: `formatPrice`, `formatDate`, `formatPercent`, `cn` (className 합치기), `storage` (localStorage 래퍼), `dates` (KST 날짜 유틸)

### `shared/api/` — 공통 API 클라이언트

- **원칙**: 인증 헤더, 에러 변환, 재시도 로직만 담당
- **예시**: `fetcher` (fetch 래퍼), `handleApiError`, `nativeBridge` (Capacitor 네이티브 통신)

## 의존성 규칙

- **의존 가능**: (없음 — 최하위 계층)
- **의존 불가**: 모든 상위 계층 (`features/*`, `entities/*`, `widgets/*`, `app/*`, `pages/*`)

## Public API 패턴

```ts
// shared/index.ts
export * from './ui';
export * from './lib';
export * from './api';
```

```ts
// 사용 예시
import { Button, Card, Spinner } from '@/shared/ui';
import { formatPrice, cn, storage } from '@/shared/lib';
import { fetcher } from '@/shared/api';
```

## 네이밍 컨벤션

| 종류 | 네이밍 | 예시 |
|------|--------|------|
| 컴포넌트 | PascalCase | `Button`, `PriceCard`, `IconButton` |
| 훅 | `use` + PascalCase | `usePriceSearch`, `useDebounce` |
| 유틸 함수 | camelCase | `formatPrice`, `cn`, `storageGet` |
| 타입 | PascalCase | `Price`, `District`, `ApiResponse` |
| 상수 | UPPER_SNAKE_CASE | `MAX_RETRY_COUNT`, `DEFAULT_PAGE_SIZE` |