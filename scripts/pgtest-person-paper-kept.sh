#!/usr/bin/env bash
# Runs supabase/tests/person_paper_kept against a throwaway copy of the WHOLE schema (the contract editor's keeping
# design, pieces B and C: a copy names the wording it carries, and a copy that was out and is removed leaves a kept
# record; migration *_person_paper_names_its_wording_and_is_kept).
#
#   npm run test:pg:person-paper-kept
#
# The same bed as scripts/pgtest-storage-training-fence.sh: the Supabase Postgres image migrated through
# pgtest_migrate (every file in supabase/migrations in order, or in CI the leg's migrated copy). The migration is
# then applied a second time, which must change nothing and raise nothing. 20_scenario.sql runs inside one
# transaction that rolls back: a copy made with a library paper's words names that wording; after the paper's words
# change the old copy still names the old wording and a new copy names the new one; a copy whose words are no kept
# wording names none; an unsent copy that is deleted leaves no record, a sent one and a signed one leave theirs with
# their words and who they went to; the kept table has row security, one SELECT policy and no write policy; and the
# mutant, the delete trigger dropped inside a savepoint, where a sent copy's delete keeps nothing. It raises on its
# first failed assertion and ends with "person_paper_kept PASSED". PGTEST_KEEP=1 leaves the container up. Needs
# docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never
# touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55966}"
NAME="pgtest-person-paper-kept"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_person_paper_names_its_wording_and_is_kept.sql)"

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
# Applied again over itself: it must change nothing and raise nothing.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED applying $WRITES a second time"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/person_paper_kept/20_scenario.sql 2>&1 || true)"
if ! grep -q "person_paper_kept PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "person-paper-kept bed ok"
