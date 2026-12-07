#!/usr/bin/env bash
# Runs supabase/tests/robot_fixtures_seal against a throwaway copy of the WHOLE schema (Robot fixtures, the read rule,
# v2.9500, punch list #468, step 2: sealed_robot_fixture_pull_ids() and the two robot_fixtures_seal policies).
#
#   npm run test:pg:robot-fixtures-seal
#
# The same bed as scripts/pgtest-robot-copy-seal.sh: the Supabase Postgres image with every file in
# supabase/migrations applied in order, then this migration a second time, which must change nothing. The scenario,
# inside one transaction that rolls back: while the robot is still working an estimator and the office read no read,
# no row, no price and no total, a dev and the service role read all of it, and the page still counts the fixtures
# and finds the read through its functions; the read opens at the robot's seal, by the run that wrote it, by a run
# on its shell or by the bid's newest run, and closes again when the seal is taken off; it opens by her check before
# the seal, by a row in her count or set aside, and by the send; a robot's read on its own shell is left alone; and
# the read is worked out once a statement, not once a row. It raises on its first failed assertion and ends with
# "robot_fixtures_seal PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it
# from scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55974}"
NAME="pgtest-robot-fixtures-seal"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_robot_fixtures_seal.sql)"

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
# A second run must change nothing: the function, its grants and the two policies.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/robot_fixtures_seal/20_scenario.sql 2>&1 || true)"
if ! grep -q "robot_fixtures_seal PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "robot-fixtures-seal bed ok"
