#!/usr/bin/env bash
# Runs supabase/tests/builder_name_answers against a throwaway copy of the WHOLE schema (v2.9498, punch list #465,
# step 6: a person's word that two names on permits are one company; migration *_builder_name_answers).
#
#   npm run test:pg:builder-name-answers
#
# The Supabase Postgres image with every file in supabase/migrations applied in order, then this migration a second
# time, which must change nothing. The probe, inside one transaction that rolls back: both policies name
# user_can_research_permits() inside a scalar subquery and the insert holds the writer to their own name; a signed-in
# person may read and insert and nothing more; an estimator says two names are one, takes it back and says two are
# not one; no answer is written in another's name, changed or deleted; a name is never folded into itself, a blank
# name is refused and an answer is one of three; a helper reads and writes nothing; a person in training reads and
# writes nothing; anon is refused; the fences reached the table. It raises on its first failed assertion and ends with
# "builder_name_answers PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from
# scripts/sql-beds.txt. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55998}"
NAME="pgtest-builder-name-answers"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_builder_name_answers.sql)"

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
# A second run must change nothing: the table and its indexes are there, and each policy is dropped and made the same.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/builder_name_answers/20_scenario.sql 2>&1 || true)"
if ! grep -q "builder_name_answers PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "builder-name-answers bed ok"
