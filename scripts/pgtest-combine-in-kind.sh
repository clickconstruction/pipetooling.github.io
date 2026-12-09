#!/usr/bin/env bash
# Runs supabase/tests/combine_in_kind against a throwaway copy of the WHOLE schema (v2.8869, punch list #301: a
# combine of two jobs carries what was paid in kind; migration *_combine_carries_in_kind).
#
#   npm run test:pg:combine-in-kind
#
# The same bed as scripts/pgtest-primary-money-desks.sh: the Supabase Postgres image migrated through pgtest_migrate
# (every file in supabase/migrations in order, or in CI the leg's migrated copy), then the newest file that
# restates the combine a second time, which must change nothing and must pass its own guard. The scenario, inside one
# transaction that rolls back, with a made-up landlord who pays in kind: five combines as the dev, one for each thing
# that can become of the source job's deal (carried to a kept job of the same customer on no deal; left when the kept
# job has a deal of its own or is another customer's; the same deal; none), the lines that count on the source as
# material moving with it, a line taken back among them, while a line on overhead and a line on another job stay; and
# what the block stands in for, a job deleted by hand whose line drops to overhead. It raises on its first failed
# assertion and ends with "combine_in_kind PASSED". scripts/pgtest-combine-rows.sh plays the rest of the combine on
# this same body, since it re-applies the newest file that defines it. PGTEST_KEEP=1 leaves the container up. Needs
# docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never
# touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55962}"
NAME="pgtest-combine-in-kind"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# The newest file that restates the combine, applied a second time below. This bed's own migration is no longer it
# (20261208214500 restated the combine with the in-kind block whole), and its guard refuses a newer body, so it is
# not applied twice here: the scenario plays the in-kind block on the body prod has.
PRESSES=(
  "$(grep -l 'CREATE OR REPLACE FUNCTION public.migrate_job_ledger_costs_and_delete' supabase/migrations/*.sql | sort | tail -1)"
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
# A second run must change nothing, and its guard must know the body the first run wrote.
for press in "${PRESSES[@]}"; do
  psql_as postgres -f - < "$press" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $press"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/combine_in_kind/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "combine_in_kind PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "combine-in-kind bed ok"
