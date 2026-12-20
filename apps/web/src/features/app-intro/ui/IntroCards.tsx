"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "@/shared/lib/cx";
import { INTRO_CARDS } from "../config/cards";

type Props = {
  /** 건너뛰기 on cards before the last one. */
  onSkip: () => void;
  /** Right-hand button on the last card (시작: go to the district picked on that card). */
  lastAction: ReactNode;
  /** Extra content under the last card's text (first run: 내 위치로 찾기 + 동네 셀렉트). */
  lastExtra?: ReactNode;
};

const navButton = "h-11 min-w-22 rounded-full px-5 text-16 font-semibold";
export const introPrimaryButton = cx(navButton, "bg-active text-on-active disabled:opacity-60");
export const introSecondaryButton = cx(navButton, "bg-white text-ink shadow-control");

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The three intro cards (spec 006). Cards sit side by side in a scroll-snap row, so a swipe
 * turns the page and the buttons scroll to a card. Only the current card is reachable by
 * keyboard and screen reader (`inert` on the others); a live region reads "제목, n / 3".
 * The 이전 button carries `data-intro-prev` so the app's back button can turn back a card.
 */
export function IntroCards({ onSkip, lastAction, lastExtra }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const last = INTRO_CARDS.length - 1;

  const goTo = useCallback((i: number) => {
    const el = scroller.current;
    if (!el) return;
    const next = Math.max(0, Math.min(INTRO_CARDS.length - 1, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    setIndex(next);
  }, []);

  // Read the card from the scroll position only once scrolling settles, so a smooth scroll
  // started by 다음/이전 doesn't bounce the index back through the card it is leaving.
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);
  const onScroll = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = scroller.current;
      if (!el || el.clientWidth === 0) return;
      setIndex(Math.round(el.scrollLeft / el.clientWidth));
    }, 120);
  };

  const current = INTRO_CARDS[index] ?? INTRO_CARDS[0]!;

  return (
    <main className="flex h-dvh flex-col pt-[var(--sat)]">
      <div className="relative flex h-12 flex-none items-center justify-end px-4">
        {/* Hidden title, kept inside the top bar so it never sits under the status bar (N-04). */}
        <h1 className="sr-only top-3">알고싶은 물가 소개</h1>
        {index < last && (
          <button type="button" className="h-10 px-3 text-15 font-medium text-muted" onClick={onSkip}>
            건너뛰기
          </button>
        )}
      </div>

      <div
        ref={scroller}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
      >
        {INTRO_CARDS.map((card, i) => (
          <section
            key={card.title}
            aria-labelledby={`intro-title-${i}`}
            inert={i !== index}
            className="flex h-full w-full flex-none snap-start snap-always flex-col items-center gap-2.5 overflow-y-auto px-6 pt-2 pb-4 text-center"
          >
            <div className="mb-1 flex h-22 w-full flex-none items-center justify-center">
              {i === 0 ? (
                <img src={card.icon} alt="" width={180} height={53} className="h-13 object-contain" />
              ) : (
                <span className="flex size-20 items-center justify-center rounded-full bg-white shadow-raised">
                  <img src={card.icon} alt="" width={48} height={48} className="size-10" />
                </span>
              )}
            </div>
            <h2 id={`intro-title-${i}`} className="text-24 font-extrabold text-ink-strong">
              {card.title}
            </h2>
            <p className="text-17 font-semibold text-ink">{card.summary}</p>
            {card.body.map((line) => (
              <p key={line} className="max-w-90 text-15 text-muted">
                {line}
              </p>
            ))}
            {i === last && lastExtra}
          </section>
        ))}
      </div>

      <div className="flex-none px-5 pt-2 pb-[calc(16px+var(--sab))]">
        <div className="mb-3 flex justify-center gap-2" aria-hidden="true">
          {INTRO_CARDS.map((card, i) => (
            <span key={card.title} className={cx("h-2 rounded-full transition-all motion-reduce:transition-none", i === index ? "w-5 bg-active" : "w-2 bg-line")} />
          ))}
        </div>
        <div className="flex items-center justify-between gap-3">
          {index > 0 ? (
            <button type="button" className={introSecondaryButton} onClick={() => goTo(index - 1)} data-intro-prev>
              이전
            </button>
          ) : (
            <span />
          )}
          {index < last ? (
            <button type="button" className={introPrimaryButton} onClick={() => goTo(index + 1)}>
              다음
            </button>
          ) : (
            lastAction
          )}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {`${current.title}, ${index + 1} / ${INTRO_CARDS.length}`}
      </p>
    </main>
  );
}
