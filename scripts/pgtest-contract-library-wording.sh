#!/usr/bin/env bash
# Runs supabase/tests/contract_library_wording against a throwaway copy of the WHOLE schema (the contract editor's
# change 4: the Contract library keeps every wording a paper has had; migration *_contract_library_every_wording_kept).
#
#   npm run test:pg:contract-library-wording
#
# The same bed as scripts/pgtest-storage-training-fence.sh: the Supabase Postgres image migrated through
# pgtest_migrate (every file in supabase/migrations in order, or in CI the leg's migrated copy). A migrated copy has
# no paper in it, so the migration's two inserts wrote nothing there. 10_fixtures.sql therefore leaves three papers
# as prod held them before the push: one with no history at all, one whose words moved while no trigger watched, and
# one whose history is whole. The migration is then applied again, which must give the first its first row and the
# second a row of what it says now, and a third time, which must change nothing. 20_scenario.sql reads that back and
# then, inside one transaction that rolls back, saves a staff paper, a sub's paper and a customer's: each add, each
# change of words, format, name or version date writes one row, a change of audience or tags writes none, a delete
# writes its row and leaves the earlier words on record, and the mutant, the old customer-only trigger put back
# inside a savepoint, where a staff paper's save is kept nowhere. It raises on its first failed assertion and ends
# with "contract_library_wording PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow
# runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55965}"
NAME="pgtest-contract-library-wording"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_contract_library_every_wording_kept.sql)"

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
psql_as postgres -f - < supabase/tests/contract_library_wording/10_fixtures.sql >/dev/null 2>"$ERR" || { echo "FAILED writing the fixtures"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
# Applied again over the fixtures, then once more: the second of these must change nothing.
for pass in second third; do
  psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED applying $WRITES a $pass time"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
out="$(psql_as postgres -f - < supabase/tests/contract_library_wording/20_scenario.sql 2>&1 || true)"
if ! grep -q "contract_library_wording PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "contract-library-wording bed ok"
