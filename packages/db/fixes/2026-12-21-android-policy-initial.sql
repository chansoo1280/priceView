-- 이슈 #76: 운영 DB에 Android 업데이트 정책 첫 행(mode off)을 등록한다.
-- 먼저 `pnpm db:migrate`로 0006_android_policy를 적용한 뒤 실행한다.
-- 사용법: pnpm --filter @priceview/db sql fixes/2026-12-21-android-policy-initial.sql
-- 값은 Play Console에 실제 출시된 버전으로 맞춘다. 이미 행이 있으면 아무것도 넣지 않는다.
INSERT INTO android_policies (minimum_version_code, latest_version_code, latest_version_name, mode, reason)
SELECT 1, 5, '1.0.4', 'off', '최초 정책 등록 (이슈 #76)'
WHERE NOT EXISTS (SELECT 1 FROM android_policies);
