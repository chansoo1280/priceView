-- Item no. 154 was "쓰레기봉투" (20L 종량제 봉투, 490원, 5 rows on 2026-03-24) and then
-- "위생백" (kitchen bags) from March 2026. The collector merged them by number;
-- they are different items (user decision 2026-12-03).
insert into items (name, needs_review) values ('쓰레기봉투', false) on conflict (name) do nothing;

update item_aliases
set item_id = (select id from items where name = '쓰레기봉투'), match = 'manual'
where source_no = '154' and source_name = '쓰레기봉투';

update prices
set item_id = (select id from items where name = '쓰레기봉투'), flag = null
where item_id = (select id from items where name = '위생백')
  and survey_date = '2026-03-24' and price = 490;

update items set needs_review = false where name = '위생백';

-- Checked 2026-12-03: these merges are correct, mark them reviewed.
-- 팥: the single "2kg" row (2025-01) has remark "500g" and a 500g price (typo in the name).
-- 분유 -> 전지분유: same item no. 152, same 1kg product at marts, renamed after the first weeks of 2026-03.
update item_aliases set match = 'manual'
where (source_no, source_name) in (('139', '팥(붉은팥, 국산) 2kg'), ('152', '분유'));
update items set needs_review = false where name in ('팥(붉은팥, 국산) 500g', '전지분유');
