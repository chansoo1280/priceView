"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import s from "./ItemSearch.module.scss";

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
    <div className={s.box} role="search">
      <input
        type="search"
        className={s.input}
        placeholder="품목 검색 (예: 깻잎, 고등어)"
        aria-label="품목 검색"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {q.trim() !== "" && (
        <ul className={s.results}>
          {hits.length === 0 && <li className={s.none}>찾는 품목이 없어요</li>}
          {hits.map((i) => (
            <li key={i.id}>
              <Link href={`/${gu}/${i.groupSlug}`} className={s.hit}>
                <span>{i.name}</span>
                <span className={s.group}>{i.groupName}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
