// 검색 상태·로직 훅
"use client";

import { useMemo, useState } from "react";
import { searchItems, type SearchItem, type UsePriceSearchReturn } from "./priceSearch";

/** One synchronous search over the small local catalog; no fake loading timer. */
export function usePriceSearch(items: SearchItem[]): UsePriceSearchReturn {
  const [query, setQuery] = useState("");
  const filteredItems = useMemo(() => searchItems(items, query), [query, items]);
  return { query, setQuery, filteredItems };
}
