"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/shared/i18n";
import { cx } from "@/shared/lib/cx";
import { INTRO_CARD_KEY, INTRO_ICONS } from "../config/cards";

type Props = {
  /** 건너뛰기 on cards before the last one. */
  onSkip: () => void;
  /** Right-hand button on the last card (시작: go to the district picked on that card). */
  lastAction: ReactNode;
  /** Extra content under the last card's text (first run: 내 위치로 찾기 + 동네 셀렉트). */
  lastExtra?: ReactNode;
  /**
   * Top-left control (the language select, spec 007 FR-03). Gets a function that remembers the
   * current card, to call right before the page reloads in another language.
   */
  topLeft?: (rememberCard: () => void) => ReactNode;
  /** Optional top bar spacing for the containing screen, after the safe-area inset. */
  topBarClassName?: string;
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
 * The top-left language select (spec 007 FR-03) reloads the page in the other language on
 * the same card.
 */
export function IntroCards({ onSkip, lastAction, lastExtra, topLeft, topBarClassName }: Props) {
  const { t } = useI18n();
  const cards = t.intro.cards.map((card, i) => ({ ...card, icon: INTRO_ICONS[i]! }));
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const last = cards.length - 1;
  const count = cards.length;

  // Back on the card the language was switched from.
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.sessionStorage.getItem(INTRO_CARD_KEY);
      window.sessionStorage.removeItem(INTRO_CARD_KEY);
    } catch {
      // Storage unavailable: start on the first card.
    }
    const i = Number(saved);
    const el = scroller.current;
    if (!saved || !Number.isInteger(i) || i <= 0 || i >= count || !el) return;
    el.scrollLeft = i * el.clientWidth;
    setIndex(i);
  }, [count]);

  const rememberCard = () => {
    try {
      window.sessionStorage.setItem(INTRO_CARD_KEY, String(index));
    } catch {
      // Storage unavailable: the other language opens on the first card.
    }
  };

  const goTo = useCallback((i: number) => {
    const el = scroller.current;
    if (!el) return;
    const next = Math.max(0, Math.min(count - 1, i));
    el.scrollTo({ left: next * el.clientWidth, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    setIndex(next);
  }, [count]);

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

  const current = cards[index] ?? cards[0]!;

  return (
    <main className="flex h-dvh flex-col pt-[var(--sat)]">
      <div className={cx("relative flex h-12 flex-none items-center justify-between px-4", topBarClassName)}>
        {/* Hidden title, kept inside the top bar so it never sits under the status bar (N-04). */}
        <h1 className="sr-only top-3">{t.intro.srTitle}</h1>
        {topLeft ? topLeft(rememberCard) : <span />}
        {index < last && (
          <button type="button" className="h-11 px-3 text-15 font-medium text-muted" onClick={onSkip}>
            {t.intro.skip}
          </button>
        )}
      </div>

      <div
        ref={scroller} tabIndex={0}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] motion-reduce:scroll-auto [&::-webkit-scrollbar]:hidden"
      >
        {cards.map((card, i) => (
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
          {cards.map((card, i) => (
            <span key={card.title} className={cx("h-2 rounded-full transition-all motion-reduce:transition-none", i === index ? "w-5 bg-active" : "w-2 bg-line")} />
          ))}
        </div>
        <div className="flex items-center justify-between gap-3">
          {index > 0 ? (
            <button type="button" className={introSecondaryButton} onClick={() => goTo(index - 1)} data-intro-prev>
              {t.intro.prev}
            </button>
          ) : (
            <span />
          )}
          {index < last ? (
            <button type="button" className={introPrimaryButton} onClick={() => goTo(index + 1)}>
              {t.intro.next}
            </button>
          ) : (
            lastAction
          )}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {`${current.title}, ${index + 1} / ${cards.length}`}
      </p>
    </main>
  );
}
