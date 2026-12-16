#!/usr/bin/env bash
# Runs supabase/tests/site_vendor against a throwaway copy of the WHOLE schema (punch list #499, PR 2: the site's second
# public door, a vendor applies).
#
#   npm run test:pg:site-vendor
#
# The same bed as scripts/pgtest-site-asks.sh: the Supabase Postgres image with every file in supabase/migrations
# applied in order, then the door's migration a second time, which must change nothing. The scenario, inside one
# transaction that rolls back: only the server's own key lands an application; a kept one is a company on Trade
# partners, not vetted, with one trade, its contact and the moment it applied, its portal link, and one counted row; a
# company already on record by the same email or phone gets no second company, and its link goes to an address on
# record and never to one a stranger typed; a link the office turned off stays off; a company is mailed three times a
# day at most; past the limit an hour, a day or through the whole door nothing is written; the two doors count apart;
# a developer reads each door's count. It raises on its first failed assertion and ends with "site_vendor PASSED".
# PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a
# ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-56041}"
NAME="pgtest-site-vendor"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_site_vendor_door.sql)"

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
# A second run must change nothing: the columns, the constraint, the three functions and their grants.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/site_vendor/20_scenario.sql 2>&1 || true)"
if ! grep -q "site_vendor PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "site-vendor bed ok"
