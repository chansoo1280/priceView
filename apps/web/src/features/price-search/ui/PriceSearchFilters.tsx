// features/price-search/ui/PriceSearchFilters.tsx
// 필터 패널 (시장 유형 탭 + 정렬 셀렉트)

"use client";

import { cx } from "@/shared/lib/cx";
import { MARKET_TYPES, type MarketKey } from "@/shared/lib/districts";
import type { PriceSearchFiltersState } from "../types";

interface PriceSearchFiltersProps {
  filters: PriceSearchFiltersState;
  onMarketTypeChange: (type: MarketKey) => void;
  onSortByChange: (by: PriceSearchFiltersState["sortBy"]) => void;
  onSortOrderChange: (order: PriceSearchFiltersState["sortOrder"]) => void;
}

/** 시장 유형 탭 + 정렬 셀렉트 */
export function PriceSearchFilters({
  filters,
  onMarketTypeChange,
  onSortByChange,
  onSortOrderChange,
}: PriceSearchFiltersProps) {
  return (
    <div className="flex flex-col gap-3">
      {/* 시장 유형 탭 */}
      <div
        className="mx-auto mb-2 flex w-fit justify-center rounded-tab shadow-raised"
        role="tablist"
        aria-label="시장 유형"
      >
        {MARKET_TYPES.map((m) => (
          <button
            key={m.key}
            type="button"
            role="tab"
            aria-selected={m.key === filters.marketType}
            className={cx(
              "h-10 min-w-18 border border-r-0 px-3.5 text-16 first:rounded-l-tab last:rounded-r-tab last:border-r",
              m.key === filters.marketType
                ? "border-active bg-active text-on-active"
                : "border-line bg-white text-ink"
            )}
            onClick={() => onMarketTypeChange(m.key)}
          >
            {m.name}
          </button>
        ))}
      </div>

      {/* 정렬 셀렉트 */}
      <div className="flex items-center justify-center gap-2">
        <label htmlFor="sort-by" className="text-14 text-muted">
          정렬
        </label>
        <select
          id="sort-by"
          className="h-9 rounded-field border border-line bg-white px-3 text-14 text-ink focus:border-active focus:outline-none"
          value={`${filters.sortBy}-${filters.sortOrder}`}
          onChange={(e) => {
            const [by, order] = e.target.value.split("-") as [
              PriceSearchFiltersState["sortBy"],
              PriceSearchFiltersState["sortOrder"]
            ];
            onSortByChange(by);
            onSortOrderChange(order);
          }}
        >
          <option value="relevance-desc">관련도순</option>
          <option value="price-asc">가격 낮은순</option>
          <option value="price-desc">가격 높은순</option>
          <option value="change-asc">변동률 낮은순</option>
          <option value="change-desc">변동률 높은순</option>
        </select>
      </div>
    </div>
  );
}