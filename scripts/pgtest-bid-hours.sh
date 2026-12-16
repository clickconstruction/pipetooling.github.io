#!/usr/bin/env bash
# Runs supabase/tests/bid_hours against a throwaway copy of the WHOLE schema (a bid's hours, a person a day, punch
# list #475: list_bid_hours over app_private.bid_hours_core).
#
#   npm run test:pg:bid-hours
#
# The same bed as scripts/pgtest-bid-day.sh: the Supabase Postgres image with every file in supabase/migrations
# applied in order, then the migration a second time, which must change nothing. The scenario, inside one transaction
# that rolls back: the card's made-up day comes out as the person answered it; a bid opened and not changed takes its
# own seconds; a clock stop empties the hand; a session that waits on approval, was revoked, is on a real job or is
# clocked onto a bid gives the split nothing; a bid added by hand takes the time said, cut to the day's unseen time;
# a day kept with no times of day gives seen time only; a salaried person's office day gives nothing yet; the hours
# clocked straight onto a bid agree, row for row, with the rule Bid Costs reads today; and every role is answered
# for the bids it reads from the bids table and no other. It also refuses a config.toml that serves app_private to
# the API. It raises on its first failed assertion and ends with "bid_hours PASSED". PGTEST_KEEP=1 leaves the
# container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a
# migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55969}"
NAME="pgtest-bid-hours"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_bid_hours_read.sql)"

# The core checks nothing about its caller, so the API must never serve its schema.
if grep -E '^[[:space:]]*(schemas|extra_search_path)[[:space:]]*=' supabase/config.toml | grep -q 'app_private'; then
  echo "supabase/config.toml serves app_private to the API: take it out"; exit 1
fi

command -v docker >/dev/null || { echo "docker not on PATH"; exit 2; }
docker info >/dev/null 2>&1 || { echo "docker is not running"; exit 2; }

docker rm -f "$NAME" >/dev/null 2>&1 || true
. scripts/pgtest-pull.sh
pgtest_pull_supabase "$IMAGE"
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=pg -p "$PORT:5432" "$IMAGE" >/dev/null
# psql's errors go to this run's own file: a fixed /tmp name may belong to another user on a shared Mac.
ERR="$(mktemp "${TMPDIR:-/tmp}/$NAME.XXXXXX")"
trap '[ -n "${PGTEST_KEEP:-}" ] || docker rm -f "$NAME" >/dev/null 2>&1; rm -f "$ERR"' EXIT
for _ in $(seq 1 90); do docker exec "$NAME" pg_isready -U postgres -h localhost >/dev/null 2>&1 && break; sleep 1; done
sleep 5
psql_as() { local user="$1"; shift; docker exec -i -e PGPASSWORD=pg "$NAME" psql -U "$user" -h localhost -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }

pgtest_migrate
# A second run must change nothing: CREATE SCHEMA IF NOT EXISTS, CREATE OR REPLACE, and grants that name every role.
for w in $WRITES; do
  psql_as postgres -f - < "$w" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $w"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
out="$(psql_as postgres -f - < supabase/tests/bid_hours/20_scenario.sql 2>&1 || true)"
if ! grep -q "bid_hours PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "bid-hours bed ok"
