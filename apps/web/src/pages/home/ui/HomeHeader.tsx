"use client";

import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  title: ReactNode;
  district: ReactNode;
  settings: ReactNode;
  search: ReactNode;
  stats: ReactNode;
};

/** Only controls stick. Statistics stay in the document flow, so scrolling cannot move the list unexpectedly. */
export function HomeHeader({ title, district, settings, search, stats }: Props) {
  const header = useRef<HTMLElement>(null);
  const details = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controls = header.current;
    const summary = details.current;
    if (!controls || !summary) return;
    let height = 0;
    let intersection: IntersectionObserver | undefined;

    // Scroll-to-focus and keyboard navigation must account for the actual sticky controls,
    // including the safe-area inset and any location status message.
    const measure = () => {
      const nextHeight = controls.offsetHeight;
      if (nextHeight === height) return;
      height = nextHeight;
      document.documentElement.style.setProperty("--home-header-height", height + "px");
      intersection?.disconnect();
      // Only paint changes at the boundary, never padding, height, or the scroll position.
      if (typeof IntersectionObserver !== "undefined") {
        intersection = new IntersectionObserver(([entry]) => {
          if (entry) controls.dataset.statsVisible = String(entry.isIntersecting);
        }, { rootMargin: "-" + height + "px 0px 0px 0px" });
        intersection.observe(summary);
      }
    };
    const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure);
    resize?.observe(controls);
    measure();
    return () => {
      resize?.disconnect();
      intersection?.disconnect();
      document.documentElement.style.removeProperty("--home-header-height");
    };
  }, []);

  return (
    <>
      <header ref={header} className="home-header" data-stats-visible="true">
        <div className="home-header-row">
          <h1 className="home-header-title">{title}</h1>
          {district}
          <div className="home-header-settings">{settings}</div>
        </div>
        <div className="mt-3">{search}</div>
      </header>
      <div ref={details} className="home-header-stats">{stats}</div>
    </>
  );
}
