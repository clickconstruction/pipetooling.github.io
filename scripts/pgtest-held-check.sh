#!/usr/bin/env bash
# Runs supabase/tests/held_check against a throwaway copy of the WHOLE schema (a held check's two tables and its
# three presses, punch list #437, piece 3: held_checks, held_check_lines, hold_check_for_bills, let_held_check_go
# and pair_held_check; and the count, count_held_checks, count_held_check_now and the two triggers).
#
#   npm run test:pg:held-check
#
# The same bed as scripts/pgtest-primary-money-desks.sh: the Supabase Postgres image with every file in
# supabase/migrations applied in order, then the migration a second time, which must change nothing. The scenario,
# inside one transaction that rolls back: who may press and who is refused; every refusal of a deposit or a line, with
# nothing written; what a hold writes and what it leaves alone (no payment, no bill or job marked paid); one live hold
# a deposit; a bill's room shared between holds; who reads a check and its lines (whoever reads the bill, by the bill
# table's real rules, and nobody else); that nobody writes either table by hand; Let it go and the same press twice; a
# check in the drawer and the deposit it takes; and that training mode writes nothing. A second scenario,
# 30_count.sql (migration *_held_check_count, applied a second time too), plays the bank's answer: a posted check
# whose day is ahead counts nothing; the day come, the daily run writes one payment a line dated that day and leaves
# a line whose bill was paid another way; a check that fails after posting ends its hold with no payment; one the
# bank could not read goes back in the drawer; one posted after its day counts the day it posts; one already cleared
# counts as it is held; and Count it now is a leader's, a controller's or a dev's. A third,
# 40_accounts_receivable.sql (migration *_held_check_accounts_receivable, applied a second time too), plays
# Accounts Receivable: a held deposit leaves its list and its count and shows with the hidden ones; its apply and the
# bill's own payment press refuse what a hold keeps, in words that name the check, and take what is open past it; no
# refusal writes a payment; and a hold let go opens everything again. Each raises on its first failed
# assertion and ends with "held_check PASSED". PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds
# workflow runs it from scripts/sql-beds.txt on a ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55997}"
NAME="pgtest-held-check"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_held_check_tables.sql supabase/migrations/*_held_check_count.sql supabase/migrations/*_held_check_accounts_receivable.sql)"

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
# A second run must change nothing: IF NOT EXISTS, CREATE OR REPLACE, DROP POLICY IF EXISTS + CREATE.
for w in $WRITES; do
  psql_as postgres -f - < "$w" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $w"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/held_check/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "held_check PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "held-check bed ok"
