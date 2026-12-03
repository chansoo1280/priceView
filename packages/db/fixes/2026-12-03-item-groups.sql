-- 품목군 (docs/web-plan.md 1-3). Groups the ~140 items into ~55 home-screen icons under 6 tabs.
-- Re-runnable: groups are upserted by slug, then every item is (re)assigned by name pattern.
-- Icons: legacy SVGs for meat/egg, Fluent Emoji flat SVGs (MIT) under apps/web/public/icons/groups for the rest.
-- An item matching no pattern keeps group_id NULL and shows under "기타" on the web.
create temporary table group_seed (
  slug text, name text, category text, icon text, sort_order smallint, patterns text[]
) on commit drop;

insert into group_seed values
-- 채소
('napa-cabbage', '배추', 'vegetable', '/icons/groups/napa-cabbage.svg', 10, array['배추%']),
('radish', '무', 'vegetable', '/icons/groups/radish.svg', 11, array['무(%', '무 %']),
('cabbage', '양배추·브로콜리', 'vegetable', '/icons/groups/cabbage.svg', 12, array['양배추%', '브로콜리%']),
('leafy', '상추·시금치·깻잎', 'vegetable', '/icons/groups/leafy.svg', 13, array['상추%', '시금치%', '깻잎%']),
('onion-garlic', '양파·대파·마늘', 'vegetable', '/icons/groups/onion-garlic.svg', 14, array['양파%', '대파%', '깐마늘%']),
('potato', '감자·고구마', 'vegetable', '/icons/groups/potato.svg', 15, array['감자%', '고구마%']),
('carrot', '당근', 'vegetable', '/icons/groups/carrot.svg', 16, array['당근%']),
('cucumber', '오이·애호박', 'vegetable', '/icons/groups/cucumber.svg', 17, array['오이%', '애호박%']),
('pepper', '고추·파프리카', 'vegetable', '/icons/groups/pepper.svg', 18, array['꽈리고추%', '청양고추%', '붉은고추%', '풋고추%', '파프리카%']),
('tomato', '토마토', 'vegetable', '/icons/groups/tomato.svg', 19, array['토마토%', '방울토마토%']),
('mushroom', '버섯', 'vegetable', '/icons/groups/mushroom.svg', 20, array['버섯%']),
('bean-sprouts', '콩나물', 'vegetable', '/icons/groups/bean-sprouts.svg', 21, array['콩나물%']),
-- 과일
('apple', '사과', 'fruit', '/icons/groups/apple.svg', 30, array['사과%']),
('pear', '배', 'fruit', '/icons/groups/pear.svg', 31, array['배(%']),
('citrus', '귤·오렌지', 'fruit', '/icons/groups/citrus.svg', 32, array['귤%', '오렌지%']),
('persimmon', '단감', 'fruit', '/icons/groups/persimmon.svg', 33, array['단감%']),
('grape', '포도', 'fruit', '/icons/groups/grape.svg', 34, array['포도%']),
('strawberry', '딸기', 'fruit', '/icons/groups/strawberry.svg', 35, array['딸기%']),
('melon', '수박·참외', 'fruit', '/icons/groups/melon.svg', 36, array['수박%', '참외%']),
('peach', '복숭아', 'fruit', '/icons/groups/peach.svg', 37, array['복숭아%']),
('banana', '바나나', 'fruit', '/icons/groups/banana.svg', 38, array['바나나%']),
('kiwi', '키위', 'fruit', '/icons/groups/kiwi.svg', 39, array['골드키위%', '키위%']),
('nuts', '대추·밤', 'fruit', '/icons/groups/nuts.svg', 40, array['대추%', '밤(%']),
-- 육류·계란 (legacy SVG icons)
('pork', '돼지고기', 'meat', '/icons/items/pork.svg', 50, array['돼지고기%']),
('beef', '소고기', 'meat', '/icons/items/beef.svg', 51, array['소고기%']),
('chicken', '닭고기', 'meat', '/icons/items/chicken.svg', 52, array['닭고기%']),
('egg', '계란', 'meat', '/icons/items/egg.svg', 53, array['계란%']),
-- 수산
('mackerel', '고등어', 'fish', '/icons/groups/mackerel.svg', 60, array['고등어%']),
('hairtail', '갈치', 'fish', '/icons/groups/hairtail.svg', 61, array['갈치%']),
('croaker', '조기', 'fish', '/icons/groups/croaker.svg', 62, array['조기%']),
('pollock', '명태', 'fish', '/icons/groups/pollock.svg', 63, array['명태%']),
('squid', '오징어', 'fish', '/icons/groups/squid.svg', 64, array['오징어%']),
('shellfish', '새우·조개', 'fish', '/icons/groups/shellfish.svg', 65, array['새우%', '조개%']),
('dried-seafood', '멸치·김', 'fish', '/icons/groups/dried-seafood.svg', 66, array['마른멸치%', '맛김%']),
-- 쌀·가공식품
('rice', '쌀', 'grocery', '/icons/groups/rice.svg', 70, array['쌀(%']),
('flour-noodles', '밀가루·국수', 'grocery', '/icons/groups/flour-noodles.svg', 71, array['밀가루%', '부침가루%', '국수%']),
('ramen', '라면', 'grocery', '/icons/groups/ramen.svg', 72, array['라면%', '컵라면%']),
('ready-meals', '즉석밥·만두·빵', 'grocery', '/icons/groups/ready-meals.svg', 73, array['즉석밥%', '만두%', '빵%', '김치%']),
('tofu-beans', '두부·콩·어묵', 'grocery', '/icons/groups/tofu-beans.svg', 74, array['두부%', '콩 %', '팥%', '어묵%']),
('sauces', '간장·된장·고추장', 'grocery', '/icons/groups/sauces.svg', 75, array['간장%', '된장%', '고추장%']),
('seasoning', '양념·기름', 'grocery', '/icons/groups/seasoning.svg', 76, array['설탕%', '굵은소금%', '식초%', '식용유%', '참기름%', '고춧가루%', '마요네즈%', '케찹%']),
('dairy', '우유·치즈', 'grocery', '/icons/groups/dairy.svg', 77, array['우유%', '치즈%', '전지분유%', '분유%']),
('ham-cans', '햄·소시지·통조림', 'grocery', '/icons/groups/ham-cans.svg', 78, array['햄 %', '소시지%', '통조림%']),
('drinks', '음료·주류', 'grocery', '/icons/groups/drinks.svg', 79, array['생수%', '콜라%', '사이다%', '맥주%', '소주%']),
('snacks', '과자', 'grocery', '/icons/groups/snacks.svg', 80, array['초콜릿%', '캔디%', '에너지바%']),
-- 생활용품
('detergent', '세제', 'household', '/icons/groups/detergent.svg', 90, array['세제%', '주방세제%', '섬유유연제%']),
('bath', '샴푸·비누', 'household', '/icons/groups/bath.svg', 91, array['샴푸%', '바디워시%', '비누%']),
('dental', '치약·칫솔', 'household', '/icons/groups/dental.svg', 92, array['치약%', '칫솔%']),
('tissue', '휴지·물티슈', 'household', '/icons/groups/tissue.svg', 93, array['휴지%', '물티슈%']),
('kitchen-goods', '주방·일회용품', 'household', '/icons/groups/kitchen-goods.svg', 94, array['고무장갑%', '위생백%', '일회용접시%', '일회용컵%', '쓰레기봉투%']),
('hygiene', '위생용품', 'household', '/icons/groups/hygiene.svg', 95, array['기저귀%', '여성용품%', '일회용마스크%']);

insert into item_groups (slug, name, category, icon, sort_order)
select slug, name, category, icon, sort_order from group_seed
on conflict (slug) do update
set name = excluded.name, category = excluded.category, icon = excluded.icon, sort_order = excluded.sort_order;

update items i
set group_id = g.id
from group_seed s
join item_groups g on g.slug = s.slug
where i.name like any (s.patterns);
