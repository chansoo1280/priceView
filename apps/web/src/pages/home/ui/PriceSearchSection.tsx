// 홈 페이지 검색 섹션 (Client Component wrapper)

"use client";

import { usePriceSearch } from "../model/usePriceSearch";
import { PriceSearchInput } from "./PriceSearchInput";
import type { SearchItem } from "../model/priceSearch";

interface PriceSearchSectionProps {
  gu: string;
  items: SearchItem[];
}

/**
 * 홈 품목 검색 (feature-proposals 3-4). 홈에는 검색창만 둔다:
 * 시장 유형 탭은 품목군·구별 가격 화면에만 있고(web-plan 1-2), 홈 검색 결과는 품목 이름만 보여 주므로 정렬도 없다.
 */
export function PriceSearchSection({ gu, items }: PriceSearchSectionProps) {
  const { query, setQuery, filteredItems, isSearching } = usePriceSearch(items);

  return (
    <PriceSearchInput
      gu={gu}
      items={items}
      query={query}
      onQueryChange={setQuery}
      filteredItems={filteredItems}
      isSearching={isSearching}
    />
  );
}
