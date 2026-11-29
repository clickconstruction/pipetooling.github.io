#!/usr/bin/env bash
# Runs supabase/tests/primary_scope_stage_checklist against a throwaway copy of the WHOLE schema (v2.8881, punch list
# #400, the stage checklist fence; migration *_primary_scope_stage_checklist).
#
#   npm run test:pg:primary-scope-stage-checklist
#
# The same bed as scripts/pgtest-primary-scope-job-photos.sh: the Supabase Postgres image migrated through
# pgtest_migrate (every file in supabase/migrations in order, or in CI the leg's migrated copy), then the migration a
# second time, which must change nothing. The scenario, inside one transaction that rolls back: the three fences and
# the two functions as the file leaves them; a primary on nothing reads none of a helper's answers, skips or files and
# still answers a question with a report photo on a job that is not theirs, on the helper's row and on a row of their
# own, through the report's own function, which refuses a photo or a stage of another job; a primary who manages one
# job and a primary on another's crew read those jobs alone; the office and the helper read as before; a helper on no
# job and a training account answer nothing; and the mutant, the fences dropped inside a savepoint. It raises on its
# first failed assertion and ends with "primary_scope_stage_checklist PASSED". PGTEST_KEEP=1 leaves the container up.
# Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never
# touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55963}"
NAME="pgtest-primary-scope-stage-checklist"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# The migration, applied a second time below.
PRESSES=(
  supabase/migrations/*_primary_scope_stage_checklist.sql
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
# A second run must change nothing: the same two functions and the same four policies.
for press in "${PRESSES[@]}"; do
  psql_as postgres -f - < "$press" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $press"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/primary_scope_stage_checklist/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "primary_scope_stage_checklist PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "primary-scope-stage-checklist bed ok"
