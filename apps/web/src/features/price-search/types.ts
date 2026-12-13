// features/price-search/types.ts
// 슬라이스 내부 타입 정의

import type { MarketKey } from '@/shared/lib/districts';

/** 검색 결과 아이템 */
export interface SearchItem {
  id: number;
  name: string;
  groupSlug: string;
  groupName: string;
}

/** 검색 필터 상태 */
export interface PriceSearchFiltersState {
  marketType: MarketKey;
  sortBy: 'relevance' | 'price' | 'change';
  sortOrder: 'asc' | 'desc';
}

/** 검색 훅 반환 타입 */
export interface UsePriceSearchReturn {
  query: string;
  setQuery: (q: string) => void;
  filters: PriceSearchFiltersState;
  setMarketType: (type: MarketKey) => void;
  setSortBy: (by: PriceSearchFiltersState['sortBy']) => void;
  setSortOrder: (order: PriceSearchFiltersState['sortOrder']) => void;
  filteredItems: SearchItem[];
  isSearching: boolean;
}

/** 기본 필터 값 */
export const DEFAULT_FILTERS: PriceSearchFiltersState = {
  marketType: 'all',
  sortBy: 'relevance',
  sortOrder: 'desc',
};