/**
 * The three intro cards (spec 006 FR-04). Each fact here must match the app:
 * - 매주 수요일: settings 갱신 주기, collector schedule
 * - 4주 vs 평소: entities/price/config/rules.ts WINDOW_WEEKS, USUAL_MONTHS (home "지금 싼 품목 · 평소 대비")
 * - 12개월 흐름: CHART_MONTHS
 * - 위치는 기기 안에서만: privacy policy 3장, features/district-select/model/location.ts
 */
export type IntroCard = {
  title: string;
  summary: string;
  /** One paragraph per sentence group. */
  body: string[];
  icon: string;
};

export const INTRO_CARDS: readonly IntroCard[] = [
  {
    title: "서울 생필품 물가를 한눈에",
    summary: "우리 동네 장바구니 물가, 가입 없이 바로",
    body: [
      "서울 열린데이터광장이 공개하는 가격 자료로 서울 전체와 25개 자치구의 생필품 가격을 보여 드려요.",
      "가격은 매주 수요일에 새로 바뀌어요.",
    ],
    icon: "/icons/logo.svg",
  },
  {
    title: "지금 살 때인지 알려 드려요",
    summary: "평소보다 싼 품목, 비싼 품목",
    body: [
      "최근 4주 가격을 평소 가격과 비교해서 지금 싼 품목과 비싼 품목을 골라 드려요.",
      "전통시장과 대형마트 가격을 나눠 보고, 최근 12개월 흐름과 구별 가격도 비교할 수 있어요.",
    ],
    icon: "/icons/arr-price-down.svg",
  },
  {
    title: "우리 동네부터 볼까요?",
    summary: "내 위치로 동네를 찾아요",
    body: [
      "\u201c내 위치로 찾기\u201d를 누르면 지금 있는 구를 찾아 그 동네 물가를 먼저 보여 드려요.",
      "위치는 버튼을 누를 때만 확인하고, 기기 안에서 구를 찾는 데만 써요. 서버로 보내거나 저장하지 않아요.",
    ],
    icon: "/icons/location.svg",
  },
];
