// features/price-search/index.ts
// Public API export

export { PriceSearchInput } from "./ui/PriceSearchInput";
export { PriceSearchFilters } from "./ui/PriceSearchFilters";
export { PriceSearchSection } from "./ui/PriceSearchSection";
export { usePriceSearch } from "./model/usePriceSearch";
// export { searchItemsServer, getSearchSuggestions } from "./api/search"; // 필요시 주석 해제

export type {
  SearchItem,
  PriceSearchFiltersState,
  UsePriceSearchReturn,
} from "./types";