#!/usr/bin/env bash
# Real role policies, triggers and defaults, in an isolated throwaway database.
set -euo pipefail
cd "$(dirname "$0")/../.."
. scripts/pgtest-pull.sh
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
NAME="astra-pickup-$$"
ERR="$(mktemp)"
docker run --network none -d --rm --name "$NAME" -e POSTGRES_PASSWORD=pg "$IMAGE" >/dev/null
trap 'docker stop "$NAME" >/dev/null; rm -f "$ERR"' EXIT
psql_as() { local user="$1"; shift; docker exec -i -e PGPASSWORD=pg "$NAME" psql -U "$user" -h localhost -d postgres -X -q -v ON_ERROR_STOP=1 "$@"; }
for _ in $(seq 1 90); do docker exec "$NAME" pg_isready -U postgres -h localhost >/dev/null 2>&1 && break; sleep 1; done
sleep 5
pgtest_migrate
psql_as postgres -f - < supabase/migrations/20261214174501_astra_auto_pickup.sql
psql_as postgres -f - < supabase/migrations/20261214194404_astra_plan_recovery.sql
psql_as postgres -f - < supabase/migrations/20261214194404_astra_plan_recovery.sql
psql_as postgres -f - < supabase/migrations/20261214204145_astra_full_bid.sql
psql_as postgres -f - < supabase/migrations/20261214204145_astra_full_bid.sql
for pass in 1 2; do psql_as postgres -f - < supabase/migrations/20261231073233_independent_takeoff_marks.sql; done
for pass in 1 2; do psql_as postgres -f - < supabase/migrations/20261231083735_sealed_estimator_inputs.sql; done
psql_as postgres -f - < supabase/tests/astra/20_scenario.sql
