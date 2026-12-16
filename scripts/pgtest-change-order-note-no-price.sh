#!/usr/bin/env bash
# Runs supabase/tests/change_order_note_no_price against a throwaway copy of the WHOLE schema (finding 1081, punch
# list #494: the note a change order leaves on its job carries no amount; migration *_change_order_note_no_price).
#
#   npm run test:pg:change-order-note-no-price
#
# The Supabase Postgres image with every file in supabase/migrations applied in order. Then one transaction that
# rolls back, read from three files in a row: 10_before.sql opens it and stores notes in the old words, with an
# amount; the migration itself runs a second time over them, which is its idempotent run and its UPDATE's proof;
# 20_scenario.sql holds what is left. The stored notes lost their amounts and a note a person typed kept its own;
# the press (apply_estimate_to_job, as an assistant) leaves a note with no amount and still moves the job's total;
# a helper on the job's crew reads the notes and no amount among them. It raises on its first failed assertion and
# ends with "change_order_note_no_price PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds
# workflow runs it from scripts/sql-beds.txt. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-56038}"
NAME="pgtest-change-order-note-no-price"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_change_order_note_no_price.sql)"
BED=supabase/tests/change_order_note_no_price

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
# One transaction: the notes in the old words, the migration over them, then the assertions. It rolls back.
out="$(cat "$BED/10_before.sql" "$WRITES" "$BED/20_scenario.sql" | psql_as postgres -f - 2>&1 || true)"
if ! grep -q "change_order_note_no_price PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "change-order-note-no-price bed ok"
