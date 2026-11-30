#!/usr/bin/env bash
# Runs supabase/tests/job_paper_levels_on_their_word against a throwaway copy of the WHOLE schema (punch list #456,
# step 5: a GC's levels by role, and Approve on their word).
#
#   npm run test:pg:job-paper-levels-on-their-word
#
# The same bed as scripts/pgtest-job-paper-level-answers.sh: the Supabase Postgres image migrated through
# pgtest_migrate (every file in supabase/migrations in order, or in CI the leg's migrated copy), then the migration a
# second time, which must change nothing. The scenario, inside one transaction that rolls back, with made-up names:
# a dev and the controller approve and an assistant and a Leader review, each through the one read; a helper, an
# estimator, a dev who left, nobody signed in and anon read nothing; an assistant and a Leader still cannot keep or
# decline on their own; a keep on a word is refused from a helper, an estimator, a dev, the controller and a training
# account, and for a name that is the caller's own, a Leader's, a helper's, nobody's, a training account's, a twin's
# or a departed person's; an assistant's keep on the controller's word takes effect at once, says whose word and who
# entered it, and writes the job's Activity; only the named person answers, once; I did not say that puts the levels
# back to waiting, keeps the row and tells the one who entered it; that's right stays beside the row; I did not say
# that is refused once the paper is required; and the table's own checks hold a word to a keep with a name. It
# raises on its first failed assertion and ends with "job_paper_levels_on_their_word PASSED". PGTEST_KEEP=1 leaves
# the container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches
# a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55969}"
NAME="pgtest-job-paper-levels-on-their-word"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# The migration, applied a second time below.
PRESSES=(
  supabase/migrations/*_job_paper_levels_on_their_word.sql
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
# A second run must change nothing: the same columns, the same checks and the same functions.
for press in "${PRESSES[@]}"; do
  psql_as postgres -f - < "$press" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $press"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/job_paper_levels_on_their_word/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "job_paper_levels_on_their_word PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "job-paper-levels-on-their-word bed ok"
