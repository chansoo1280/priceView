// 홈 품목 검색의 타입

/** 검색 결과 아이템 */
export interface SearchItem {
  id: number;
  name: string;
  groupSlug: string;
  groupName: string;
}

/** 검색 훅 반환 타입 */
export interface UsePriceSearchReturn {
  query: string;
  setQuery: (q: string) => void;
  filteredItems: SearchItem[];
  isSearching: boolean;
}
