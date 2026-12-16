#!/bin/bash
# No connection string is accepted. Create a disposable cluster on a private socket.
set -euo pipefail
cd "$(dirname "$0")/../.."
d=$(mktemp -d /tmp/astra-pg.XXXXXX)
initdb -D "$d/db" -U postgres --no-locale -E UTF8 -A trust >/dev/null
trap 'pg_ctl -D "$d/db" -w -m fast stop >/dev/null && rm -rf -- "$d"' EXIT
pg_ctl -D "$d/db" -l "$d/log" -o "-h '' -k $d" -w start >/dev/null || { cat "$d/log"; exit 1; }
sql() { psql -X -U postgres -h "$d" -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
sql -f scripts/astra/fixture.sql
migration=supabase/migrations/20261214040835_astra_request_rounds.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214051910_astra_fleet.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214082835_bid_robot_pipeline.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214174501_astra_auto_pickup.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214194404_astra_plan_recovery.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214204502_astra_review_sources.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
sql -f scripts/astra/automatic.sql
sql -f scripts/astra/scenario.sql
echo "Astra queue SQL scenarios passed"
