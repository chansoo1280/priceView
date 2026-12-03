"use client";
import Link from "next/link";
import { useMemo, useState } from "react";

export type SearchItem = { id: number; name: string; groupSlug: string; groupName: string };

/** Find an item by name and jump to its group screen (feature-proposals 3-4). Client-only, no server calls. */
export function ItemSearch({ gu, items }: { gu: string; items: SearchItem[] }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const needle = q.replace(/\s/g, "");
    if (!needle) return [];
    return items.filter((i) => `${i.name}${i.groupName}`.replace(/\s/g, "").includes(needle)).slice(0, 8);
  }, [q, items]);
  return (
    <div className="relative" role="search">
      <input
        type="search"
        className="h-11 w-full rounded-pill bg-page px-4 text-16 text-ink-strong inset-shadow-field placeholder:text-muted"
        placeholder="품목 검색 (예: 깻잎, 고등어)"
        aria-label="품목 검색"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {q.trim() !== "" && (
        <ul className="absolute inset-x-0 top-12.5 z-10 rounded-popover bg-white py-1.5 shadow-popover">
          {hits.length === 0 && <li className="px-4 py-2.5 text-14 text-muted">찾는 품목이 없어요</li>}
          {hits.map((i) => (
            <li key={i.id}>
              <Link href={`/${gu}/${i.groupSlug}`} className="flex justify-between gap-3 px-4 py-2.5 text-15 text-ink">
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
