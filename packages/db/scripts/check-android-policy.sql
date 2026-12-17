-- Run on a disposable migrated test database. Roll back all test rows.
BEGIN;
DO $$
DECLARE
  first_id int;
  active_id int;
BEGIN
  INSERT INTO android_policies(minimum_version_code, latest_version_code, latest_version_name, mode, reason)
    VALUES (1, 4, '1.0.3', 'off', 'test initial') RETURNING id INTO first_id;
  INSERT INTO android_policies(minimum_version_code, latest_version_code, latest_version_name, mode, reason)
    VALUES (3, 5, '1.0.4', 'recommend', 'test change') RETURNING id INTO active_id;
  BEGIN
    INSERT INTO android_policies(minimum_version_code, latest_version_code, latest_version_name, mode, reason)
      VALUES (3, 5, '1.0.4', 'enforce', '');
    RAISE EXCEPTION 'missing audit reason accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  IF (SELECT max(id) FROM android_policies) <> active_id OR
     NOT EXISTS (SELECT FROM android_policies WHERE id = first_id AND mode = 'off') THEN
    RAISE EXCEPTION 'policy history is inconsistent';
  END IF;
END $$;
ROLLBACK;
