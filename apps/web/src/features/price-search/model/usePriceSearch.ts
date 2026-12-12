// features/price-search/model/usePriceSearch.ts
// 검색 상태·로직 훅

"use client";

import { useMemo, useState, useCallback, useEffect } from 'react';
import type { SearchItem, PriceSearchFiltersState, UsePriceSearchReturn } from '../types';
import { DEFAULT_FILTERS } from '../types';

const DEBOUNCE_MS = 300;

/**
 * 품목 검색 훅
 * @param gu 현재 자치구 slug
 * @param items 검색 대상 전체 아이템 목록
 * @returns 검색 상태와 제어 함수들
 */
export function usePriceSearch(
  gu: string,
  items: SearchItem[]
): UsePriceSearchReturn {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filters, setFilters] = useState<PriceSearchFiltersState>(DEFAULT_FILTERS);
  const [isSearching, setIsSearching] = useState(false);

  // 디바운스 처리
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      setIsSearching(false);
    }, DEBOUNCE_MS);
    setIsSearching(true);
    return () => clearTimeout(timer);
  }, [query]);

  // 필터 변경 시
  const setMarketType = useCallback((type: PriceSearchFiltersState['marketType']) => {
    setFilters((prev: PriceSearchFiltersState) => ({ ...prev, marketType: type }));
  }, []);

  const setSortBy = useCallback((by: PriceSearchFiltersState['sortBy']) => {
    setFilters((prev: PriceSearchFiltersState) => ({ ...prev, sortBy: by }));
  }, []);

  const setSortOrder = useCallback((order: PriceSearchFiltersState['sortOrder']) => {
    setFilters((prev: PriceSearchFiltersState) => ({ ...prev, sortOrder: order }));
  }, []);

  // 필터링 및 정렬 로직
  const filteredItems = useMemo(() => {
    const needle = debouncedQuery.replace(/\s/g, '');
    if (!needle) return [];

    let result = items.filter((i) =>
      `${i.name}${i.groupName}`.replace(/\s/g, '').includes(needle)
    );

    // 시장 유형 필터 (추후 확장 시 사용)
    // if (filters.marketType !== 'all') {
    //   result = result.filter((i) => i.groupSlug.startsWith(filters.marketType));
    // }

    // 정렬
    switch (filters.sortBy) {
      case 'price':
        // 가격 정렬은 별도 데이터 필요 — 추후 구현
        break;
      case 'change':
        // 변동률 정렬은 별도 데이터 필요 — 추후 구현
        break;
      case 'relevance':
      default:
        // 관련도 순 (현재는 이름 포함 순서 유지)
        break;
    }

    if (filters.sortOrder === 'asc') {
      result = [...result].reverse();
    }

    return result.slice(0, 8);
  }, [debouncedQuery, items, filters]);

  return {
    query,
    setQuery,
    filters,
    setMarketType,
    setSortBy,
    setSortOrder,
    filteredItems,
    isSearching,
  };
}