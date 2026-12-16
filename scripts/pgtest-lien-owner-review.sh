#!/usr/bin/env bash
# Temporary PostgreSQL only. Extend the closed-days fixtures with both kinds of notice.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55493}"  # the local Postgres only; the container needs no port
NAME="pgtest-lien-owner-review"
BED="supabase/tests/lien_closed_days"
BASE="supabase/tests/lien_hand_day"
BILLS="supabase/tests/lien_bill_months"
DEADLINES="supabase/migrations/20261010001000_lien_blank_kind_residential.sql"
HAND_DAY="supabase/migrations/20261113190000_lien_hand_day_counts.sql"
BEFORE="supabase/migrations/20261113200000_lien_months_from_bill.sql"
MIGRATION="supabase/migrations/20261118230000_lien_closed_days.sql"
TMP="$(mktemp -d)"

if [ -n "${PGTEST_PG_BIN:-}" ]; then
  DATA="$TMP/data"
  LC_ALL=C "$PGTEST_PG_BIN/initdb" -D "$DATA" -U postgres -A trust >/dev/null
  LC_ALL=C "$PGTEST_PG_BIN/pg_ctl" -D "$DATA" -o "-p $PORT -k ''" -l "$TMP/pg.log" -w start >/dev/null
  trap 'LC_ALL=C "$PGTEST_PG_BIN/pg_ctl" -D "$DATA" -m fast stop >/dev/null 2>&1; rm -rf "$TMP"' EXIT
  # Another session's Postgres may already hold the port; never run the bed on a server that is not this one.
  got="$("$PGTEST_PG_BIN/psql" -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -X -A -t -c "SELECT current_setting('data_directory')")"
  [ "$got" = "$DATA" ] || { echo "port $PORT answers from $got, not this bed; set PGTEST_PORT"; exit 2; }
  run_sql() { "$PGTEST_PG_BIN/psql" -h 127.0.0.1 -p "$PORT" -U postgres -d postgres -X -q -v ON_ERROR_STOP=1 -f - < "$1"; }
else
  command -v docker >/dev/null || { echo "docker not on PATH (or set PGTEST_PG_BIN)"; exit 2; }
  docker info >/dev/null 2>&1 || { echo "docker is not running"; exit 2; }
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  docker run -d --name "$NAME" -e POSTGRES_PASSWORD=pg postgres:15 >/dev/null
  trap 'docker rm -f "$NAME" >/dev/null 2>&1; rm -rf "$TMP"' EXIT
  for _ in $(seq 1 60); do docker exec "$NAME" pg_isready -U postgres -h localhost >/dev/null 2>&1 && break; sleep 1; done
  sleep 2
  run_sql() { docker exec -i -e PGPASSWORD=pg -e PGOPTIONS="${PGOPTIONS:-}" "$NAME" psql -U postgres -h localhost -d postgres -X -q -v ON_ERROR_STOP=1 -f - < "$1"; }
fi

export PGOPTIONS='-c client_min_messages=warning'
run_sql "$BASE/00_schema.sql" >/dev/null
run_sql "$BILLS/10_bills.sql" >/dev/null
run_sql "$BED/10_path.sql" >/dev/null
run_sql "$DEADLINES" >/dev/null
run_sql "$HAND_DAY" >/dev/null
run_sql "$BEFORE" >/dev/null
run_sql "$MIGRATION" >/dev/null
BED="supabase/tests/lien_owner_review"
run_sql "$BED/10_schema.sql" >/dev/null
sed -n '/^CREATE OR REPLACE FUNCTION public.list_lien_retainage_windows/,$p' supabase/migrations/20261009150000_lien_claim_is_billed.sql > "$TMP/retainage.sql"
run_sql "$TMP/retainage.sql" >/dev/null
run_sql "supabase/migrations/20261215064406_lien_owner_review.sql" >/dev/null
run_sql "supabase/migrations/20261215064406_lien_owner_review.sql" >/dev/null
export PGOPTIONS=''
run_sql "$BED/20_scenario.sql"
echo "lien-owner-review bed ok"
