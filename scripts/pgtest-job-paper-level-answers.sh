#!/usr/bin/env bash
# Runs supabase/tests/job_paper_level_answers against a throwaway copy of the WHOLE schema (punch list #456, step 4:
# the office answers a GC's first levels for a job).
#
#   npm run test:pg:job-paper-level-answers
#
# The same bed as scripts/pgtest-document-builder-picks.sh: the Supabase Postgres image migrated through
# pgtest_migrate (every file in supabase/migrations in order, or in CI the leg's migrated copy), then the migration a
# second time, which must change nothing. The scenario, inside one transaction that rolls back, with made-up names:
# a GC's picks wait on a job; nobody signed in, an assistant, a Leader, a helper, a dev in training, a dev who left
# and a twin cannot answer them, and only a dev reads the answers; picks that name no job, a send taken off the GC's
# page, picks overtaken by newer ones, a paper not built from settings, levels that are not whole and a paper that is
# off are each refused in words; the controller keeps the levels, cleaned to the paper's own list, and it requires
# nothing of anyone; a second answer is refused; a dev declines with why; a job that already requires the paper takes
# no keep; and an answer that was undone lets the picks be answered again while the first stays on the record. It
# raises on its first failed assertion and ends with "job_paper_level_answers PASSED". PGTEST_KEEP=1 leaves the
# container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a
# migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55968}"
NAME="pgtest-job-paper-level-answers"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# The migration, applied a second time below.
PRESSES=(
  supabase/migrations/*_job_paper_level_answers.sql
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
# A second run must change nothing: the same table, the same indexes, the same policy and the same function.
for press in "${PRESSES[@]}"; do
  psql_as postgres -f - < "$press" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $press"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/job_paper_level_answers/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "job_paper_level_answers PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "job-paper-level-answers bed ok"
