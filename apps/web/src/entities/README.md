# entities 계층 (Entities Layer)

핵심 도메인 엔티티. 비즈니스 데이터 모델, 타입 정의, 계산 로직을 담습니다. 순수 데이터 계층으로 UI나 사용자 액션 로직을 포함하지 않습니다.

## 구조

```
entities/
├── price/       # 가격 타입, 계산 로직(compute), 통계, CPI
├── district/    # 자치구·동네 엔티티, 메타데이터
├── item/        # 품목 엔티티, 카탈로그
└── index.ts     # Public API barrel export
```

## 슬라이스 내부 구조 (권장)

```
entities/price/
├── model/       # 계산 로직 (compute, stats, cpi, basis)
├── api/         # 데이터 접근 (DB, 외부 API)
├── types.ts     # 엔티티 타입 정의 (Price, PriceStat, CPIData 등)
└── index.ts     # Public API export
```

## 의존성 규칙

- **의존 가능**: `shared/*`
- **의존 불가**: `features/*`, `widgets/*`, `app/*`, `pages/*`

## Public API 패턴

```ts
// entities/price/index.ts
export { calculatePrice, getStats, getCpiChange, getBasisPrice } from './model';
export { fetchPriceData } from './api';
export type { Price, PriceStat, CPIData, BasisPrice } from './types';
```

## 엔티티별 주요 책임

| 엔티티 | 책임 |
|--------|------|
| `price` | 가격 계산(`calculatePrice`), 통계(`getStats`), CPI(`getCpiChange`), 기준가격(`getBasisPrice`) |
| `district` | 자치구 메타데이터(`districts`, `marketTypes`), 동네 정보 |
| `item` | 품목 카탈로그(`catalog`), 페이지네이션 메타(`pages`) |