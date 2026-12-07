#!/usr/bin/env bash
# Runs supabase/tests/robot_fixtures_check against a throwaway copy of the WHOLE schema (Robot fixtures, the check,
# v2.9491, punch list #468, step 2: the answer columns, the missed rows, the rule of who may check, the four doors,
# and take and undo at her right count).
#
#   npm run test:pg:robot-fixtures-check
#
# The same bed as scripts/pgtest-robot-fixtures.sh: the Supabase Postgres image with every file in supabase/migrations
# applied in order, then this migration a second time, which must change nothing. The scenario, inside one transaction
# that rolls back: the rule of who may check reads in words for a bid set Blind, a bid left to a person, a live bid,
# a person switched off, a robot and a broken settings row; the first press opens the check and stamps the run
# assisted, a second changes nothing; every row gets its answer and the last one stamps the read checked; the robot's
# count is never written; take lands her right count and Undo does not keep that row as edited; a missed row writes
# nothing on her count; nobody writes an answer or a missed row directly; and no door opens on a sent bid. It raises
# on its first failed assertion and ends with "robot_fixtures_check PASSED". PGTEST_KEEP=1 leaves the container up.
# Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a migration.
# Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55973}"
NAME="pgtest-robot-fixtures-check"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_robot_fixtures_check.sql)"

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
# A second run must change nothing: the columns, the table, its policy, the functions and the grants.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/robot_fixtures_check/20_scenario.sql 2>&1 || true)"
if ! grep -q "robot_fixtures_check PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "robot-fixtures-check bed ok"
