// features/price-search/ui/PriceSearchSection.tsx
// 홈 페이지 검색 섹션 (Client Component wrapper)

"use client";

import { usePriceSearch } from "../model/usePriceSearch";
import { PriceSearchInput } from "./PriceSearchInput";
import { PriceSearchFilters } from "./PriceSearchFilters";
import type { SearchItem } from "../types";

interface PriceSearchSectionProps {
  gu: string;
  items: SearchItem[];
}

/** 검색 입력 + 필터 통합 섹션 */
export function PriceSearchSection({ gu, items }: PriceSearchSectionProps) {
  const {
    query,
    setQuery,
    filters,
    setMarketType,
    setSortBy,
    setSortOrder,
    filteredItems,
    isSearching,
  } = usePriceSearch(gu, items);

  return (
    <div className="flex flex-col gap-2">
      <PriceSearchInput
        gu={gu}
        items={items}
        query={query}
        onQueryChange={setQuery}
        filteredItems={filteredItems}
        isSearching={isSearching}
      />
      <PriceSearchFilters
        filters={filters}
        onMarketTypeChange={setMarketType}
        onSortByChange={setSortBy}
        onSortOrderChange={setSortOrder}
      />
    </div>
  );
}