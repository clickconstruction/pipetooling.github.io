#!/usr/bin/env bash
# Runs supabase/tests/person_paper_wording_backfill against a throwaway copy of the WHOLE schema (the contract
# editor's keeping design, piece B's backfill: a copy older than the pointer takes the wording it carries; migration
# *_person_paper_wording_backfill).
#
#   npm run test:pg:person-paper-wording-backfill
#
# The same bed as scripts/pgtest-contract-library-wording.sh. A migrated copy has no paper and no copy in it, so the
# migration's one UPDATE wrote nothing there. 10_fixtures.sql therefore leaves a paper whose words came back to an
# earlier wording, and nine copies as prod held them before the pointer existed: written with the wording trigger
# off, so none names a wording but the one that was given a pointer by hand. The migration is then applied again,
# which must fill the pointers, and a third time, which must change nothing. 20_scenario.sql reads that back: a copy
# takes the wording that stood when it went, the oldest when it is older than all, the only one when one reads like
# it; a copy that names no paper, has no words, has words of another format or of no wording, and one that already
# held a pointer are left as they were; and the mutant, a fill that takes the newest wording that reads alike, where
# an old copy names the wrong one. It raises on its first failed assertion and ends with
# "person_paper_wording_backfill PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow
# runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55967}"
NAME="pgtest-person-paper-wording-backfill"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_person_paper_wording_backfill.sql)"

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
psql_as postgres -f - < supabase/tests/person_paper_wording_backfill/10_fixtures.sql >/dev/null 2>"$ERR" || { echo "FAILED writing the fixtures"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
# Applied again over the fixtures, then once more: the second of these must change nothing.
for pass in second third; do
  psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED applying $WRITES a $pass time"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
out="$(psql_as postgres -f - < supabase/tests/person_paper_wording_backfill/20_scenario.sql 2>&1 || true)"
if ! grep -q "person_paper_wording_backfill PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "person-paper-wording-backfill bed ok"
