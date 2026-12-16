#!/usr/bin/env bash
# Runs supabase/tests/fixture_prices against a throwaway copy of the WHOLE schema (the Takeoffs pilot's price choice,
# migration *_fixture_price_comparison).
#
#   bash scripts/pgtest-fixture-prices.sh
#
# The same bed as scripts/pgtest-price-sheets.sh: every file in supabase/migrations applied in order, then this one a
# second time, which must change nothing. The scenario rolls back: only the assigned estimator, who did not create the
# bid, reads the offers and chooses one; a price is dated the Central day it was checked; a wrong count, version or
# fixture and a stale, sold out or unchecked offer are refused; a price goes to Parts alone or to Parts and the bid in
# one step, and a retry adds nothing; a changed model, and a locked, alternate or reassigned version, are refused. It
# stops on its first failed assertion and ends with "fixture_prices PASSED".
# PGTEST_KEEP=1 leaves the container up. Needs docker. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-56169}"
NAME="pgtest-fixture-prices"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
MIGRATION="$(ls supabase/migrations/*_fixture_price_comparison.sql)"

command -v docker >/dev/null || { echo "docker not on PATH"; exit 2; }
docker info >/dev/null 2>&1 || { echo "docker is not running"; exit 2; }

docker rm -f "$NAME" >/dev/null 2>&1 || true
. scripts/pgtest-pull.sh
pgtest_pull_supabase "$IMAGE"
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=pg -p "$PORT:5432" "$IMAGE" >/dev/null
ERR="$(mktemp "${TMPDIR:-/tmp}/$NAME.XXXXXX")"
trap '[ -n "${PGTEST_KEEP:-}" ] || docker rm -f "$NAME" >/dev/null 2>&1; rm -f "$ERR"' EXIT
for _ in $(seq 1 90); do docker exec "$NAME" pg_isready -U postgres -h localhost >/dev/null 2>&1 && break; sleep 1; done
sleep 5
psql_as() { local user="$1"; shift; docker exec -i -e PGPASSWORD=pg "$NAME" psql -U "$user" -h localhost -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }

pgtest_migrate
psql_as postgres -f - < "$MIGRATION" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $MIGRATION"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/fixture_prices/20_scenario.sql 2>&1 || true)"
if ! grep -q "^fixture_prices PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "PASS application.*" <<<"$out"
echo "fixture-prices bed ok"
