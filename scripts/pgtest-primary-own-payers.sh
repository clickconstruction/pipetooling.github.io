#!/usr/bin/env bash
# Runs supabase/tests/primary_own_payers against a throwaway copy of the WHOLE schema (v2.8859, punch list #400, the
# rule over payers: a primary reads who pays when for the payers of their own jobs alone; migration
# *_primary_own_payers).
#
#   npm run test:pg:primary-own-payers
#
# The same bed as scripts/pgtest-primary-money-desks.sh: the Supabase Postgres image migrated through pgtest_migrate
# (every file in supabase/migrations in order, or in CI the leg's migrated copy), then the migration a second time,
# which must change nothing and must pass its own guard on the bodies it has already written. The scenario, inside one
# transaction that rolls back, with three made-up payers and four jobs: the six bodies and the three policies as the
# file leaves them; a primary with one job reads the pay speeds, the promised dates, the promises, their records, the
# returned-check payers, the pay calendar, the accepted day and the due day of that job's two payers, on their other
# jobs too, and nothing of a third payer; a primary on nothing reads the company's median and no payer; an assistant,
# a controller and a master read everything as before and a helper nothing; the rule follows a job that changes
# hands; and the mutant, the role put back in the whole-company gate inside a savepoint, where the primary on nothing
# reads every job. It raises on its first failed assertion and ends with "primary_own_payers PASSED". PGTEST_KEEP=1
# leaves the container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that
# touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55961}"
NAME="pgtest-primary-own-payers"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# The migration, applied a second time below.
PRESSES=(
  supabase/migrations/*_primary_own_payers.sql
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
# A second run must change nothing, and its guard must know the bodies the first run wrote.
for press in "${PRESSES[@]}"; do
  psql_as postgres -f - < "$press" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $press"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/primary_own_payers/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "primary_own_payers PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "primary-own-payers bed ok"
