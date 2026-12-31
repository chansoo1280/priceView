"use client";
import { LANG_NAMES, LANGS, isLang, useI18n } from "@/shared/i18n";
import { cx } from "@/shared/lib/cx";
import { switchLanguage } from "../model/switchLanguage";

type Props = {
  /** compact: small pill with a globe on the intro cards. row: right side of a settings row. */
  variant: "compact" | "row";
  /** Runs right before the page switches language (intro: remember the current card). */
  onBeforeSwitch?: () => void;
  className?: string;
};

const chevron =
  "relative after:pointer-events-none after:absolute after:top-1/2 after:right-3 after:size-1.5 after:-translate-y-[70%] after:rotate-45 after:border-r-2 after:border-b-2 after:border-chevron after:content-['']";

/** 한국어 / English select, on the intro cards and in settings (docs/specs/007-english-support FR-03). */
export function LanguageSelect({ variant, onBeforeSwitch, className }: Props) {
  const { lang, t } = useI18n();
  return (
    <label className={cx(variant === "row" ? "flex min-h-13.5 w-full items-center justify-between gap-2 rounded-popover border border-line bg-surface px-3.5 text-ink-strong focus-within:outline-2 focus-within:outline-active" : "inline-flex items-center gap-1.5", chevron, className)}>
      {variant === "compact" && <img src="/icons/globe.svg" alt="" width={20} height={20} className="pointer-events-none absolute left-2.5 size-4.5" />}
      {variant === "row" ? (
        <span className="flex items-center gap-2 font-semibold">
          <img src="/icons/globe.svg" width={22} height={22} alt="" />{t.language.label}
        </span>
      ) : <span className="sr-only">{t.language.label}</span>}
      <select
        className={cx(
          "appearance-none rounded-full text-ink",
          variant === "compact"
            ? "h-11 border border-line bg-white pr-7.5 pl-8 text-14 shadow-control"
            : "min-h-11 bg-transparent pr-4 pl-1 text-right text-15 font-semibold text-ink focus:outline-none",
        )}
        value={lang}
        onChange={(e) => {
          const next = e.target.value;
          if (!isLang(next) || next === lang) return;
          onBeforeSwitch?.();
          switchLanguage(next);
        }}
      >
        {LANGS.map((l) => (
          <option key={l} value={l} lang={l}>
            {LANG_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
