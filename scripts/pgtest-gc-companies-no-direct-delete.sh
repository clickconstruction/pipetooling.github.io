#!/usr/bin/env bash
# Runs supabase/tests/gc_companies_no_direct_delete against a throwaway copy of the WHOLE schema (v2.8792, punch list
# #449: Trade partners' table takes no direct delete).
#
#   npm run test:pg:gc-companies-no-direct-delete
#
# The same bed as scripts/pgtest-gc-take-ask-back.sh: the Supabase Postgres image migrated through pgtest_migrate
# (every file in supabase/migrations in order, or in CI the leg's migrated copy), then the migration a second time,
# which must change nothing. The scenario, inside one transaction that rolls back, with made-up companies: the
# privilege list and the policies as the file leaves them; an office teammate's delete written by hand is refused in
# the same words for a company with no history, one with an ask alone and one with a work order, and so is a
# truncate; the same teammate still reads the bench, adds a company and changes its address; a field role still
# reads and writes nothing; the Remove press's function still takes off a company with no history and still refuses
# one with an ask, in its own words; a privilege given back by mistake deletes no row, since no policy names DELETE;
# and the mutant, the old policy and privilege put back inside a savepoint, where the same hand-written delete takes
# the company and its ask with it. It raises on its first failed assertion and ends with
# "gc_companies_no_direct_delete PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow
# runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55950}"
NAME="pgtest-gc-companies-no-direct-delete"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# The migration, applied a second time below.
PRESSES=(
  supabase/migrations/*_gc_companies_no_direct_delete.sql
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
# A second run must change nothing: the same privileges gone and the same three policies.
for press in "${PRESSES[@]}"; do
  psql_as postgres -f - < "$press" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $press"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/gc_companies_no_direct_delete/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "gc_companies_no_direct_delete PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "gc-companies-no-direct-delete bed ok"
