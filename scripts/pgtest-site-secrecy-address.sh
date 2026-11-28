#!/usr/bin/env bash
# Runs supabase/tests/site_secrecy_address against a throwaway copy of the WHOLE schema (punch list #439, piece 4: a
# development's site also takes the jobs at its address).
#
#   npm run test:pg:site-secrecy-address
#
# The same bed as scripts/pgtest-site-secrecy.sh: the Supabase Postgres image migrated through pgtest_migrate (every
# file in supabase/migrations in order, or in CI the leg's migrated copy), then this migration a second time, which
# must change nothing. The scenario, inside one transaction that rolls back: a development's addresses are the cleaned
# keys of its jobs and bids that open on a street number; what a press would reach counts the jobs at those addresses
# and says how many are outside the development; turning secrecy on puts the site's paper on the development's jobs,
# on a job at the address written another way, on one in another development and on one at the address of a bid, and
# on no neighbour, no unanswered unit and no job written like a member that has no street number; one signature
# opens every job the site reaches; a new job made at the address takes the paper by the trigger; a job readdressed
# away loses its row and gets the same row back; a member readdressed moves what the site reaches; a member that
# leaves takes its address with it; a bid readdressed, taken out, put back or deleted does the same; a Same place
# answer joins a unit and Undo takes it off; turning off takes the paper off every job; an address's own site
# reaches what it reached; and a helper's plain read of jobs asks the fence once, in an InitPlan, and never works out
# an address key. It raises on its first failed assertion and ends with "site_secrecy_address PASSED".
# PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a
# ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55948}"
NAME="pgtest-site-secrecy-address"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_site_secrecy_takes_its_address.sql)"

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
# A second run must change nothing: each function is replaced by itself with the grants it had, and the trigger on
# bids is remade.
for w in $WRITES; do
  psql_as postgres -f - < "$w" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $w"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/site_secrecy_address/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "site_secrecy_address PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "site-secrecy-address bed ok"
