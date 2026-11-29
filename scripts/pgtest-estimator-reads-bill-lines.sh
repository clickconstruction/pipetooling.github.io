#!/usr/bin/env bash
# Runs supabase/tests/estimator_reads_bill_lines against a throwaway copy of the WHOLE schema (v2.8850, punch list
# #298 call 7: an estimator reads What we buy; migration *_estimator_reads_bill_lines).
#
#   npm run test:pg:estimator-reads-bill-lines
#
# The same bed as scripts/pgtest-gc-companies-no-direct-delete.sh: the Supabase Postgres image migrated through
# pgtest_migrate (every file in supabase/migrations in order, or in CI the leg's migrated copy), then the migration a
# second time, which must change nothing. The scenario, inside one transaction that rolls back, with a made-up house
# and five papers (a bill that adds up, an accepted credit, a bill whose sums are off, a ship ticket, a quote): the
# read policies as the file leaves them; an assistant and a controller read every paper and the two purchases; an
# estimator reads the bills, the credit and the quote they already read, no ship ticket, the same two purchases as
# the office, no bill's own row and no hold, and writes nothing; a digital twin, an estimator who left, a primary and
# a helper read no bill; and the mutant, the two policies dropped inside a savepoint, where the estimator is back to
# the quote alone. It raises on its first failed assertion and ends with "estimator_reads_bill_lines PASSED".
# PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a
# ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55960}"
NAME="pgtest-estimator-reads-bill-lines"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# The migration, applied a second time below.
PRESSES=(
  supabase/migrations/*_estimator_reads_bill_lines.sql
)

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
# A second run must change nothing: the same two policies.
for press in "${PRESSES[@]}"; do
  psql_as postgres -f - < "$press" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $press"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/estimator_reads_bill_lines/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "estimator_reads_bill_lines PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "estimator-reads-bill-lines bed ok"
