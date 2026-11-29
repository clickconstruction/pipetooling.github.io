#!/usr/bin/env bash
# Runs supabase/tests/document_builder_picks against a throwaway copy of the WHOLE schema (the Document builder,
# punch list #404 step 10: a GC sends their picks).
#
#   npm run test:pg:document-builder-picks
#
# The same bed as scripts/pgtest-coi-checked-against-a-sheet.sh: the Supabase Postgres image migrated through
# pgtest_migrate (every file in supabase/migrations in order, or in CI the leg's migrated copy), then the migration a
# second time, which must change nothing. The scenario, inside one transaction that rolls back, with made-up names:
# a builder starts as look only, a dev alone switches it and the switch changes no draft and no revision; the
# service role writes a GC's picks and the table's own checks refuse a revision of 0, picks that are a list, picks
# too long and a send that is not there; anon reads nothing, a master reads none, a dev reads the row and writes
# none by hand; nobody signed in, a master, a dev in training and a dev who left cannot mark picks read; a dev marks
# them read once, with their name trimmed, and a second press answers the first stamp; and a send that goes takes
# its picks with it. It raises on its first failed assertion and ends with "document_builder_picks PASSED".
# PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a
# ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55951}"
NAME="pgtest-document-builder-picks"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
# The migration, applied a second time below.
PRESSES=(
  supabase/migrations/*_document_builder_picks.sql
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
# A second run must change nothing: the same column, the same table, the same policy and the same function.
for press in "${PRESSES[@]}"; do
  psql_as postgres -f - < "$press" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $press"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
for scenario in supabase/tests/document_builder_picks/*.sql; do
  out="$(psql_as postgres -f - < "$scenario" 2>&1 || true)"
  if ! grep -q "document_builder_picks PASSED" <<<"$out"; then echo "FAILED $scenario"; echo "$out" | tail -40; exit 1; fi
  grep -o "ok: .*" <<<"$out"
done
echo "document-builder-picks bed ok"
