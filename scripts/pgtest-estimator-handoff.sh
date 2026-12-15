#!/usr/bin/env bash
# Run the real policies, Vault and cleanup command in a disposable Supabase Postgres.
# See scripts/sql-beds-run.sh. No connections to a hosted project.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-56092}"
NAME="pgtest-estimator-handoff"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
command -v docker >/dev/null || { echo "docker not on PATH"; exit 2; }
docker info >/dev/null 2>&1 || { echo "docker is not running"; exit 2; }

docker rm -f "$NAME" >/dev/null 2>&1 || true
. scripts/pgtest-pull.sh
pgtest_pull_supabase "$IMAGE"
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=pg -p "127.0.0.1:$PORT:5432" "$IMAGE" >/dev/null
# psql's errors go to this run's own file: a fixed /tmp name may belong to another user on a shared Mac.
ERR="$(mktemp "${TMPDIR:-/tmp}/$NAME.XXXXXX")"
trap '[ -n "${PGTEST_KEEP:-}" ] || docker rm -f "$NAME" >/dev/null 2>&1; rm -f "$ERR"' EXIT
for _ in $(seq 1 90); do docker exec "$NAME" pg_isready -U postgres -h localhost >/dev/null 2>&1 && break; sleep 1; done
sleep 5
psql_as() { local user="$1"; shift; docker exec -i -e PGPASSWORD=pg "$NAME" psql -U "$user" -h localhost -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }

pgtest_migrate
psql_as supabase_admin -c 'CREATE EXTENSION IF NOT EXISTS supabase_vault CASCADE'
psql_as postgres -f - < supabase/migrations/20261215201849_estimator_job_handoff.sql >/dev/null
psql_as postgres -f - < supabase/tests/estimator_handoff/20_scenario.sql
echo "estimator-handoff bed ok"
