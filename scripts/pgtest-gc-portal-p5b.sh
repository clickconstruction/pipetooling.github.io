#!/usr/bin/env bash
# Runs supabase/tests/gc_portal_p5b against a throwaway copy of the WHOLE schema (P5b-m, the Portal lane).
#
#   npm run test:pg:gc-portal-p5b
#
# The same bed as scripts/pgtest-gc-portal-p5a.sh: the Supabase Postgres image with every file in
# supabase/migrations applied in order (about a minute). The papers migration is then applied a second time,
# which must change nothing. The scenario reads the three verbs' grants and the files ledger's CHECKs, files a
# certificate from the company's own upload and keeps its insurance promise, writes and replaces a vetting form,
# lets the office mark a received certificate good (P5b-2m), opens a master agreement the office sent and a W-9 copied
# once from the Contract Book's W-9 form, and refuses
# each in its key and words, all inside one transaction that rolls back. It raises on its first failed assertion
# and ends with "gc_portal_p5b PASSED".
# PGTEST_KEEP=1 leaves the container up. Needs docker; .github/workflows/sql-beds.yml runs every bed in
# scripts/sql-beds.txt on any migration change.
# Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55462}"
NAME="pgtest-gc-portal-p5b"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_gc_portal_p5b_papers.sql)"
# P5b-2m redefines gc_trade_coi (received, the owner's "Office looks first"): it is applied again after P5b-m's second
# run, so the bed's schema is main's (HELPERS.md: a bed that re-applies an older migration re-applies the newest after it).
RECEIVED="$(ls supabase/migrations/*_gc_portal_p5b_coi_received.sql)"
# Punch list #499 (PR 2b) redefines gc_trade_vetting_form (a piece at a time, the two references as rows) and drops the
# six-value one P5b-m's second run puts back: it is applied again last, by the same rule.
PIECES="$(ls supabase/migrations/*_gc_trade_application_pieces.sql)"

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
# A second run must change nothing: the CHECKs are swapped as they were, the functions replaced, the grants the same.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
psql_as postgres -f - < "$RECEIVED" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $RECEIVED"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
psql_as postgres -f - < "$PIECES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $PIECES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/gc_portal_p5b/20_scenario.sql 2>&1 || true)"
if ! grep -q "gc_portal_p5b PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "gc-portal-p5b bed ok"
