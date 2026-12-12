// features/price-search/api/search.ts
// 검색 API 호출 (현재는 클라이언트 사이드 검색만 수행, 추후 서버 API 연동 시 확장)

import type { SearchItem } from "../types";

/**
 * 서버 사이드 품목 검색 (미구현 - 추후 확장용)
 * 현재는 클라이언트 사이드에서 usePriceSearch 훅으로 처리
 */
export async function searchItemsServer(
  gu: string,
  query: string,
  _filters?: Record<string, unknown>
): Promise<SearchItem[]> {
  // TODO: 실제 API 엔드포인트 연동 시 구현
  // const response = await fetcher(`/api/search?gu=${gu}&q=${encodeURIComponent(query)}`);
  // return response.data;

  // 현재는 빈 배열 반환 (클라이언트 사이드 검색 사용)
  return [];
}

/**
 * 검색 제안/자동완성 (미구현)
 */
export async function getSearchSuggestions(
  _gu: string,
  _query: string
): Promise<string[]> {
  // TODO: 자동완성 API 연동 시 구현
  return [];
}