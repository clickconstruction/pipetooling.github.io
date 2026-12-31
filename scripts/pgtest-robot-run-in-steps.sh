#!/usr/bin/env bash
# Runs supabase/tests/robot_run_in_steps against a throwaway copy of the WHOLE schema (Robots, a run in steps,
# punch list #468, step 4: robot_check_wait(), robot_fixtures_stop(), robot_fixtures_go_on(), robot_run_hold() and
# robot_progress() with the wait).
#
#   npm run test:pg:robot-run-in-steps
#
# The same bed as scripts/pgtest-robot-fixtures-seal.sh: the Supabase Postgres image with every file in
# supabase/migrations applied in order, then this migration a second time, which must change nothing. The scenario,
# inside one transaction that rolls back: the wait reads four hours or the settings' own number; a bid set Blind and
# a sent bid are never stopped; beside her the robot writes its fixtures first and may not measure, price or seal
# while it waits; the first stop seals the fixtures and starts the wait and a second changes nothing; past the wait
# the robot goes on from its own step and reads nothing of hers; when she finishes her check first it goes on from
# her answers on its own rows and the row it missed, and no other fact of hers; the robot's rows read the same
# after her check as before it; a bid that goes out while it waits closes the run; nobody signed in calls the three
# doors; and robot_progress() carries the wait to the page. It raises on its first failed assertion and ends with
# "robot_run_in_steps PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it
# from scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55981}"
NAME="pgtest-robot-run-in-steps"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_robot_run_in_steps.sql)"

command -v docker >/dev/null || { echo "docker not on PATH"; exit 2; }
docker info >/dev/null 2>&1 || { echo "docker is not running"; exit 2; }

docker rm -f "$NAME" >/dev/null 2>&1 || true
. scripts/pgtest-pull.sh
pgtest_pull_supabase "$IMAGE"
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=pg -p "$PORT:5432" "$IMAGE" >/dev/null
ERR="$(mktemp "${TMPDIR:-/tmp}/$NAME.XXXXXX")"
trap '[ -n "${PGTEST_KEEP:-}" ] || docker rm -f "$NAME" >/dev/null 2>&1; rm -f "$ERR"' EXIT
for _ in $(seq 1 90); do docker exec "$NAME" pg_isready -U postgres -h localhost >/dev/null 2>&1 && break; sleep 1; done
sleep 5
psql_as() { local user="$1"; shift; docker exec -i -e PGPASSWORD=pg "$NAME" psql -U "$user" -h localhost -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }

pgtest_migrate
# A second run must change nothing: the columns, the four functions and their grants.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
psql_as postgres -f - < supabase/migrations/20261231083735_sealed_estimator_inputs.sql
out="$(psql_as postgres -f - < supabase/tests/robot_run_in_steps/20_scenario.sql 2>&1 || true)"
if ! grep -q "robot_run_in_steps PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "robot-run-in-steps bed ok"
