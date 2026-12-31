#!/bin/bash
# No connection string is accepted. Create a disposable cluster on a private socket.
set -euo pipefail
cd "$(dirname "$0")/../.."
d=$(mktemp -d /tmp/astra-pg.XXXXXX)
initdb -D "$d/db" -U postgres --no-locale -E UTF8 -A trust >/dev/null
trap 'pg_ctl -D "$d/db" -w -m fast stop >/dev/null && rm -rf -- "$d"' EXIT
pg_ctl -D "$d/db" -l "$d/log" -o "-h '' -k $d" -w start >/dev/null || { cat "$d/log"; exit 1; }
sql() { psql -X -U postgres -h "$d" -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
sql -f scripts/astra/fixture.sql
# pg_input_is_valid was introduced in PG16. The training gate uses only jsonb.
if [[ $(sql -Atc 'show server_version_num') -lt 160000 ]]; then
  sql <<'SQL'
CREATE FUNCTION pg_catalog.pg_input_is_valid(text,text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  ASSERT $2='jsonb';
  PERFORM $1::jsonb;
  RETURN true;
EXCEPTION WHEN invalid_text_representation THEN RETURN false;
END $$;
SQL
fi
migration=supabase/migrations/20261214040835_astra_request_rounds.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214051910_astra_fleet.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214082835_bid_robot_pipeline.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214174501_astra_auto_pickup.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214194404_astra_plan_recovery.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
migration=supabase/migrations/20261214204502_astra_review_sources.sql
sql -f "$migration" >/dev/null
sql -f "$migration" >/dev/null
sql -f scripts/astra/automatic.sql
sql -c 'ALTER TABLE twin_shadow_runs ADD COLUMN locked_total numeric, ADD COLUMN locked_at timestamptz'
sql -f supabase/migrations/20261214204145_astra_full_bid.sql >/dev/null
sql -f supabase/migrations/20261214204502_astra_review_sources.sql >/dev/null
sql -c "UPDATE bids SET robot_way='blind' WHERE id=key(9)"
for pass in 1 2; do sql -f supabase/migrations/20261230170628_assisted_plumbing_review.sql >/dev/null; done
for pass in 1 2; do sql -f supabase/migrations/20261230183150_robot_review_return.sql >/dev/null; done
for pass in 1 2; do sql -f supabase/migrations/20261230184402_astra_hold_detail.sql >/dev/null; done
for pass in 1 2; do sql -f supabase/migrations/20261230212203_astra_count_sources.sql >/dev/null; done
for pass in 1 2; do sql -f supabase/migrations/20261230223944_astra_plan_checks.sql >/dev/null; done
for pass in 1 2; do sql -f supabase/migrations/20261230224855_robot_review_recap.sql >/dev/null; done
for pass in 1 2; do sql -f supabase/migrations/20261231012535_astra_finding_priorities.sql >/dev/null; done
sql -f scripts/astra/assisted.sql
echo "Assisted review SQL scenarios passed"
for pass in 1 2; do sql -f supabase/migrations/20261230185003_astra_shared_questions.sql >/dev/null; done
for pass in 1 2; do sql -f supabase/migrations/20261231000946_robot_question_plan.sql >/dev/null; done
for pass in 1 2; do sql -f supabase/migrations/20261231032832_robot_question_focus.sql >/dev/null; done
for pass in 1 2; do sql -f supabase/migrations/20261231042929_robot_review_clarification.sql >/dev/null; done
sql -f scripts/astra/team-questions.sql
echo "Shared questions SQL scenarios passed"
