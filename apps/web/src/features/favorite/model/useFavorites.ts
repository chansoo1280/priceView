"use client";
import { useCallback } from "react";
import { KEYS, readStored, useStored } from "@/shared/lib/storage";

/** Favorite group slugs, kept in localStorage, and a toggle. */
export function useFavorites(): [string[], (slug: string) => void] {
  const [raw, setRaw] = useStored(KEYS.favorites, "");
  const list = raw ? raw.split(",") : [];
  const toggle = useCallback(
    (slug: string) => {
      const current = (readStored(KEYS.favorites) ?? "").split(",").filter(Boolean);
      const next = current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug];
      setRaw(next.join(","));
    },
    [setRaw],
  );
  return [list, toggle];
}
