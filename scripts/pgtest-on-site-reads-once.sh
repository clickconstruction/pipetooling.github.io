#!/usr/bin/env bash
# Runs supabase/tests/on_site_reads_once against a throwaway copy of the WHOLE schema (v2.9913: who may touch a job is
# worked out once per read of a box or a material, migration *_on_site_reads_once).
#
#   npm run test:pg:on-site-reads-once
#
# The Supabase Postgres image with every file in supabase/migrations applied in order, then this migration a second
# time, which must change nothing. The scenario, inside one transaction that rolls back: the twelve read policies
# that called on_site_can_touch_job(job) ask the set on_site_jobs() inside a subquery, the write policies still call
# the row function, and the set runs as its caller; the set answers what the row function answers, job by job, for
# every person in the scenario; the office, a master, a dev, two helpers, a subcontractor, an estimator, an archived
# helper and nobody signed in each read the rows of the twelve tables on the jobs they may touch and no others, a
# job shut for a paper included; a helper's write is let through on his job and refused on two others; and a read of
# every row runs the set once and the row function not at all, and the crew's two job sets never ask job by job
# whether a job is shut. It raises on its first failed assertion and ends with "on_site_reads_once PASSED".
# PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt on a
# ready PR that touches a migration. Never touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55872}"
NAME="pgtest-on-site-reads-once"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_on_site_reads_once.sql)"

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
# A second run must change nothing: the three functions, their grants and the twelve policies' wording.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
# The scenario counts how often a function runs. Only a superuser may turn that on, so it is set on the role the
# scenario signs in as, and holds from that role's next session.
psql_as supabase_admin -c "ALTER ROLE postgres SET track_functions = 'all'" >/dev/null 2>"$ERR" || { echo "FAILED turning on track_functions"; cat "$ERR"; exit 1; }
out="$(psql_as postgres -f - < supabase/tests/on_site_reads_once/20_scenario.sql 2>&1 || true)"
if ! grep -q "on_site_reads_once PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "on-site-reads-once bed ok"
