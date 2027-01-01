// 홈 품목의 검색창과 결과 링크 목록.
"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useI18n } from "@/shared/i18n";
import type { SearchItem } from "../model/priceSearch";

interface PriceSearchInputProps {
  gu: string;
  query: string;
  onQueryChange: (q: string) => void;
  filteredItems: SearchItem[];
}

/** 결과는 선택값을 입력하는 listbox가 아니라 상세 화면으로 이동하는 링크다. */
export function PriceSearchInput({ gu, query, onQueryChange, filteredItems: hits }: PriceSearchInputProps) {
  const { t, path } = useI18n();
  const [dismissed, setDismissed] = useState(false);
  const searchContainer = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const showResults = query.trim() !== "" && !dismissed;

  useEffect(() => {
    if (!showResults) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !searchContainer.current?.contains(event.target)) {
        setDismissed(true);
      }
    };
    document.addEventListener("pointerdown", dismissOutside);
    return () => document.removeEventListener("pointerdown", dismissOutside);
  }, [showResults]);

  const navigateResults = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || !showResults) return;
    const links = Array.from(list.current?.querySelectorAll("a") ?? []);
    const focused = document.activeElement;
    const index = links.indexOf(focused as HTMLAnchorElement);
    if (event.key === "Escape") {
      event.preventDefault();
      input.current?.focus();
      setDismissed(true);
    } else if (event.key === "ArrowDown" && links.length) {
      event.preventDefault();
      links[Math.min(index + 1, links.length - 1)]?.focus();
    } else if (event.key === "ArrowUp" && index >= 0) {
      event.preventDefault();
      (links[index - 1] ?? input.current)?.focus();
    } else if (event.key === "Enter" && focused === input.current && links.length) {
      event.preventDefault();
      links[0]?.click();
    }
  };

  return (
    <div ref={searchContainer} className="relative" role="search" onKeyDown={navigateResults}>
      <input
        ref={input}
        type="search"
        className="h-11 w-full rounded-pill bg-page px-4 text-16 text-ink-strong inset-shadow-field placeholder:text-muted"
        placeholder={t.home.searchPlaceholder}
        aria-label={t.home.searchLabel}
        value={query}
        onChange={(e) => { setDismissed(false); onQueryChange(e.target.value); }}
        onFocus={() => setDismissed(false)}
        aria-controls={showResults && hits.length ? "search-results" : undefined}
      />
      {showResults && (
        hits.length === 0 ? (
          <p className="absolute inset-x-0 top-12.5 z-10 rounded-popover bg-white px-4 py-2.5 text-14 text-muted shadow-popover" role="status">
            {t.home.searchEmpty}
          </p>
        ) : (
          <ul
            ref={list}
            id="search-results"
            className="absolute inset-x-0 top-12.5 z-10 rounded-popover bg-white py-1.5 shadow-popover"
            aria-label={t.home.searchLabel}
          >
            {hits.map((i) => (
              <li key={i.id}>
                <Link
                  href={path(`/${gu}/${i.groupSlug}#item-${i.id}`)}
                  prefetch={false}
                  className="flex min-h-11 items-center justify-between gap-3 px-4 py-2.5 text-15 text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                >
                  <span className="min-w-0 wrap-anywhere">{i.name}</span>
                  <span className="text-13 text-right text-muted">{i.groupName}</span>
                </Link>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}
