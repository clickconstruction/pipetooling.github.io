#!/bin/bash
# Run locally without a connection string, service key, display or network.
set -euo pipefail
cd "$(dirname "$0")/../.."
d=$(mktemp -d /tmp/astra-counts.XXXXXX)
initdb -D "$d/db" -U postgres --no-locale -E UTF8 -A trust >/dev/null
trap 'pg_ctl -D "$d/db" -w -m fast stop >/dev/null && rm -rf -- "$d"' EXIT
pg_ctl -D "$d/db" -l "$d/log" -o "-h '' -k $d" -w start >/dev/null || { cat "$d/log"; exit 1; }
sql() { psql -X -U postgres -h "$d" -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
sql -f scripts/astra/fixture.sql
sql <<'SQL'
CREATE TABLE bid_versions(id uuid PRIMARY KEY,bid_id uuid, locked_at timestamptz, outcome text, is_alternate boolean DEFAULT false,owner_user_id uuid);
CREATE TABLE bids_count_rows(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),bid_id uuid REFERENCES bids(id),bid_version_id uuid,
 fixture text,count numeric,unit text,group_tag text,plan_tag text,percent_rule jsonb,source_shares jsonb,
 kind text,sequence_order integer,page text,split_material_cents integer);
CREATE TABLE example_parts(count_row_id uuid REFERENCES bids_count_rows(id) ON DELETE CASCADE);
SQL
sql -f supabase/migrations/20261214040835_astra_request_rounds.sql >/dev/null
sql -f supabase/migrations/20261214051910_astra_fleet.sql >/dev/null
for pass in 1 2; do sql -f supabase/migrations/20261214082811_astra_counts_review.sql >/dev/null; done
sql -f scripts/astra/counts.sql
echo "Astra Counts SQL scenarios passed"
