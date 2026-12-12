// features/price-search/ui/PriceSearchInput.tsx
// 검색 입력 컴포넌트

"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { SearchItem } from "../types";

interface PriceSearchInputProps {
  gu: string;
  items: SearchItem[];
  query: string;
  onQueryChange: (q: string) => void;
  filteredItems: SearchItem[];
  isSearching: boolean;
}

/** 품목 검색 입력창 + 드롭다운 결과 */
export function PriceSearchInput({
  gu,
  items,
  query,
  onQueryChange,
  filteredItems,
  isSearching,
}: PriceSearchInputProps) {
  const hits = useMemo(() => {
    const needle = query.replace(/\s/g, "");
    if (!needle) return [];
    return items
      .filter((i) => `${i.name}${i.groupName}`.replace(/\s/g, "").includes(needle))
      .slice(0, 8);
  }, [query, items]);

  const showResults = query.trim() !== "";

  return (
    <div className="relative" role="search">
      <input
        type="search"
        className="h-11 w-full rounded-pill bg-page px-4 text-16 text-ink-strong inset-shadow-field placeholder:text-muted"
        placeholder="품목 검색 (예: 깻잎, 고등어)"
        aria-label="품목 검색"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        aria-busy={isSearching}
        aria-expanded={showResults}
        aria-controls="search-results"
      />
      {showResults && (
        <ul
          id="search-results"
          className="absolute inset-x-0 top-12.5 z-10 rounded-popover bg-white py-1.5 shadow-popover"
          role="listbox"
        >
          {hits.length === 0 && (
            <li className="px-4 py-2.5 text-14 text-muted" role="option">
              찾는 품목이 없어요
            </li>
          )}
          {hits.map((i) => (
            <li key={i.id} role="option">
              <Link
                href={`/${gu}/${i.groupSlug}`}
                className="flex justify-between gap-3 px-4 py-2.5 text-15 text-ink"
              >
                <span>{i.name}</span>
                <span className="text-13 whitespace-nowrap text-muted">{i.groupName}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}