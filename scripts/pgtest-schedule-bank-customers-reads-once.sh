#!/usr/bin/env bash
# Runs supabase/tests/schedule_bank_customers_reads_once against a throwaway copy of the WHOLE schema (v2.9915: who
# is reading is worked out once per read of the schedule, the bank lines and customers, migration
# *_schedule_bank_customers_reads_once).
#
#   npm run test:pg:schedule-bank-customers-reads-once
#
# The Supabase Postgres image with every file in supabase/migrations applied in order, then this migration a second
# time, which must change nothing. The scenario, inside one transaction that rolls back: seven read policies on
# job_schedule_blocks, mercury_transactions and customers call their role helpers inside a subquery and none is
# left bare, and the crew's policy on customers asks the set customers_on_my_schedule(); the set answers what the
# row function answers, customer by customer, for every person in the scenario; the office, a master, a dev, a
# controller, a primary, two helpers, a subcontractor, an estimator, an archived helper and nobody signed in each
# read the customers, schedule blocks and bank lines they read before and no others; and a read of every row runs a
# helper as often as a read of one row does, and the row function not at all. It raises on its first failed
# assertion and ends with "schedule_bank_customers_reads_once PASSED". PGTEST_KEEP=1 leaves the container up. Needs
# docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never
# touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55873}"
NAME="pgtest-schedule-bank-customers-reads-once"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_schedule_bank_customers_reads_once.sql)"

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
# A second run must change nothing: the function, its grants and the seven policies' wording.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
# The scenario counts how often a function runs. Only a superuser may turn that on, so it is set on the role the
# scenario signs in as, and holds from that role's next session.
psql_as supabase_admin -c "ALTER ROLE postgres SET track_functions = 'all'" >/dev/null 2>"$ERR" || { echo "FAILED turning on track_functions"; cat "$ERR"; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/schedule_bank_customers_reads_once/20_scenario.sql 2>&1 || true)"
if ! grep -q "schedule_bank_customers_reads_once PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "schedule-bank-customers-reads-once bed ok"
