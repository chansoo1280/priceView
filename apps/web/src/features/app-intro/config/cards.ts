/**
 * The three intro cards (spec 006 FR-04). Text is in the dictionaries (`intro.cards`, same
 * order, docs/specs/007-english-support). Each fact there must match the app:
 * - 매주 수요일: settings 갱신 주기, collector schedule
 * - 4주 vs 평소: entities/price/config/rules.ts WINDOW_WEEKS, USUAL_MONTHS (home "지금 싼 품목 · 평소 대비")
 * - 12개월 흐름: CHART_MONTHS
 * - 위치는 기기 안에서만: privacy policy 3장, features/district-select/model/location.ts
 */
export const INTRO_ICONS: readonly string[] = ["/icons/logo.svg", "/icons/chart.svg", "/icons/location.svg"];

/** Card to reopen after a language switch reloads the page (sessionStorage, spec 007 FR-03). */
export const INTRO_CARD_KEY = "pv.introCard";
