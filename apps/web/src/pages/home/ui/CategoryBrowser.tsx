"use client";
import Link from "next/link";
import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type WheelEvent, type TouchEvent } from "react";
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

/** Swipeable categories. The selected panel alone participates in keyboard/a11y navigation
 * and determines the track height, so an empty favorite panel does not inherit another panel's height. */
export function CategoryBrowser({ gu, categories }: { gu: string; categories: BrowserCategory[] }) {
  const { t } = useI18n();
  const [favorites] = useFavorites();
  const favKey = favorites.join(",");
  const panels = useMemo(() => {
    const all = categories.flatMap((c) => c.groups);
    const favGroups = favKey.split(",").map((slug) => all.find((g) => g.slug === slug)).filter((g) => !!g);
    return [{ key: FAVORITES, name: t.home.favorites, groups: favGroups }, ...categories];
  }, [favKey, categories, t]);

  const [active, setActive] = useState(categories[0]?.key ?? FAVORITES);
  const track = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const tabBaseId = useId();
  const activeIndex = useRef(categories.length ? 1 : 0);
  const target = useRef<number | null>(null);
  const moving = useRef(false);
  const dragging = useRef(false);
  const touchOrigin = useRef<{ x: number; y: number } | null>(null);
  const heldHeight = useRef(0);
  const panelHeights = useRef<number[]>([]);
  const frame = useRef(0);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const select = (index: number) => {
    const key = panels[index]?.key;
    if (key) {
      activeIndex.current = index;
      setActive(key);
    }
  };

  // Panel sizes only change when their content or the viewport changes. Measure on
  // mount/resize, not on every touch and scroll callback.
  const refreshPanelSizes = (el: HTMLDivElement) => {
    panelHeights.current = Array.from(el.children, panel => (panel as HTMLElement).offsetHeight);
  };
  const panelSize = (el: HTMLDivElement, index: number) =>
    panelHeights.current[index] ?? (el.children[index] as HTMLElement | undefined)?.offsetHeight ?? 0;

  // Include all panels that can be seen along a programmatic slide, even a long jump.
  const routeHeight = (el: HTMLDivElement, destination?: number, position = el.scrollLeft / Math.max(1, el.clientWidth)) => {
    const from = Math.max(0, Math.floor(Math.min(position, destination ?? position)));
    const to = Math.min(el.children.length - 1, Math.ceil(Math.max(position, destination ?? position)));
    let height = 0;
    for (let index = from; index <= to; index++) height = Math.max(height, panelSize(el, index));
    return height;
  };

  // Height is written before horizontal motion and never reduced while panels are passing
  // each other. This also fixes a rapid retap while the previous height is shrinking.
  const preserveHeight = (el: HTMLDivElement, destination?: number, position?: number) => {
    if (!moving.current) {
      moving.current = true;
      heldHeight.current = Math.ceil(el.getBoundingClientRect().height);
      el.style.transition = "none";
    }
    heldHeight.current = Math.max(heldHeight.current, routeHeight(el, destination, position));
    const height = heldHeight.current + "px";
    if (el.style.height !== height) el.style.height = height;
  };

  const finish = (el: HTMLDivElement, index: number, animate: boolean) => {
    clearTimeout(settleTimer.current);
    target.current = null;
    moving.current = false;
    select(index);
    const height = panelSize(el, index);
    heldHeight.current = height;
    // Only shrink after horizontal alignment; expanding is immediate so content never clips.
    el.style.transition = animate && height < el.getBoundingClientRect().height - 1 && scrollBehavior() === "smooth"
      ? "height 180ms ease-out"
      : "none";
    el.style.height = `${height}px`;
  };

  // Commit non-animated alignment without allowing CSS scroll snap to retain a stale
  // snap point during initial hydration, resize, or a reduced-motion tab selection.
  const alignInstant = (el: HTMLDivElement, index: number) => {
    const snap = el.style.scrollSnapType;
    el.style.scrollSnapType = "none";
    el.scrollTo({ left: index * el.clientWidth, behavior: "instant" });
    // Read the committed scroll position before restoring normal touch/trackpad snapping.
    void el.scrollLeft;
    el.style.scrollSnapType = snap;
  };

  const settle = (allowInterruptedTarget = false) => {
    const el = track.current;
    if (!el || dragging.current) return;
    const width = el.clientWidth;
    if (!width) return;
    const left = el.scrollLeft;
    const index = Math.max(0, Math.min(panels.length - 1, Math.round(left / width)));
    if (Math.abs(left - index * width) > 2) {
      // Scrollend alone may be stale; repair a stopped partial position after inactivity.
      if (!allowInterruptedTarget || !moving.current) return;
      const destination = target.current ?? index;
      alignInstant(el, destination);
      finish(el, destination, true);
      return;
    }
    // A scrollend from a superseded animation cannot finish the newest tap.
    if (target.current !== null && index !== target.current && !allowInterruptedTarget) return;
    if (moving.current) finish(el, index, true);
  };

  const deferSettle = () => {
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => settle(true), 160);
  };

  const show = (key: string) => {
    const el = track.current;
    const index = panels.findIndex((p) => p.key === key);
    if (!el || index < 0) return;
    select(index);
    target.current = index;
    clearTimeout(settleTimer.current);
    const behavior = scrollBehavior();
    if (behavior === "auto") {
      alignInstant(el, index);
      finish(el, index, false);
      return;
    }
    preserveHeight(el, index);
    if (Math.abs(el.scrollLeft - index * el.clientWidth) <= 2) {
      finish(el, index, true);
      return;
    }
    el.scrollTo({ left: index * el.clientWidth, behavior });
    deferSettle();
  };

  const onScroll = () => {
    deferSettle();
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const el = track.current;
      if (!el) return;
      const width = el.clientWidth;
      if (!width) return;
      const left = el.scrollLeft;
      const position = left / width;
      const index = Math.round(position);
      const aligned = Math.abs(left - index * width) <= 2;
      // User horizontal motion reserves height before native scrolling. A late browser
      // scroll event without such motion must not select a different category.
      if (!moving.current && target.current === null) {
        if (!aligned || index !== activeIndex.current) {
          alignInstant(el, activeIndex.current);
        }
        return;
      }
      preserveHeight(el, target.current ?? undefined, position);
      if (target.current === null) select(index);
    });
  };
  const onScrollEnd = () => {
    settle();
  };
  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    target.current = null;
    dragging.current = true;
    const touch = event.touches[0];
    touchOrigin.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
    clearTimeout(settleTimer.current);
  };
  const onTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    const el = track.current;
    const origin = touchOrigin.current;
    const touch = event.touches[0];
    if (!el || !origin || !touch) return;
    const width = el.clientWidth;
    if (!width) return;
    const dx = touch.clientX - origin.x;
    const dy = touch.clientY - origin.y;
    if (Math.abs(dx) < 4 || Math.abs(dx) <= Math.abs(dy)) return;
    // Reserve the neighboring panel before the compositor's first horizontal scroll frame.
    // Vertical drags and simple taps do not change the height.
    const position = el.scrollLeft / width;
    const next = dx < 0 ? Math.min(panels.length - 1, Math.floor(position) + 1) : Math.max(0, Math.ceil(position) - 1);
    preserveHeight(el, next, position);
  };
  const onTouchEnd = () => {
    dragging.current = false;
    touchOrigin.current = null;
    deferSettle();
  };
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
    const el = track.current;
    if (!delta || !el) return;
    const width = el.clientWidth;
    if (!width) return;
    target.current = null;
    const unit = event.deltaMode === 2 ? width : event.deltaMode === 1 ? 40 : 1;
    const position = el.scrollLeft / width;
    const projected = position + delta * unit / width;
    const next = Math.max(0, Math.min(panels.length - 1, delta > 0 ? Math.ceil(projected) : Math.floor(projected)));
    preserveHeight(el, next, position);
    deferSettle();
  };

  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    let width = el.clientWidth;
    const align = () => {
      const index = Math.max(0, Math.min(panels.length - 1, target.current ?? activeIndex.current));
      alignInstant(el, index);
      finish(el, index, false);
    };
    // Initial paint aligns the first real panel rather than stretching to the tallest.
    refreshPanelSizes(el);
    align();
    const measure = () => {
      refreshPanelSizes(el);
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        align();
      } else if (moving.current) {
        preserveHeight(el, target.current ?? undefined);
      } else {
        const height = panelSize(el, activeIndex.current);
        if (height !== heldHeight.current) finish(el, activeIndex.current, false);
      }
    };
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : undefined;
    for (const panel of el.children) observer?.observe(panel);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      clearTimeout(settleTimer.current);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [panels]);

  // Center only the tab strip; never move the page vertically.
  useEffect(() => {
    const strip = tabs.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!strip || !tab) return;
    const offset = tab.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollTo({
      left: strip.scrollLeft + offset - (strip.clientWidth - tab.offsetWidth) / 2,
      behavior: scrollBehavior(),
    });
  }, [active]);

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next: number;
    if (event.key === "ArrowRight") next = (index + 1) % panels.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + panels.length) % panels.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = panels.length - 1;
    else return;
    event.preventDefault();
    tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus({ preventScroll: true });
    const panel = panels[next];
    if (panel) show(panel.key);
  };

  return (
    <section className="mt-2" aria-label={t.home.categories}>
      <div
        className="mx-4 flex scrollbar-none gap-1.5 overflow-x-auto rounded-pill bg-surface p-0.75 shadow-raised"
        role="tablist"
        aria-label={t.home.categories}
        ref={tabs}
      >
        {panels.map((p, index) => (
          <button
            key={p.key}
            id={`${tabBaseId}-tab-${p.key}`}
            type="button"
            role="tab"
            aria-controls={`${tabBaseId}-panel-${p.key}`}
            aria-selected={p.key === active}
            aria-label={p.key === FAVORITES ? t.home.favorites : undefined}
            title={p.key === FAVORITES ? t.home.favorites : undefined}
            tabIndex={p.key === active ? 0 : -1}
            className={cx(
              "h-11 flex-none rounded-pill text-15 font-medium transition-[background] duration-200 focus-visible:outline-2 focus-visible:outline-offset-[-2px]",
              p.key === FAVORITES ? "grid w-11 place-items-center" : "px-4",
              p.key === active ? "bg-active text-on-active focus-visible:outline-white" : "bg-transparent text-tab-ink",
            )}
            onClick={() => show(p.key)}
            onKeyDown={(e) => onTabKey(e, index)}
          >
            {p.key === FAVORITES ? (
              <img src="/icons/favorite-active.svg" alt="" width={20} height={20} className={cx("brightness-0", p.key === active && "invert")} />
            ) : p.name}
          </button>
        ))}
      </div>
      <div
        className="flex items-start scrollbar-none snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain"
        ref={track}
        onScroll={onScroll}
        onScrollEnd={onScrollEnd}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onWheel={onWheel}
      >
        {panels.map((p) => (
          <Panel key={p.key} gu={gu} panel={p} active={p.key === active} tabBaseId={tabBaseId} />
        ))}
      </div>
    </section>
  );
}

/** One swipe page; the list's name is kept for assistive tech and existing navigation. */
const Panel = memo(function Panel({ gu, panel, active, tabBaseId }: { gu: string; panel: BrowserCategory; active: boolean; tabBaseId: string }) {
  const { t, path } = useI18n();
  return (
    <div
      id={`${tabBaseId}-panel-${panel.key}`}
      role="tabpanel"
      aria-labelledby={`${tabBaseId}-tab-${panel.key}`}
      inert={!active} aria-hidden={!active}
      tabIndex={active && panel.groups.length === 0 ? 0 : undefined}
      className="shrink-0 basis-full snap-start"
    >
      <ul className="grid grid-cols-2 content-start gap-x-2.5 gap-y-3.5 px-5 pt-2 pb-10" aria-label={panel.name}>
        {panel.groups.length === 0 && panel.key === FAVORITES && (
          <li className="col-span-full py-10 text-center text-muted">{t.home.favoritesEmpty}</li>
        )}
        {panel.groups.map((g) => (
          <li key={g.slug}>
            <Link href={path(`/${gu}/${g.slug}`)} prefetch={false} className="flex h-full min-h-35 flex-col items-center justify-center gap-2.5 rounded-card bg-tile px-2.5 py-5 text-center shadow-raised-strong">
              <GroupIcon icon={g.icon} />
              <span className="text-18 font-semibold">{g.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
});
