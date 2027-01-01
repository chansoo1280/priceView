#!/usr/bin/env bash
# Brand-new local database for the real Next candidate. Never read cloud secrets.
set -euo pipefail
: "${RUNNER_TEMP:?CI runner temp directory required}"
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
if ! brew list --versions postgresql@17 >/dev/null 2>&1; then
  brew install postgresql@17
fi
PGBIN="$(brew --prefix postgresql@17)/bin"
PGDATA="$(mktemp -d "$RUNNER_TEMP/priceview-ios-pg.XXXXXX")"
"$PGBIN/initdb" --pgdata="$PGDATA" --auth=trust --username=priceview_fixture --encoding=UTF8 --no-locale
"$PGBIN/pg_ctl" -D "$PGDATA" -l "$RUNNER_TEMP/priceview-ios-pg.log" -o "-h 127.0.0.1 -p 55436 -k $PGDATA" -w start
URL="postgresql://priceview_fixture@127.0.0.1:55436/priceview_ios_fixture"
"$PGBIN/createdb" -h 127.0.0.1 -p 55436 -U priceview_fixture priceview_ios_fixture
for migration in "$ROOT"/packages/db/drizzle/0*.sql; do
  "$PGBIN/psql" "$URL" -X -v ON_ERROR_STOP=1 -f "$migration"
done
"$PGBIN/psql" "$URL" -X -v ON_ERROR_STOP=1 -f "$ROOT/apps/ios/scripts/candidate-fixture.sql"
# Test app only uses SELECT. Reject accidental writes to the independent fixture too.
"$PGBIN/psql" "$URL" -X -v ON_ERROR_STOP=1 -c "ALTER ROLE priceview_fixture SET default_transaction_read_only TO on;"
echo "PRICEVIEW_IOS_FIXTURE_DB=1" >> "$GITHUB_ENV"
echo "DATABASE_URL=$URL" >> "$GITHUB_ENV"
