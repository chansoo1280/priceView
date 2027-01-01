-- Fill the missing names reported by issue #95 (production item 120).
-- Match the unique canonical source name, since item IDs vary by database.
-- Keep existing translations if either language has already been reviewed.
UPDATE "items"
SET "name_en" = COALESCE("name_en", 'Peach (yellow-fleshed), each'),
    "name_ja" = COALESCE("name_ja", '桃（黄桃）1個')
WHERE "name" = '복숭아(황도) 1개'
  AND ("name_en" IS NULL OR "name_ja" IS NULL);
