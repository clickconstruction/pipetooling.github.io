#!/usr/bin/env bash
# Runs supabase/tests/job_photo_notes_filed_by_server against a throwaway copy of the WHOLE schema (a job photo's
# filing is the server's to write; migration *_job_photo_notes_filed_by_server).
#
#   npm run test:pg:job-photo-notes-filed-by-server
#
# The Supabase Postgres image with every file in supabase/migrations applied in order, then this migration a second
# time, which must change nothing. The scenario, inside one transaction that rolls back: a signed-in person's new shot
# starts with no Drive file and no filed time and waits at its own place in the bucket or nowhere; the words and the
# Add press land as before; a signed-in person's change keeps the Drive file, the filed time and the place; the sweep,
# with the service role, files the shot and files it again; the app's resend of a filed shot keeps the filing; a row
# moved to another job keeps its file and its place; the public key with no person is not the server; a call with no
# key writes freely. It raises on its first failed assertion and ends with "job_photo_notes_filed_by_server PASSED".
# PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt. Never
# touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-56000}"
NAME="pgtest-job-photo-notes-filed-by-server"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
GUARD="$(ls supabase/migrations/*_job_photo_notes_filed_by_server.sql)"
# The table's later column, the tie from a marked copy to its photo (punch list #497): held in the scenario's section 8.
TIE="$(ls supabase/migrations/*_job_photo_notes_marked_of.sql)"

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
# A second run must change nothing: CREATE OR REPLACE, and the trigger is dropped and made again.
psql_as postgres -f - < "$GUARD" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $GUARD"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
psql_as postgres -f - < "$TIE" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $TIE"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/job_photo_notes_filed_by_server/20_scenario.sql 2>&1 || true)"
if ! grep -q "job_photo_notes_filed_by_server PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "job-photo-notes-filed-by-server bed ok"
