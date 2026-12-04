"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { useFavorites } from "@/lib/storage";
import { GroupIcon } from "./GroupIcon";

export type BrowserGroup = { slug: string; name: string; icon: string };
export type BrowserCategory = { key: string; name: string; groups: BrowserGroup[] };

const FAVORITES = "favorites";

/**
 * Category tabs + group icon grid (legacy SlideTab + IconList). Panels sit side by side
 * and swipe with CSS scroll-snap instead of Swiper.
 */
export function CategoryBrowser({ gu, categories }: { gu: string; categories: BrowserCategory[] }) {
  const [favorites] = useFavorites();
  const all = categories.flatMap((c) => c.groups);
  const favGroups = favorites.map((slug) => all.find((g) => g.slug === slug)).filter((g) => !!g);
  const panels = [{ key: FAVORITES, name: "즐겨찾기", groups: favGroups }, ...categories];

  const [active, setActive] = useState(categories[0]?.key ?? FAVORITES);
  const track = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);

  const show = (key: string) => {
    setActive(key);
    const index = panels.findIndex((p) => p.key === key);
    track.current?.scrollTo({ left: index * track.current.clientWidth, behavior: "smooth" });
  };

  // Start on the first real category, not on favorites.
  useEffect(() => {
    const el = track.current;
    if (el) el.scrollLeft = el.clientWidth;
  }, []);

  // Keep the tab in step with swipes.
  const onScroll = () => {
    const el = track.current;
    if (!el) return;
    const key = panels[Math.round(el.scrollLeft / el.clientWidth)]?.key;
    if (key && key !== active) setActive(key);
  };

  useEffect(() => {
    tabs.current?.querySelector(`[data-key="${active}"]`)?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [active]);

  return (
    <section className="mt-2" aria-label="품목 분류">
      <div
        className="mx-4 flex scrollbar-none gap-1.5 overflow-x-auto rounded-pill bg-surface p-0.75 shadow-raised"
        role="tablist"
        ref={tabs}
      >
        {panels.map((p) => (
          <button
            key={p.key}
            data-key={p.key}
            type="button"
            role="tab"
            aria-selected={p.key === active}
            className={cx(
              "h-8.5 flex-none rounded-pill px-4 text-15 font-medium transition-[background] duration-200",
              p.key === active ? "bg-active text-on-active" : "bg-transparent text-tab-ink",
            )}
            onClick={() => show(p.key)}
          >
            {p.key === FAVORITES ? "★ 즐겨찾기" : p.name}
          </button>
        ))}
      </div>
      <div className="flex scrollbar-none snap-x snap-mandatory overflow-x-auto" ref={track} onScroll={onScroll}>
        {panels.map((p) => (
          <ul
            key={p.key}
            className="grid shrink-0 basis-full snap-start grid-cols-2 content-start gap-x-2.5 gap-y-3.5 px-5 pt-5 pb-10"
            aria-label={p.name}
          >
            {p.groups.length === 0 && p.key === FAVORITES && (
              <li className="col-span-full py-10 text-center text-muted">품목 화면에서 ☆를 누르면 여기에 모여요.</li>
            )}
            {p.groups.map((g) => (
              <li key={g.slug}>
                <Link href={`/${gu}/${g.slug}`} className="flex h-full min-h-35 flex-col items-center justify-center gap-2.5 rounded-card bg-tile px-2.5 py-5 text-center shadow-raised-strong">
                  <GroupIcon icon={g.icon} />
                  <span className="text-18 font-semibold">{g.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}
