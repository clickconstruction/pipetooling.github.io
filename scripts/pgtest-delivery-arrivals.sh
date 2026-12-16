#!/usr/bin/env bash
# Runs supabase/tests/delivery_arrivals against a throwaway copy of the WHOLE schema (punch list #502, PR 3a: what an
# arrival keeps, and the three functions the phone's press calls; migration *_delivery_arrivals).
#
#   npm run test:pg:delivery-arrivals
#
# The Supabase Postgres image with every file in supabase/migrations applied in order, then this migration a second
# time, which must change nothing. The scenario, inside one transaction that rolls back: the grants, the policies and
# the four fences on the table; who may take a delivery on a job, held to the site ledger's own rule person by person;
# the loads a job's people read, named and grouped as the office's list names them, with no other job's rows and no
# money; every refusal of the press, in its words; Some is missing keeps the words and leaves the source alone, and All
# of it is here marks the wait or the lines in on the company's day; the same press sent twice keeps one row; the
# ticket's photo, by the person who pressed, the day they pressed; who reads the table, and that nobody but a dev
# writes it directly; the table's own checks; a closed project, a deleted wait and an archived person. It raises on
# its first failed assertion and ends with "delivery_arrivals PASSED". PGTEST_KEEP=1 leaves the container up. Needs
# docker; the SQL beds workflow runs it from scripts/sql-beds.txt. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55502}"
NAME="pgtest-delivery-arrivals"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
PRIVACY=$(ls supabase/migrations/*_delivery_inventory_privacy.sql)
RECOVERY=$(ls supabase/migrations/*_delivery_inventory_recovery.sql)
WRITES="$(ls supabase/migrations/*_delivery_arrivals.sql supabase/migrations/*_delivery_land_order.sql supabase/migrations/*_delivery_order_pick.sql "$RECOVERY" "$PRIVACY")"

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
# A second run must change nothing: the table and its indexes are there, each policy is made again, and the fences
# find nothing missing.
cat $WRITES | psql_as postgres -f - >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
# Recreate real legacy rows and replay cleanup in the scenario's rollback-only transaction.
out="$(psql_as postgres -v recovery_sql="$(cat "$RECOVERY")" -v privacy_sql="$(cat "$PRIVACY")" -f - < supabase/tests/delivery_arrivals/20_scenario.sql 2>&1 || true)"
if ! grep -q "delivery_arrivals PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "delivery-arrivals bed ok"
