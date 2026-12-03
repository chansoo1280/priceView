/** URL slug for each district (docs/web-plan.md 1-1). `seoul` = 서울 전체. Order = select list order. */
export const DISTRICTS = [
  { slug: "seoul", name: "서울 전체" },
  { slug: "gangnam", name: "강남구" },
  { slug: "gangdong", name: "강동구" },
  { slug: "gangbuk", name: "강북구" },
  { slug: "gangseo", name: "강서구" },
  { slug: "gwanak", name: "관악구" },
  { slug: "gwangjin", name: "광진구" },
  { slug: "guro", name: "구로구" },
  { slug: "geumcheon", name: "금천구" },
  { slug: "nowon", name: "노원구" },
  { slug: "dobong", name: "도봉구" },
  { slug: "dongdaemun", name: "동대문구" },
  { slug: "dongjak", name: "동작구" },
  { slug: "mapo", name: "마포구" },
  { slug: "seodaemun", name: "서대문구" },
  { slug: "seocho", name: "서초구" },
  { slug: "seongdong", name: "성동구" },
  { slug: "seongbuk", name: "성북구" },
  { slug: "songpa", name: "송파구" },
  { slug: "yangcheon", name: "양천구" },
  { slug: "yeongdeungpo", name: "영등포구" },
  { slug: "yongsan", name: "용산구" },
  { slug: "eunpyeong", name: "은평구" },
  { slug: "jongno", name: "종로구" },
  { slug: "jung", name: "중구" },
  { slug: "jungnang", name: "중랑구" },
] as const;

export type District = (typeof DISTRICTS)[number];
export const SEOUL = "seoul";

export function districtBySlug(slug: string): District | undefined {
  return DISTRICTS.find((d) => d.slug === slug);
}

export function districtByName(name: string): District | undefined {
  return DISTRICTS.find((d) => d.name === name);
}

export const MARKET_TYPES = [
  { key: "all", name: "전체" },
  { key: "traditional", name: "전통시장" },
  { key: "mart", name: "대형마트" },
] as const;

export type MarketKey = (typeof MARKET_TYPES)[number]["key"];

export const CATEGORIES = [
  { key: "vegetable", name: "채소" },
  { key: "fruit", name: "과일" },
  { key: "meat", name: "육류·계란" },
  { key: "fish", name: "수산" },
  { key: "grocery", name: "쌀·가공식품" },
  { key: "household", name: "생활용품" },
] as const;
