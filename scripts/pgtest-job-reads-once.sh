#!/usr/bin/env bash
# Runs supabase/tests/job_reads_once against a throwaway copy of the WHOLE schema (v2.9912: who may read a job is
# worked out once per read, migration *_job_reads_once).
#
#   npm run test:pg:job-reads-once
#
# The Supabase Postgres image with every file in supabase/migrations applied in order, then this migration a second
# time, which must change nothing. The scenario, inside one transaction that rolls back: the eight read policies on
# jobs_ledger and its five child tables call their role helpers inside a subquery and none is left bare; the two set
# functions answer what the two row functions answer, job by job, for every person in the scenario; the office, a
# master, a dev, a controller, a primary, a helper, a subcontractor, an estimator, an archived helper and nobody
# signed in each read the rows they read before and no others, a job shut for a paper included; and a read of every
# job runs the office's test as often as a read of one job does, and the crew's row tests not at all. It raises on
# its first failed assertion and ends with "job_reads_once PASSED". PGTEST_KEEP=1 leaves the container up. Needs
# docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never
# touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55871}"
NAME="pgtest-job-reads-once"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_job_reads_once.sql)"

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
# A second run must change nothing: the two functions, their grants and the eight policies' wording.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
# The scenario counts how often a function runs. Only a superuser may turn that on, so it is set on the role the
# scenario signs in as, and holds from that role's next session.
psql_as supabase_admin -c "ALTER ROLE postgres SET track_functions = 'all'" >/dev/null 2>"$ERR" || { echo "FAILED turning on track_functions"; cat "$ERR"; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/job_reads_once/20_scenario.sql 2>&1 || true)"
if ! grep -q "job_reads_once PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "job-reads-once bed ok"
