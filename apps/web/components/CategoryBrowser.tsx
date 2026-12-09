"use client";
import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { useFavorites } from "@/lib/storage";
import { GroupIcon } from "./GroupIcon";

export type BrowserGroup = { slug: string; name: string; icon: string };
export type BrowserCategory = { key: string; name: string; groups: BrowserGroup[] };

const FAVORITES = "favorites";

/** 개별 패널: 탭 전환 시 불필요 재렌더 방지를 위해 memo로 감싼다. */
const Panel = memo(function Panel({ p, gu }: { p: { key: string; name: string; groups: BrowserGroup[] }; gu: string }) {
  const isFavorites = p.key === FAVORITES;
  return (
    <ul
      key={p.key}
      className="grid shrink-0 basis-full snap-start grid-cols-2 content-start gap-x-2.5 gap-y-3.5 px-5 pt-5 pb-10"
      aria-label={p.name}
    >
      {p.groups.length === 0 && isFavorites && (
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
  );
});

/**
 * Category tabs + group icon grid (legacy SlideTab + IconList). Panels sit side by side
 * and swipe with CSS scroll-snap instead of Swiper.
 *
 * Jank fix (home-ux spec):
 * - Programmatic scroll guards `onScroll` from flipping `active` mid-scroll.
 * - `onScroll` is throttled to once per frame via `requestAnimationFrame`.
 * - Tab underline moves with the track only (no `scrollIntoView`, no page vertical scroll).
 * - Panels are memoized so tab switches don't re-render all tiles.
 * - `overscroll-x-contain` stops browser back gesture / bounce at track edges.
 * - `prefers-reduced-motion` disables smooth scroll.
 */
export function CategoryBrowser({ gu, categories }: { gu: string; categories: BrowserCategory[] }) {
  const [favorites] = useFavorites();
  const all = categories.flatMap((c) => c.groups);
  const favGroups = favorites.map((slug) => all.find((g) => g.slug === slug)).filter((g) => !!g);

  const panels = useMemo(
    () => [{ key: FAVORITES, name: "즐겨찾기", groups: favGroups }, ...categories],
    [favGroups, categories],
  );

  const [active, setActive] = useState(categories[0]?.key ?? FAVORITES);
  const track = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const isScrolling = useRef(false);
  const rafRef = useRef<number | null>(null);

  const reduceMotion =
    typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const show = useCallback(
    (key: string) => {
      setActive(key);
      const index = panels.findIndex((p) => p.key === key);
      const el = track.current;
      if (!el) return;
      isScrolling.current = true;
      el.scrollTo({ left: index * el.clientWidth, behavior: reduceMotion ? "auto" : "smooth" });
      // 탭 줄 가운데 정렬: 탭 컨테이너를 스크롤 (패널 트랙과는 별도 요소)
      const tab = tabs.current?.querySelector(`[data-key="${key}"]`) as HTMLElement | null;
      if (tab && tabs.current) {
        const tabLeft = tab.offsetLeft;
        const tabWidth = tab.offsetWidth;
        const tabTrackWidth = tabs.current.clientWidth;
        tabs.current.scrollTo({ left: tabLeft - tabTrackWidth / 2 + tabWidth / 2, behavior: reduceMotion ? "auto" : "smooth" });
      }
      // 목표 위치 도달 시 isScrolling 해제 (구형 WebView는 목표 도달 여부로 폴백)
      const checkScrollEnd = () => {
        const cur = track.current;
        if (!cur) return;
        const targetLeft = index * cur.clientWidth;
        if (Math.abs(cur.scrollLeft - targetLeft) < 2) {
          isScrolling.current = false;
        } else {
          rafRef.current = requestAnimationFrame(checkScrollEnd);
        }
      };
      rafRef.current = requestAnimationFrame(checkScrollEnd);
    },
    [panels, reduceMotion],
  );

  // Start on the first real category, not on favorites.
  useEffect(() => {
    const el = track.current;
    if (el) el.scrollLeft = el.clientWidth;
  }, []);

  // Keep the tab in step with swipes. Programmatic scroll does not change active.
  const onScroll = useCallback(() => {
    if (isScrolling.current) return;
    const el = track.current;
    if (!el) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const key = panels[Math.round(el.scrollLeft / el.clientWidth)]?.key;
      if (key && key !== active) setActive(key);
      rafRef.current = null;
    });
  }, [panels, active]);

  // 사용자 터치·휠 이벤트로 isScrolling 즉시 해제 (사용자 의도 우선)
  useEffect(() => {
    const onUserInput = () => {
      isScrolling.current = false;
    };
    const el = track.current;
    el?.addEventListener("wheel", onUserInput, { passive: true });
    el?.addEventListener("touchstart", onUserInput, { passive: true });
    return () => {
      el?.removeEventListener("wheel", onUserInput);
      el?.removeEventListener("touchstart", onUserInput);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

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
      <div className="flex scrollbar-none snap-x snap-mandatory overflow-x-auto overscroll-x-contain" ref={track} onScroll={onScroll}>
        {panels.map((p) => (
          <Panel key={p.key} p={p} gu={gu} />
        ))}
      </div>
    </section>
  );
}
