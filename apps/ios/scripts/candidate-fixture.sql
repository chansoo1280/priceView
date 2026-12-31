-- Synthetic iOS CI data; never run against an existing service database.
DO $$ BEGIN
  IF current_database() <> 'priceview_ios_fixture' OR current_user <> 'priceview_fixture'
     OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1'
     OR inet_server_port() <> 55436 THEN
    RAISE EXCEPTION 'Not the isolated fixture database';
  END IF;
END $$;
INSERT INTO districts(name) VALUES
 ('강남구'),('강동구'),('강북구'),('강서구'),('관악구'),('광진구'),('구로구'),('금천구'),('노원구'),('도봉구'),
 ('동대문구'),('동작구'),('마포구'),('서대문구'),('서초구'),('성동구'),('성북구'),('송파구'),('양천구'),
 ('영등포구'),('용산구'),('은평구'),('종로구'),('중구'),('중랑구');
INSERT INTO market_types(name) VALUES ('전통시장'),('대형마트');
-- A long vegetable panel and short fruit panel exercise the real height transition.
INSERT INTO item_groups(slug,name,name_en,name_ja,category,icon,sort_order) VALUES
 ('napa-cabbage','배추','Napa cabbage','白菜','vegetable','/icons/groups/napa-cabbage.svg',10),
 ('radish','무','Korean radish','大根','vegetable','/icons/groups/radish.svg',11),
 ('cabbage','양배추·브로콜리','Cabbage, Broccoli','キャベツ・ブロッコリー','vegetable','/icons/groups/cabbage.svg',12),
 ('leafy','상추·시금치·깻잎','Lettuce, Spinach, Perilla','レタス・ほうれん草・エゴマの葉','vegetable','/icons/groups/leafy.svg',13),
 ('onion-garlic','양파·대파·마늘','Onion, Green onion, Garlic','玉ねぎ・長ねぎ・にんにく','vegetable','/icons/groups/onion-garlic.svg',14),
 ('potato','감자·고구마','Potato, Sweet potato','じゃがいも・さつまいも','vegetable','/icons/groups/potato.svg',15),
 ('carrot','당근','Carrot','にんじん','vegetable','/icons/groups/carrot.svg',16),
 ('cucumber','오이·애호박','Cucumber, Zucchini','きゅうり・ズッキーニ','vegetable','/icons/groups/cucumber.svg',17),
 ('pepper','고추·파프리카','Chili, Bell pepper','唐辛子・パプリカ','vegetable','/icons/groups/pepper.svg',18),
 ('tomato','토마토','Tomato','トマト','vegetable','/icons/groups/tomato.svg',19),
 ('mushroom','버섯','Mushroom','きのこ','vegetable','/icons/groups/mushroom.svg',20),
 ('bean-sprouts','콩나물','Bean sprouts','もやし','vegetable','/icons/groups/bean-sprouts.svg',21),
 ('apple','사과','Apple','りんご','fruit','/icons/groups/apple.svg',30),
 ('pear','배','Korean pear','梨','fruit','/icons/groups/pear.svg',31);
INSERT INTO items(name,name_en,name_ja,group_id,unit)
SELECT CASE WHEN slug='potato' THEN '고구마 100g' ELSE name || ' 100g' END,
 CASE WHEN slug='potato' THEN 'Sweet potato, 100g' ELSE name_en || ', 100g' END,
 CASE WHEN slug='potato' THEN 'さつまいも 100g' ELSE name_ja || ' 100g' END,
 id,'100g' FROM item_groups ORDER BY sort_order;
-- Every item, district and market has deterministic, distinct values and 12 monthly points.
INSERT INTO agg_weekly_prices(item_id,week,district_id,market_type_id,avg_price,min_price,max_price,sample_count)
SELECT i.id, (date '2026-12-21' - 7 * n), d.id, m.id,
 price, price, price, 5
FROM items i CROSS JOIN generate_series(0,60) n
CROSS JOIN (SELECT id FROM districts UNION ALL SELECT NULL::smallint) d
CROSS JOIN (SELECT id FROM market_types UNION ALL SELECT NULL::smallint) m
CROSS JOIN LATERAL (SELECT CASE WHEN m.id = 2 THEN 2222 WHEN m.id = 1 THEN 1333 ELSE 1111 END + n / 4 * 20 AS price) s;
INSERT INTO agg_monthly_prices(item_id,month,district_id,market_type_id,avg_price,min_price,max_price,sample_count)
SELECT i.id, (date '2026-12-01' - n * interval '1 month')::date, d.id, m.id,
 price, price, price, 5
FROM items i CROSS JOIN generate_series(0,14) n
CROSS JOIN (SELECT id FROM districts UNION ALL SELECT NULL::smallint) d
CROSS JOIN (SELECT id FROM market_types UNION ALL SELECT NULL::smallint) m
CROSS JOIN LATERAL (SELECT CASE WHEN m.id = 2 THEN 2222 WHEN m.id = 1 THEN 1333 ELSE 1111 END + n * 20 AS price) s;
INSERT INTO cpi_monthly(region,month,index)
SELECT '서울특별시', (date '2026-12-01' - n * interval '1 month')::date, 114 - n * 0.22
FROM generate_series(0,15) n;
