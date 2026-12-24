#!/usr/bin/env bash
# Runs supabase/tests/clock_carry against a throwaway copy of the WHOLE schema (the clock carries past midnight: the
# switch on a person, the session opened at 12:00 AM after the 11:59 PM close, and who may run the close).
#
#   npm run test:pg:clock-carry
#
# The same bed as scripts/pgtest-bid-day.sh: the Supabase Postgres image with every file in supabase/migrations
# applied in order, then the migration a second time, which must change nothing. The scenario, inside one transaction
# that rolls back: the office changes the switch and nobody changes their own but a dev; nobody signed in runs the
# close, the tick or the carry; the close stamps the last instant of the day and the carry opens one session at
# midnight on the same plan for a person whose switch is on; a person whose switch is off, a session that was itself
# carried, a person back on the clock, a clock out by hand and an archived person are left as they are; a second run
# opens nothing. It raises on its first failed assertion and ends with "clock_carry PASSED". PGTEST_KEEP=1 leaves the
# container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a
# migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-56170}"
NAME="pgtest-clock-carry"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_clock_carries_past_midnight.sql)"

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
# A second run must change nothing: IF NOT EXISTS, the constraint added only when missing, and CREATE OR REPLACE.
for w in $WRITES; do
  psql_as postgres -f - < "$w" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $w"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
out="$(psql_as postgres -f - < supabase/tests/clock_carry/20_scenario.sql 2>&1 || true)"
if ! grep -q "clock_carry PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "clock-carry bed ok"
