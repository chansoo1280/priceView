"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  title: ReactNode;
  district: ReactNode;
  settings: ReactNode;
  search: ReactNode;
  stats: ReactNode;
};

/** Only the stats region folds. Its own content keeps fixed spacing while the grid clips it. */
export function HomeHeader({ title, district, settings, search, stats }: Props) {
  const header = useRef<HTMLElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    let collapsed = false;
    let last = Math.max(0, window.scrollY);
    let anchor = last;
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    const change = (next: boolean) => {
      if (collapsed === next) return;
      // A focusable control in a region that is about to become inert needs a visible destination.
      if (next && details.current?.contains(document.activeElement)) {
        header.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus({ preventScroll: true });
      }
      collapsed = next;
      clearTimeout(timer);
      setAnimating(!reduceMotion.matches);
      setCompact(next);
      if (!reduceMotion.matches) timer = setTimeout(() => setAnimating(false), 250);
    };

    const update = () => {
      raf = 0;
      const y = Math.max(0, window.scrollY);
      if (document.querySelector("dialog[data-home-trends-dialog][open]")) {
        // A modal owns the interaction; do not hide its trigger while it is open.
        anchor = last = y;
        return;
      }
      if (y <= 12) {
        change(false);
        anchor = last = y;
        return;
      }
      // The document may become shorter at the bottom when the header folds.
      // Do not treat the resulting viewport clamp as upward user scrolling.
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (collapsed && y < last && y >= max - 2) {
        anchor = last = y;
        return;
      }
      if (!collapsed && y > 52 && y - anchor >= 12) {
        change(true);
        anchor = y;
      } else if (collapsed && anchor - y >= 12) {
        change(false);
        anchor = y;
      }
      if (collapsed && y > last) anchor = Math.max(anchor, y);
      if (!collapsed && y < last) anchor = Math.min(anchor, y);
      last = y;
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, { passive: true });
    // Sticky UI must not obscure targets reached by keyboard or by a native back navigation.
    const observe = () => {
      if (header.current) document.documentElement.style.setProperty("--home-header-height", `${header.current.offsetHeight}px`);
    };
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(observe);
    if (header.current) observer?.observe(header.current);
    observe();
    return () => {
      window.removeEventListener("scroll", schedule);
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      observer?.disconnect();
      document.documentElement.style.removeProperty("--home-header-height");
    };
  }, []);

  return (
    <header ref={header} className="home-header" data-compact={compact} data-animating={animating}>
      <div className="home-header-row">
        <h1 className="home-header-title">{title}</h1>
        {district}
        <div className="home-header-settings">{settings}</div>
      </div>
      <div className="mt-3">{search}</div>
      <div ref={details} className="home-header-stats" inert={compact} aria-hidden={compact}>
        <div className="home-header-stats-inner">
          <div className="home-header-stats-content">{stats}</div>
        </div>
      </div>
    </header>
  );
}
