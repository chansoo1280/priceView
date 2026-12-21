"use client";
import Link from "next/link";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/shared/lib/cx";
import { useFavorites } from "@/features/favorite";
import { useI18n } from "@/shared/i18n";
import { GroupIcon } from "./GroupIcon";

export type BrowserGroup = { slug: string; name: string; icon: string };
export type BrowserCategory = { key: string; name: string; groups: BrowserGroup[] };

const FAVORITES = "favorites";

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

/**
 * Category tabs + group icon grid (legacy SlideTab + IconList). Panels sit side by side
 * and swipe with CSS scroll-snap instead of Swiper.
 *
 * Smoothness (docs/home-responsiveness-review.md 1):
 * - A tab tap's smooth scroll does not select the panels it passes over (`target`).
 * - `onScroll` runs at most once a frame.
 * - Panels are memoized, so a tab change does not re-render every tile.
 * - The selected tab is centered by scrolling only the tab strip, after taps and swipes alike.
 */
export function CategoryBrowser({ gu, categories }: { gu: string; categories: BrowserCategory[] }) {
  const { t } = useI18n();
  const [favorites] = useFavorites();
  const favKey = favorites.join(",");
  const panels = useMemo(() => {
    const all = categories.flatMap((c) => c.groups);
    const favGroups = favKey
      .split(",")
      .map((slug) => all.find((g) => g.slug === slug))
      .filter((g) => !!g);
    return [{ key: FAVORITES, name: t.home.favorites, groups: favGroups }, ...categories];
  }, [favKey, categories, t]);

  const [active, setActive] = useState(categories[0]?.key ?? FAVORITES);
  const track = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  // Panel index a tab tap is scrolling to. While set, passing panels don't take the selection.
  const target = useRef<number | null>(null);
  const frame = useRef(0);

  const show = (key: string) => {
    const el = track.current;
    const index = panels.findIndex((p) => p.key === key);
    setActive(key);
    if (!el || index < 0) return;
    target.current = index;
    el.scrollTo({ left: index * el.clientWidth, behavior: scrollBehavior() });
  };

  // Start on the first real category, not on favorites.
  useEffect(() => {
    const el = track.current;
    if (el) el.scrollLeft = el.clientWidth;
  }, []);

  const sync = () => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    const index = Math.round(el.scrollLeft / el.clientWidth);
    if (target.current !== null) {
      // WebViews without `scrollend`: let go once the tapped panel is reached.
      if (index !== target.current || Math.abs(el.scrollLeft - index * el.clientWidth) > 2) return;
      target.current = null;
    }
    const key = panels[index]?.key;
    if (key) setActive(key);
  };

  const onScroll = () => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      sync();
    });
  };
  const onScrollEnd = () => {
    target.current = null;
    sync();
  };
  // A finger or wheel during a tap's scroll takes over from it.
  const release = () => {
    target.current = null;
  };

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Center the selected tab by scrolling only the tab strip (scrollIntoView could move the page).
  useEffect(() => {
    const strip = tabs.current;
    const tab = strip?.querySelector<HTMLElement>(`[data-key="${active}"]`);
    if (!strip || !tab) return;
    const offset = tab.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollTo({
      left: strip.scrollLeft + offset - (strip.clientWidth - tab.offsetWidth) / 2,
      behavior: scrollBehavior(),
    });
  }, [active]);

  return (
    <section className="mt-2" aria-label={t.home.categories}>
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
            {p.key === FAVORITES ? `★ ${t.home.favorites}` : p.name}
          </button>
        ))}
      </div>
      <div
        className="flex scrollbar-none snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
        ref={track}
        onScroll={onScroll}
        onScrollEnd={onScrollEnd}
        onTouchStart={release}
        onWheel={release}
      >
        {panels.map((p) => (
          <Panel key={p.key} gu={gu} panel={p} />
        ))}
      </div>
    </section>
  );
}

/** One swipe page of group tiles. Memoized so a tab change does not re-render every tile. */
const Panel = memo(function Panel({ gu, panel }: { gu: string; panel: BrowserCategory }) {
  const { t, path } = useI18n();
  return (
    <ul
      className="grid shrink-0 basis-full snap-start grid-cols-2 content-start gap-x-2.5 gap-y-3.5 px-5 pt-5 pb-10"
      aria-label={panel.name}
    >
      {panel.groups.length === 0 && panel.key === FAVORITES && (
        <li className="col-span-full py-10 text-center text-muted">{t.home.favoritesEmpty}</li>
      )}
      {panel.groups.map((g) => (
        <li key={g.slug}>
          <Link href={path(`/${gu}/${g.slug}`)} className="flex h-full min-h-35 flex-col items-center justify-center gap-2.5 rounded-card bg-tile px-2.5 py-5 text-center shadow-raised-strong">
            <GroupIcon icon={g.icon} />
            <span className="text-18 font-semibold">{g.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
});
