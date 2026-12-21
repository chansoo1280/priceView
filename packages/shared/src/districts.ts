/**
 * Seoul districts with the URL slug the web uses (docs/web-plan.md 1-1). `seoul` = 서울 전체.
 * Order = select list order on the web. `name` is the source spelling (SGG_NM), which the
 * collector sends to the API as a filter and the web matches against `districts.name`.
 * `nameEn` is the English screen name (docs/specs/007-english-support FR-06): Revised Romanization + `-gu`.
 * `nameJa` is the Japanese screen name (docs/specs/008-japanese-support): the districts' kanji names.
 */
export const DISTRICTS = [
  { slug: "seoul", name: "서울 전체", nameEn: "All of Seoul", nameJa: "ソウル全体" },
  { slug: "gangnam", name: "강남구", nameEn: "Gangnam-gu", nameJa: "江南区" },
  { slug: "gangdong", name: "강동구", nameEn: "Gangdong-gu", nameJa: "江東区" },
  { slug: "gangbuk", name: "강북구", nameEn: "Gangbuk-gu", nameJa: "江北区" },
  { slug: "gangseo", name: "강서구", nameEn: "Gangseo-gu", nameJa: "江西区" },
  { slug: "gwanak", name: "관악구", nameEn: "Gwanak-gu", nameJa: "冠岳区" },
  { slug: "gwangjin", name: "광진구", nameEn: "Gwangjin-gu", nameJa: "広津区" },
  { slug: "guro", name: "구로구", nameEn: "Guro-gu", nameJa: "九老区" },
  { slug: "geumcheon", name: "금천구", nameEn: "Geumcheon-gu", nameJa: "衿川区" },
  { slug: "nowon", name: "노원구", nameEn: "Nowon-gu", nameJa: "蘆原区" },
  { slug: "dobong", name: "도봉구", nameEn: "Dobong-gu", nameJa: "道峰区" },
  { slug: "dongdaemun", name: "동대문구", nameEn: "Dongdaemun-gu", nameJa: "東大門区" },
  { slug: "dongjak", name: "동작구", nameEn: "Dongjak-gu", nameJa: "銅雀区" },
  { slug: "mapo", name: "마포구", nameEn: "Mapo-gu", nameJa: "麻浦区" },
  { slug: "seodaemun", name: "서대문구", nameEn: "Seodaemun-gu", nameJa: "西大門区" },
  { slug: "seocho", name: "서초구", nameEn: "Seocho-gu", nameJa: "瑞草区" },
  { slug: "seongdong", name: "성동구", nameEn: "Seongdong-gu", nameJa: "城東区" },
  { slug: "seongbuk", name: "성북구", nameEn: "Seongbuk-gu", nameJa: "城北区" },
  { slug: "songpa", name: "송파구", nameEn: "Songpa-gu", nameJa: "松坡区" },
  { slug: "yangcheon", name: "양천구", nameEn: "Yangcheon-gu", nameJa: "陽川区" },
  { slug: "yeongdeungpo", name: "영등포구", nameEn: "Yeongdeungpo-gu", nameJa: "永登浦区" },
  { slug: "yongsan", name: "용산구", nameEn: "Yongsan-gu", nameJa: "龍山区" },
  { slug: "eunpyeong", name: "은평구", nameEn: "Eunpyeong-gu", nameJa: "恩平区" },
  { slug: "jongno", name: "종로구", nameEn: "Jongno-gu", nameJa: "鍾路区" },
  { slug: "jung", name: "중구", nameEn: "Jung-gu", nameJa: "中区" },
  { slug: "jungnang", name: "중랑구", nameEn: "Jungnang-gu", nameJa: "中浪区" },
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
 * `nameEn`: English tab name (spec 007), `nameJa`: Japanese (spec 008). */
export const MARKET_TYPES = [
  { key: "all", name: "전체", nameEn: "All", nameJa: "すべて" },
  { key: "traditional", name: "전통시장", nameEn: "Traditional markets", nameJa: "伝統市場" },
  { key: "mart", name: "대형마트", nameEn: "Supermarkets", nameJa: "大型スーパー" },
] as const;

export type MarketKey = (typeof MARKET_TYPES)[number]["key"];

/** Market key for a `market_types.name`, or undefined for a type the screens don't show. */
export function marketKeyByName(name: string): Exclude<MarketKey, "all"> | undefined {
  const hit = MARKET_TYPES.find((m) => m.key !== "all" && m.name === name);
  return hit?.key as Exclude<MarketKey, "all"> | undefined;
}

/** Home tabs. `key` is the value of `item_groups.category`. `nameEn`: English tab name (spec 007), `nameJa`: Japanese (spec 008). */
export const CATEGORIES = [
  { key: "vegetable", name: "채소", nameEn: "Vegetables", nameJa: "野菜" },
  { key: "fruit", name: "과일", nameEn: "Fruit", nameJa: "果物" },
  { key: "meat", name: "육류·계란", nameEn: "Meat & Eggs", nameJa: "肉・卵" },
  { key: "fish", name: "수산", nameEn: "Seafood", nameJa: "魚介" },
  { key: "grocery", name: "쌀·가공식품", nameEn: "Rice & Groceries", nameJa: "米・加工食品" },
  { key: "household", name: "생활용품", nameEn: "Household", nameJa: "日用品" },
] as const;

export type CategoryKey = (typeof CATEGORIES)[number]["key"];
