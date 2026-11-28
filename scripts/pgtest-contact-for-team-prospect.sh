#!/usr/bin/env bash
# Runs supabase/tests/contact_for_team_prospect against a throwaway copy of the WHOLE schema (punch list #450, PR 9:
# the door a candidate's card on the Hiring board opens their Messages thread through).
#
#   npm run test:pg:contact-for-team-prospect
#
# The same bed as scripts/pgtest-contact-for-customer.sh: the Supabase Postgres image with every file in
# supabase/migrations applied in order, then the door's migration a second time, which must change nothing. The
# scenario, inside one transaction that rolls back: only the office opens the door, and only someone who may work the
# card, each in words; a training account and a twin find a contact and never make one; the office makes the
# candidate's own contact once, with the number and the address on their card, however often it is pressed; a column
# share opens its own column's cards and no other; a contact a stranger's text made gains the card's number; a card
# deleted leaves the thread as a number that keeps the name. It raises on its first failed assertion and ends with
# "contact_for_team_prospect PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs
# it from scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55521}"
NAME="pgtest-contact-for-team-prospect"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_contact_for_team_prospect.sql)"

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
# A second run must change nothing: the function with the same grants.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/contact_for_team_prospect/20_scenario.sql 2>&1 || true)"
if ! grep -q "contact_for_team_prospect PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "contact-for-team-prospect bed ok"
