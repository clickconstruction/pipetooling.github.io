#!/usr/bin/env bash
# Runs supabase/tests/robot_copy_seal against a throwaway copy of the WHOLE schema (a robot's own copy of a bid is
# closed while the estimator's bid has not gone out and no run of it is scored, punch list #468, step 1:
# sealed_robot_copy_ids() and the three robot_copy_seal policies).
#
#   npm run test:pg:robot-copy-seal
#
# The same bed as scripts/pgtest-bid-hours.sh: the Supabase Postgres image with every file in supabase/migrations
# applied in order, then the migration a second time, which must change nothing. The scenario, inside one transaction
# that rolls back: a person of every bid role reads none of a sealed copy's count rows, prices or notes and all of
# an open copy's; a dev reads every row; a robot reads its own copies and not another robot's; a copy paired by its
# run alone is sealed too; each person's own bid reads as it did; a person can change and delete nothing of a sealed
# copy; the copy opens the moment the bid is sent and closes again if the date is taken off; a scored run opens its copy
# before the send, a void run opens nothing; and the read is worked
# out once a statement, not once a row. It raises on its first failed assertion and ends with
# "robot_copy_seal PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from
# scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55972}"
NAME="pgtest-robot-copy-seal"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# Both files, in stamp order: the second replaces the first one's function, and a re-run of the first alone would put the old one back.
WRITES="$(ls supabase/migrations/*_robot_copy_seal.sql supabase/migrations/*_robot_copy_seal_opens_on_score.sql)"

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
# A second run must change nothing: CREATE OR REPLACE, DROP POLICY IF EXISTS then CREATE POLICY, and grants.
for w in $WRITES; do
  psql_as postgres -f - < "$w" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $w"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
out="$(psql_as postgres -f - < supabase/tests/robot_copy_seal/20_scenario.sql 2>&1 || true)"
if ! grep -q "robot_copy_seal PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "robot-copy-seal bed ok"
