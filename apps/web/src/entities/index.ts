// entities 계층 Public API
// 핵심 도메인 엔티티 (데이터·타입·계산 로직)
// 의존 가능: shared

export * from './price';

// 사용 패턴:
// import { calculatePrice, Price, getStats } from '@/entities/price';
// import { District, districts } from '@/entities/district';
// import { Item, catalog } from '@/entities/item';