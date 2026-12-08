#!/usr/bin/env bash
# Runs supabase/tests/estimates_contract_job against a throwaway copy of the WHOLE schema (punch list #491, PR 7: the
# one typed column that names a change order's job; migration *_estimates_contract_job_id).
#
#   npm run test:pg:estimates-contract-job
#
# The Supabase Postgres image with every file in supabase/migrations applied in order, then this migration a second
# time, which must change nothing. The probe, inside one transaction that rolls back: a change order written on a bid
# with one job is that job's; a bid with two jobs or none leaves the column empty; the field wizard's marker names the
# job and wins over the bid; a marker for a job that is gone falls to the bid; a marker that is not an id raises
# nothing; a value somebody set is kept; another kind of estimate is never filled; put on a job, the job wins over
# everything; a move to another bid and a change of kind fill it; a save that names none of the three leaves it; a
# signed change order can still be put on a job; and the migration's backfill, run again, changes nothing. It raises on
# its first failed assertion and ends with "estimates_contract_job PASSED". PGTEST_KEEP=1 leaves the container up.
# Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55994}"
NAME="pgtest-estimates-contract-job"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_estimates_contract_job_id.sql)"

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
# A second run must change nothing: the column and its index are there, the function is replaced by itself, the
# trigger is dropped and made again, and the backfill finds no empty row it can fill.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/estimates_contract_job/20_scenario.sql 2>&1 || true)"
if ! grep -q "estimates_contract_job PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "estimates-contract-job bed ok"
