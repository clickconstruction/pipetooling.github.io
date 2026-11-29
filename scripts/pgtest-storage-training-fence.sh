#!/usr/bin/env bash
# Runs supabase/tests/storage_training_fence against a throwaway copy of the WHOLE schema (finding 536: training mode
# reaches file storage; migration *_storage_training_fence).
#
#   npm run test:pg:storage-training-fence
#
# The same bed as scripts/pgtest-archived-seal.sh: the Supabase Postgres image migrated through pgtest_migrate (every
# file in supabase/migrations in order, or in CI the leg's migrated copy), then this migration a second time, which
# must change nothing. The scenario, inside one transaction that rolls back, in a bucket of its own whose policies let
# every signed-in account read and write: storage.objects carries the three restrictive fences for the signed-in role
# and none for a read; an estimator adds, replaces and removes a file; an estimator in training reads the file and is
# refused all three; the service role writes while that account is signed in; and the mutant, the insert fence
# dropped inside a savepoint, where the training account's file lands. It raises on its first failed assertion and
# ends with "storage_training_fence PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds
# workflow runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55964}"
NAME="pgtest-storage-training-fence"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_storage_training_fence.sql)"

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
# A second run must change nothing: each fence is dropped and made again with the same words.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/storage_training_fence/20_scenario.sql 2>&1 || true)"
if ! grep -q "storage_training_fence PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "storage-training-fence bed ok"
