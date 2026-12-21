"use client";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LANG, localePath, type Lang } from "./config";
import { getDictionary } from "./dictionary";

const LangContext = createContext<Lang>(DEFAULT_LANG);

/** Set once per root layout (app/(ko), app/en), so client components know the page language. */
export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

/** Screen text, language and a path helper for client components. */
export function useI18n() {
  const lang = useLang();
  return useMemo(
    () => ({ lang, t: getDictionary(lang), path: (p: string) => localePath(lang, p) }),
    [lang],
  );
}
