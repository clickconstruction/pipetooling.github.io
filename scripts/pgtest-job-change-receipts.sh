#!/usr/bin/env bash
# Runs supabase/tests/job_change_receipts against a throwaway copy of the WHOLE schema (punch list #494, PR 3: the
# receipt of a change on a job; migration *_job_change_receipts).
#
#   npm run test:pg:job-change-receipts
#
# The Supabase Postgres image with every file in supabase/migrations applied in order, then this migration a second
# time, which must change nothing. The scenario, inside one transaction that rolls back: a signed-in caller reads the
# table and writes one column of it; the four fences and the papers lock reached it; the sender keeps one row a
# person with the service key and a second run adds nothing; a person reads their own rows, the office and the
# estimators read every row, and nobody else reads any; I saw it is stamped with the table's own time, once, on the
# caller's own row alone; a person in training presses nothing; a job shut by a paper holds its rows from the person
# who owes it until they sign; an archived person reads nothing. It raises on its first failed assertion and ends
# with "job_change_receipts PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs
# it from scripts/sql-beds.txt. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55989}"
NAME="pgtest-job-change-receipts"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# Both of the table's migrations, in order: the first restates the papers fence, and the second (a row may name a
# project and no job) restates it again to pass a row with no job, so re-applying the first alone would undo it.
WRITES="$(ls supabase/migrations/*_job_change_receipts.sql supabase/migrations/*_job_change_receipts_project.sql)"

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
# A second run must change nothing: the table and its indexes are there, and the trigger and each policy are made again.
cat $WRITES | psql_as postgres -f - >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/job_change_receipts/20_scenario.sql 2>&1 || true)"
if ! grep -q "job_change_receipts PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "job-change-receipts bed ok"
