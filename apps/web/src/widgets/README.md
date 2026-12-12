# widgets 계층 (Widgets Layer)

페이지 조립 블록. 여러 features/entities를 조합해 독립적인 UI 블록을 만듭니다. 비즈니스 로직은 최소화하고 features에서 제공하는 훅/컴포넌트를 조합합니다.

## 구조

```
widgets/
├── price-dashboard/   # 메인 대시보드 (카테고리 탭 + 가격 카드 + 차트 + 상승/하락 리스트)
├── item-detail-card/  # 품목 상세 카드
├── header/            # 앱 헤더
├── start-screen/      # 초기 화면 (시작 전)
└── index.ts           # Public API barrel export
```

## 슬라이스 내부 구조 (권장)

```
widgets/price-dashboard/
├── ui/              # 컴포넌트 (탭, 카드 리스트, 차트 컨테이너)
├── model/           # 위젯 레벨 상태 (필요시)
├── index.ts         # Public API export
```

## 의존성 규칙

- **의존 가능**: `features/*`, `entities/*`, `shared/*`
- **의존 불가**: `app/*`, `pages/*`, `widgets/*` (다른 위젯)

## Public API 패턴

```ts
// widgets/price-dashboard/index.ts
export { PriceDashboard } from './ui/PriceDashboard';
export { CategoryTabs } from './ui/CategoryTabs';
export { PriceCardList } from './ui/PriceCardList';
export { MoversList } from './ui/MoversList';
```

## 위젯별 주요 책임

| 위젯 | 구성 요소 | 의존 features |
|------|-----------|---------------|
| `price-dashboard` | CategoryTabs + PriceCardList + PriceChart + MoversList | `price-search`, `favorite` |
| `item-detail-card` | 가격 카드 + 차트 + 구별 가격 | `favorite` |
| `header` | 로고, 설정 링크, 위치 버튼 | `district-select` |
| `start-screen` | 동네 선택 안내 | `district-select` |