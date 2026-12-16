#!/usr/bin/env bash
# Runs supabase/tests/site_asks against a throwaway copy of the WHOLE schema (punch list #499, PR 1: the site's public
# door, a visitor's ask).
#
#   npm run test:pg:site-asks
#
# The same bed as scripts/pgtest-contact-for-team-prospect.sh: the Supabase Postgres image with every file in
# supabase/migrations applied in order, then the door's migration a second time, which must change nothing. The
# scenario, inside one transaction that rolls back: only the server's own key lands an ask, and nobody signed in or
# signed out reads or writes the table; a kept ask is a Prospects row owned by the oldest active owner's account that
# is not in training, its contact with the phone and the email, and one inbound portal line that leaves the thread
# waiting with nobody on it; past the limit an hour, a day or through the whole door nothing is written;
# contact_for_prospect answers the server's key and still refuses everyone it refused before, in the same words; a
# developer reads the count and nobody else does. It raises on its first failed assertion and ends with
# "site_asks PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from
# scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-56037}"
NAME="pgtest-site-asks"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_site_asks.sql)"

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
# A second run must change nothing: the table, the three functions and their grants.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/site_asks/20_scenario.sql 2>&1 || true)"
if ! grep -q "site_asks PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "site-asks bed ok"
