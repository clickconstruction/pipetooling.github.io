#!/usr/bin/env bash
# Runs supabase/tests/bid_board_job_doors against a throwaway copy of the WHOLE schema (v2.8863, punch list #306,
# PR 6: the job a bid became, for the Bid Board's J camera and J folder).
#
#   npm run test:pg:bid-board-job-doors
#
# The same bed as scripts/pgtest-gc-companies-no-direct-delete.sh: the Supabase Postgres image migrated through
# pgtest_migrate (every file in supabase/migrations in order, or in CI the leg's migrated copy), then the migration a
# second time, which must change nothing. The scenario, inside one transaction that rolls back, with made-up bids and
# jobs: an estimator and the office read each bid's newest job with its number, folder link and photo count, the
# HCP number and the Click number each as the job has it (20261129155812); a
# primary reads the job of the bid they manage and no other; a primary on no bid, a subcontractor, a superintendent, a
# helper and nobody signed in read none; a twin reads its own bid's job; for each of them the doors are exactly the
# bids they read that have a job; an estimator still reads no jobs_ledger row; the view read straight answers the
# same; a condition a caller adds is never tried on a row past the gate; the signed-out role is refused the view and
# the function; and the mutant, the gate opened inside a savepoint, where a subcontractor reads every job. It raises
# on its first failed assertion and ends with "bid_board_job_doors PASSED". PGTEST_KEEP=1 leaves the container up.
# Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a migration.
# Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55952}"
NAME="pgtest-bid-board-job-doors"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# The migration, applied a second time below: the newest file that states the view and the function. The first
# (20261129052954) cannot run again once this one has: a view gives up no column and a function keeps its answer's shape.
PRESSES=(
  supabase/migrations/*_bid_board_job_doors_click_number.sql
)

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
# A second run must change nothing: the same view, the same function and the same grants.
for press in "${PRESSES[@]}"; do
  psql_as postgres -f - < "$press" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $press"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/bid_board_job_doors/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "bid_board_job_doors PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "bid-board-job-doors bed ok"
