"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useFavorites } from "@/lib/storage";
import { GroupIcon } from "./GroupIcon";
import s from "./CategoryBrowser.module.scss";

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
    <section className={s.browser} aria-label="품목 분류">
      <div className={s.tabs} role="tablist" ref={tabs}>
        {panels.map((p) => (
          <button
            key={p.key}
            data-key={p.key}
            type="button"
            role="tab"
            aria-selected={p.key === active}
            className={`${s.tab} ${p.key === active ? s.active : ""}`}
            onClick={() => show(p.key)}
          >
            {p.key === FAVORITES ? "★ 즐겨찾기" : p.name}
          </button>
        ))}
      </div>
      <div className={s.track} ref={track} onScroll={onScroll}>
        {panels.map((p) => (
          <ul key={p.key} className={s.grid} aria-label={p.name}>
            {p.groups.length === 0 && p.key === FAVORITES && (
              <li className={s.emptyNote}>품목 화면에서 ☆를 누르면 여기에 모여요.</li>
            )}
            {p.groups.map((g) => (
              <li key={g.slug}>
                <Link href={`/${gu}/${g.slug}`} className={s.tile}>
                  <GroupIcon icon={g.icon} />
                  <span className={s.name}>{g.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}
