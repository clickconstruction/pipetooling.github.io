#!/usr/bin/env bash
# Runs supabase/tests/schedule_bid_days against a throwaway copy of the WHOLE schema (the bids of the day read from
# the Schedule, punch list #469, step 6: list_schedule_bid_days).
#
#   npm run test:pg:schedule-bid-days
#
# The same bed as scripts/pgtest-bid-day.sh: the Supabase Postgres image with every file in supabase/migrations
# applied in order, then the migration a second time, which must change nothing. The scenario, inside one transaction
# that rolls back: a superintendent, who reads no bid and no kept row, reads an office block's kept bids as a number,
# a name, changed or added and a tab; the master, the office and a dev read the same; an estimator, a helper, a person
# who has left and nobody are refused; a bid taken off, a day with no office block and a block on another job are not
# answered; no size and no time of day is handed out. It raises on its first failed assertion and ends with
# "schedule_bid_days PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from
# scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55968}"
NAME="pgtest-schedule-bid-days"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_schedule_bid_days.sql)"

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
# A second run must change nothing: CREATE OR REPLACE, and grants that name every role.
for w in $WRITES; do
  psql_as postgres -f - < "$w" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $w"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
out="$(psql_as postgres -f - < supabase/tests/schedule_bid_days/20_scenario.sql 2>&1 || true)"
if ! grep -q "schedule_bid_days PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "schedule-bid-days bed ok"
