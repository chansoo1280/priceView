// 검색 입력 컴포넌트

"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useI18n } from "@/shared/i18n";
import { searchItems, type SearchItem } from "../model/priceSearch";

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
  const { t, path } = useI18n();
  const hits = useMemo(() => searchItems(items, query), [query, items]);

  const showResults = query.trim() !== "";

  return (
    <div className="relative" role="search">
      <input
        type="search"
        className="h-11 w-full rounded-pill bg-page px-4 text-16 text-ink-strong inset-shadow-field placeholder:text-muted"
        placeholder={t.home.searchPlaceholder}
        aria-label={t.home.searchLabel}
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
              {t.home.searchEmpty}
            </li>
          )}
          {hits.map((i) => (
            <li key={i.id} role="option">
              <Link
                href={path(`/${gu}/${i.groupSlug}`)}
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