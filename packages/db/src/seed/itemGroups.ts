/**
 * 품목군 seed (docs/web-plan.md 1-3, docs/refactoring-report.md P5). Groups the ~140 items into
 * ~55 home-screen icons under the 6 home tabs (CATEGORIES in @priceview/shared).
 *
 * - `pnpm db:seed` upserts every group by slug and (re)assigns every item by name pattern.
 * - The weekly collector calls `assignItemGroups(db, { onlyUngrouped: true })` so a newly
 *   collected item that matches a pattern gets its group without a manual step; items set by
 *   hand are left alone.
 * - An item matching no pattern keeps group_id NULL, shows under "기타" on the web and is listed
 *   by `pnpm collect report` ("items without a group").
 *
 * Patterns are SQL LIKE patterns on items.name. Icons: legacy SVGs for meat/egg, Fluent Emoji
 * flat SVGs (MIT) under apps/web/public/icons/groups for the rest.
 */
import { sql } from "drizzle-orm";
import type { CategoryKey } from "@priceview/shared/districts";
import type { PoolDb } from "../client.ts";

/** A pool db or a transaction on it. */
type Exec = Pick<PoolDb, "execute">;

export interface ItemGroupSeed {
  slug: string;
  name: string;
  /** English screen name (docs/specs/007-english-support FR-06). */
  nameEn: string;
  /** Japanese screen name (docs/specs/008-japanese-support). */
  nameJa: string;
  category: CategoryKey;
  icon: string;
  sortOrder: number;
  patterns: string[];
}

export const ITEM_GROUPS: ItemGroupSeed[] = [
  // 채소
  { slug: "napa-cabbage", name: "배추", nameEn: "Napa cabbage", nameJa: "白菜", category: "vegetable", icon: "/icons/groups/napa-cabbage.svg", sortOrder: 10, patterns: ["배추%"] },
  { slug: "radish", name: "무", nameEn: "Korean radish", nameJa: "大根", category: "vegetable", icon: "/icons/groups/radish.svg", sortOrder: 11, patterns: ["무(%", "무 %"] },
  { slug: "cabbage", name: "양배추·브로콜리", nameEn: "Cabbage, Broccoli", nameJa: "キャベツ・ブロッコリー", category: "vegetable", icon: "/icons/groups/cabbage.svg", sortOrder: 12, patterns: ["양배추%", "브로콜리%"] },
  { slug: "leafy", name: "상추·시금치·깻잎", nameEn: "Lettuce, Spinach, Perilla", nameJa: "レタス・ほうれん草・エゴマの葉", category: "vegetable", icon: "/icons/groups/leafy.svg", sortOrder: 13, patterns: ["상추%", "시금치%", "깻잎%"] },
  { slug: "onion-garlic", name: "양파·대파·마늘", nameEn: "Onion, Green onion, Garlic", nameJa: "玉ねぎ・長ねぎ・にんにく", category: "vegetable", icon: "/icons/groups/onion-garlic.svg", sortOrder: 14, patterns: ["양파%", "대파%", "깐마늘%"] },
  { slug: "potato", name: "감자·고구마", nameEn: "Potato, Sweet potato", nameJa: "じゃがいも・さつまいも", category: "vegetable", icon: "/icons/groups/potato.svg", sortOrder: 15, patterns: ["감자%", "고구마%"] },
  { slug: "carrot", name: "당근", nameEn: "Carrot", nameJa: "にんじん", category: "vegetable", icon: "/icons/groups/carrot.svg", sortOrder: 16, patterns: ["당근%"] },
  { slug: "cucumber", name: "오이·애호박", nameEn: "Cucumber, Zucchini", nameJa: "きゅうり・ズッキーニ", category: "vegetable", icon: "/icons/groups/cucumber.svg", sortOrder: 17, patterns: ["오이%", "애호박%"] },
  { slug: "pepper", name: "고추·파프리카", nameEn: "Chili, Bell pepper", nameJa: "唐辛子・パプリカ", category: "vegetable", icon: "/icons/groups/pepper.svg", sortOrder: 18, patterns: ["꽈리고추%", "청양고추%", "붉은고추%", "풋고추%", "파프리카%"] },
  { slug: "tomato", name: "토마토", nameEn: "Tomato", nameJa: "トマト", category: "vegetable", icon: "/icons/groups/tomato.svg", sortOrder: 19, patterns: ["토마토%", "방울토마토%"] },
  { slug: "mushroom", name: "버섯", nameEn: "Mushroom", nameJa: "きのこ", category: "vegetable", icon: "/icons/groups/mushroom.svg", sortOrder: 20, patterns: ["버섯%"] },
  { slug: "bean-sprouts", name: "콩나물", nameEn: "Bean sprouts", nameJa: "もやし", category: "vegetable", icon: "/icons/groups/bean-sprouts.svg", sortOrder: 21, patterns: ["콩나물%"] },
  // 과일
  { slug: "apple", name: "사과", nameEn: "Apple", nameJa: "りんご", category: "fruit", icon: "/icons/groups/apple.svg", sortOrder: 30, patterns: ["사과%"] },
  { slug: "pear", name: "배", nameEn: "Korean pear", nameJa: "梨", category: "fruit", icon: "/icons/groups/pear.svg", sortOrder: 31, patterns: ["배(%"] },
  { slug: "citrus", name: "귤·오렌지", nameEn: "Tangerine, Orange", nameJa: "みかん・オレンジ", category: "fruit", icon: "/icons/groups/citrus.svg", sortOrder: 32, patterns: ["귤%", "오렌지%"] },
  { slug: "persimmon", name: "단감", nameEn: "Sweet persimmon", nameJa: "甘柿", category: "fruit", icon: "/icons/groups/persimmon.svg", sortOrder: 33, patterns: ["단감%"] },
  { slug: "grape", name: "포도", nameEn: "Grapes", nameJa: "ぶどう", category: "fruit", icon: "/icons/groups/grape.svg", sortOrder: 34, patterns: ["포도%"] },
  { slug: "strawberry", name: "딸기", nameEn: "Strawberry", nameJa: "いちご", category: "fruit", icon: "/icons/groups/strawberry.svg", sortOrder: 35, patterns: ["딸기%"] },
  { slug: "melon", name: "수박·참외", nameEn: "Watermelon, Korean melon", nameJa: "スイカ・チャメ", category: "fruit", icon: "/icons/groups/melon.svg", sortOrder: 36, patterns: ["수박%", "참외%"] },
  { slug: "peach", name: "복숭아", nameEn: "Peach", nameJa: "桃", category: "fruit", icon: "/icons/groups/peach.svg", sortOrder: 37, patterns: ["복숭아%"] },
  { slug: "banana", name: "바나나", nameEn: "Banana", nameJa: "バナナ", category: "fruit", icon: "/icons/groups/banana.svg", sortOrder: 38, patterns: ["바나나%"] },
  { slug: "kiwi", name: "키위", nameEn: "Kiwi", nameJa: "キウイ", category: "fruit", icon: "/icons/groups/kiwi.svg", sortOrder: 39, patterns: ["골드키위%", "키위%"] },
  { slug: "nuts", name: "대추·밤", nameEn: "Jujube, Chestnut", nameJa: "なつめ・栗", category: "fruit", icon: "/icons/groups/nuts.svg", sortOrder: 40, patterns: ["대추%", "밤(%"] },
  // 육류·계란 (legacy SVG icons)
  { slug: "pork", name: "돼지고기", nameEn: "Pork", nameJa: "豚肉", category: "meat", icon: "/icons/items/pork.svg", sortOrder: 50, patterns: ["돼지고기%"] },
  { slug: "beef", name: "소고기", nameEn: "Beef", nameJa: "牛肉", category: "meat", icon: "/icons/items/beef.svg", sortOrder: 51, patterns: ["소고기%"] },
  { slug: "chicken", name: "닭고기", nameEn: "Chicken", nameJa: "鶏肉", category: "meat", icon: "/icons/items/chicken.svg", sortOrder: 52, patterns: ["닭고기%"] },
  { slug: "egg", name: "계란", nameEn: "Eggs", nameJa: "卵", category: "meat", icon: "/icons/items/egg.svg", sortOrder: 53, patterns: ["계란%"] },
  // 수산
  { slug: "mackerel", name: "고등어", nameEn: "Mackerel", nameJa: "サバ", category: "fish", icon: "/icons/groups/mackerel.svg", sortOrder: 60, patterns: ["고등어%"] },
  { slug: "hairtail", name: "갈치", nameEn: "Hairtail", nameJa: "タチウオ", category: "fish", icon: "/icons/groups/hairtail.svg", sortOrder: 61, patterns: ["갈치%"] },
  { slug: "croaker", name: "조기", nameEn: "Yellow croaker", nameJa: "イシモチ（キグチ）", category: "fish", icon: "/icons/groups/croaker.svg", sortOrder: 62, patterns: ["조기%"] },
  { slug: "pollock", name: "명태", nameEn: "Pollock", nameJa: "スケトウダラ", category: "fish", icon: "/icons/groups/pollock.svg", sortOrder: 63, patterns: ["명태%"] },
  { slug: "squid", name: "오징어", nameEn: "Squid", nameJa: "イカ", category: "fish", icon: "/icons/groups/squid.svg", sortOrder: 64, patterns: ["오징어%"] },
  { slug: "shellfish", name: "새우·조개", nameEn: "Shrimp, Clams", nameJa: "エビ・貝", category: "fish", icon: "/icons/groups/shellfish.svg", sortOrder: 65, patterns: ["새우%", "조개%"] },
  { slug: "dried-seafood", name: "멸치·김", nameEn: "Anchovies, Seaweed", nameJa: "煮干し・海苔", category: "fish", icon: "/icons/groups/dried-seafood.svg", sortOrder: 66, patterns: ["마른멸치%", "맛김%"] },
  // 쌀·가공식품
  { slug: "rice", name: "쌀", nameEn: "Rice", nameJa: "米", category: "grocery", icon: "/icons/groups/rice.svg", sortOrder: 70, patterns: ["쌀(%"] },
  { slug: "flour-noodles", name: "밀가루·국수", nameEn: "Flour, Noodles", nameJa: "小麦粉・麺", category: "grocery", icon: "/icons/groups/flour-noodles.svg", sortOrder: 71, patterns: ["밀가루%", "부침가루%", "국수%"] },
  { slug: "ramen", name: "라면", nameEn: "Instant noodles (ramyeon)", nameJa: "インスタントラーメン", category: "grocery", icon: "/icons/groups/ramen.svg", sortOrder: 72, patterns: ["라면%", "컵라면%"] },
  { slug: "ready-meals", name: "즉석밥·만두·빵", nameEn: "Instant rice, Dumplings, Bread", nameJa: "パックご飯・餃子・パン", category: "grocery", icon: "/icons/groups/ready-meals.svg", sortOrder: 73, patterns: ["즉석밥%", "만두%", "빵%", "김치%"] },
  { slug: "tofu-beans", name: "두부·콩·어묵", nameEn: "Tofu, Beans, Fish cake", nameJa: "豆腐・豆・練り物", category: "grocery", icon: "/icons/groups/tofu-beans.svg", sortOrder: 74, patterns: ["두부%", "콩 %", "팥%", "어묵%"] },
  { slug: "sauces", name: "간장·된장·고추장", nameEn: "Soy sauce, Doenjang, Gochujang", nameJa: "醤油・味噌・コチュジャン", category: "grocery", icon: "/icons/groups/sauces.svg", sortOrder: 75, patterns: ["간장%", "된장%", "고추장%"] },
  { slug: "seasoning", name: "양념·기름", nameEn: "Seasonings, Oil", nameJa: "調味料・油", category: "grocery", icon: "/icons/groups/seasoning.svg", sortOrder: 76, patterns: ["설탕%", "굵은소금%", "식초%", "식용유%", "참기름%", "고춧가루%", "마요네즈%", "케찹%"] },
  { slug: "dairy", name: "우유·치즈", nameEn: "Milk, Cheese", nameJa: "牛乳・チーズ", category: "grocery", icon: "/icons/groups/dairy.svg", sortOrder: 77, patterns: ["우유%", "치즈%", "전지분유%", "분유%"] },
  { slug: "ham-cans", name: "햄·소시지·통조림", nameEn: "Ham, Sausage, Canned food", nameJa: "ハム・ソーセージ・缶詰", category: "grocery", icon: "/icons/groups/ham-cans.svg", sortOrder: 78, patterns: ["햄 %", "소시지%", "통조림%"] },
  { slug: "drinks", name: "음료·주류", nameEn: "Drinks, Alcohol", nameJa: "飲み物・お酒", category: "grocery", icon: "/icons/groups/drinks.svg", sortOrder: 79, patterns: ["생수%", "콜라%", "사이다%", "맥주%", "소주%"] },
  { slug: "snacks", name: "과자", nameEn: "Snacks", nameJa: "お菓子", category: "grocery", icon: "/icons/groups/snacks.svg", sortOrder: 80, patterns: ["초콜릿%", "캔디%", "에너지바%"] },
  // 생활용품
  { slug: "detergent", name: "세제", nameEn: "Detergent", nameJa: "洗剤", category: "household", icon: "/icons/groups/detergent.svg", sortOrder: 90, patterns: ["세제%", "주방세제%", "섬유유연제%"] },
  { slug: "bath", name: "샴푸·비누", nameEn: "Shampoo, Soap", nameJa: "シャンプー・石けん", category: "household", icon: "/icons/groups/bath.svg", sortOrder: 91, patterns: ["샴푸%", "바디워시%", "비누%"] },
  { slug: "dental", name: "치약·칫솔", nameEn: "Toothpaste, Toothbrush", nameJa: "歯みがき粉・歯ブラシ", category: "household", icon: "/icons/groups/dental.svg", sortOrder: 92, patterns: ["치약%", "칫솔%"] },
  { slug: "tissue", name: "휴지·물티슈", nameEn: "Tissue, Wet wipes", nameJa: "ティッシュ・ウェットティッシュ", category: "household", icon: "/icons/groups/tissue.svg", sortOrder: 93, patterns: ["휴지%", "물티슈%"] },
  { slug: "kitchen-goods", name: "주방·일회용품", nameEn: "Kitchen, Disposables", nameJa: "台所用品・使い捨て用品", category: "household", icon: "/icons/groups/kitchen-goods.svg", sortOrder: 94, patterns: ["고무장갑%", "위생백%", "일회용접시%", "일회용컵%", "쓰레기봉투%"] },
  { slug: "hygiene", name: "위생용품", nameEn: "Hygiene products", nameJa: "衛生用品", category: "household", icon: "/icons/groups/hygiene.svg", sortOrder: 95, patterns: ["기저귀%", "여성용품%", "일회용마스크%"] },
];

/** The seed as one jsonb parameter, so each statement is a single round trip. */
const seedJson = () => JSON.stringify(ITEM_GROUPS);

/** Insert or update every group by slug. Returns the number of groups written. */
export async function upsertItemGroups(db: Exec): Promise<number> {
  const res = await db.execute(sql`
    insert into item_groups (slug, name, name_en, name_ja, category, icon, sort_order)
    select s.slug, s.name, s."nameEn", s."nameJa", s.category, s.icon, s."sortOrder"
    from jsonb_to_recordset(${seedJson()}::jsonb)
      as s(slug text, name text, "nameEn" text, "nameJa" text, category text, icon text, "sortOrder" smallint)
    on conflict (slug) do update
    set name = excluded.name, name_en = excluded.name_en, name_ja = excluded.name_ja, category = excluded.category, icon = excluded.icon,
        sort_order = excluded.sort_order`);
  return res.rowCount ?? 0;
}

/**
 * Point items at their group by name pattern. With `onlyUngrouped`, only items whose group_id
 * is still NULL are touched. Returns the number of items updated.
 */
export async function assignItemGroups(db: Exec, opts: { onlyUngrouped?: boolean } = {}): Promise<number> {
  const res = await db.execute(sql`
    update items i
    set group_id = g.id
    from jsonb_to_recordset(${seedJson()}::jsonb) as s(slug text, patterns text[]),
         item_groups g
    where g.slug = s.slug
      and i.name like any (s.patterns)
      and (${!opts.onlyUngrouped} or i.group_id is null)
      and i.group_id is distinct from g.id`);
  return res.rowCount ?? 0;
}
