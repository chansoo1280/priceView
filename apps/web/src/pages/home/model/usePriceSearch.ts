// 검색 상태·로직 훅

"use client";

import { useMemo, useState, useEffect } from 'react';
import { searchItems, type SearchItem, type UsePriceSearchReturn } from './priceSearch';

const DEBOUNCE_MS = 300;

/**
 * 품목 검색 훅
 * @param items 검색 대상 전체 아이템 목록
 * @returns 검색 상태와 결과 (품목 이름 직접 일치 우선, 최대 8개)
 */
export function usePriceSearch(items: SearchItem[]): UsePriceSearchReturn {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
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

  const filteredItems = useMemo(() => searchItems(items, debouncedQuery), [debouncedQuery, items]);

  return { query, setQuery, filteredItems, isSearching };
}
