/**
 * Seoul districts with the URL slug the web uses (docs/web-plan.md 1-1). `seoul` = 서울 전체.
 * Order = select list order on the web. `name` is the source spelling (SGG_NM), which the
 * collector sends to the API as a filter and the web matches against `districts.name`.
 * `nameEn` is the English screen name (docs/specs/007-english-support FR-06): Revised Romanization + `-gu`.
 */
export const DISTRICTS = [
  { slug: "seoul", name: "서울 전체", nameEn: "All of Seoul" },
  { slug: "gangnam", name: "강남구", nameEn: "Gangnam-gu" },
  { slug: "gangdong", name: "강동구", nameEn: "Gangdong-gu" },
  { slug: "gangbuk", name: "강북구", nameEn: "Gangbuk-gu" },
  { slug: "gangseo", name: "강서구", nameEn: "Gangseo-gu" },
  { slug: "gwanak", name: "관악구", nameEn: "Gwanak-gu" },
  { slug: "gwangjin", name: "광진구", nameEn: "Gwangjin-gu" },
  { slug: "guro", name: "구로구", nameEn: "Guro-gu" },
  { slug: "geumcheon", name: "금천구", nameEn: "Geumcheon-gu" },
  { slug: "nowon", name: "노원구", nameEn: "Nowon-gu" },
  { slug: "dobong", name: "도봉구", nameEn: "Dobong-gu" },
  { slug: "dongdaemun", name: "동대문구", nameEn: "Dongdaemun-gu" },
  { slug: "dongjak", name: "동작구", nameEn: "Dongjak-gu" },
  { slug: "mapo", name: "마포구", nameEn: "Mapo-gu" },
  { slug: "seodaemun", name: "서대문구", nameEn: "Seodaemun-gu" },
  { slug: "seocho", name: "서초구", nameEn: "Seocho-gu" },
  { slug: "seongdong", name: "성동구", nameEn: "Seongdong-gu" },
  { slug: "seongbuk", name: "성북구", nameEn: "Seongbuk-gu" },
  { slug: "songpa", name: "송파구", nameEn: "Songpa-gu" },
  { slug: "yangcheon", name: "양천구", nameEn: "Yangcheon-gu" },
  { slug: "yeongdeungpo", name: "영등포구", nameEn: "Yeongdeungpo-gu" },
  { slug: "yongsan", name: "용산구", nameEn: "Yongsan-gu" },
  { slug: "eunpyeong", name: "은평구", nameEn: "Eunpyeong-gu" },
  { slug: "jongno", name: "종로구", nameEn: "Jongno-gu" },
  { slug: "jung", name: "중구", nameEn: "Jung-gu" },
  { slug: "jungnang", name: "중랑구", nameEn: "Jungnang-gu" },
] as const;

export type District = (typeof DISTRICTS)[number];
export const SEOUL = "seoul";

/** The 25 real districts (without 서울 전체), as the source spells them. */
export const DISTRICT_NAMES: readonly string[] = DISTRICTS.filter((d) => d.slug !== SEOUL).map((d) => d.name);

export function districtBySlug(slug: string): District | undefined {
  return DISTRICTS.find((d) => d.slug === slug);
}

export function districtByName(name: string): District | undefined {
  return DISTRICTS.find((d) => d.name === name);
}

/** Market types. `name` is the source spelling (MRKT_TYPE_SE_NM) stored in `market_types.name`.
 * `nameEn`: English tab name (spec 007). */
export const MARKET_TYPES = [
  { key: "all", name: "전체", nameEn: "All" },
  { key: "traditional", name: "전통시장", nameEn: "Traditional markets" },
  { key: "mart", name: "대형마트", nameEn: "Supermarkets" },
] as const;

export type MarketKey = (typeof MARKET_TYPES)[number]["key"];

/** Market key for a `market_types.name`, or undefined for a type the screens don't show. */
export function marketKeyByName(name: string): Exclude<MarketKey, "all"> | undefined {
  const hit = MARKET_TYPES.find((m) => m.key !== "all" && m.name === name);
  return hit?.key as Exclude<MarketKey, "all"> | undefined;
}

/** Home tabs. `key` is the value of `item_groups.category`. `nameEn`: English tab name (spec 007). */
export const CATEGORIES = [
  { key: "vegetable", name: "채소", nameEn: "Vegetables" },
  { key: "fruit", name: "과일", nameEn: "Fruit" },
  { key: "meat", name: "육류·계란", nameEn: "Meat & Eggs" },
  { key: "fish", name: "수산", nameEn: "Seafood" },
  { key: "grocery", name: "쌀·가공식품", nameEn: "Rice & Groceries" },
  { key: "household", name: "생활용품", nameEn: "Household" },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]["key"];
