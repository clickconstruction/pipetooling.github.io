#!/usr/bin/env bash
# Runs supabase/tests/change_order_lines against a throwaway copy of the WHOLE schema (punch list #491 PR 8: a
# Specific Work line remembers the change order it came from).
#
#   npm run test:pg:change-order-lines
#
# The same bed as scripts/pgtest-primary-money-verbs.sh: the Supabase Postgres image with every file in
# supabase/migrations applied in order, then the column's migration a second time, which must change nothing. The
# scenario, inside one transaction that rolls back: the assistant puts a signed change order of two lines on a job
# that already holds a line, and each new line carries the change order while the old one carries none; the job's
# price moves by the net; a second press adds nothing; a change order with no lines, on a second job, moves that job's price by
# its total and makes no line; and a deleted change order leaves its line on the job with nothing remembered. It raises on its
# first failed assertion and ends with "change_order_lines PASSED". PGTEST_KEEP=1 leaves the container up. Needs
# docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never
# touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55741}"
NAME="pgtest-change-order-lines"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_change_order_lines.sql)"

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
# A second run must change nothing: CREATE OR REPLACE.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/change_order_lines/20_scenario.sql 2>&1 || true)"
if ! grep -q "change_order_lines PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "change-order-lines bed ok"
