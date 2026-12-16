#!/usr/bin/env bash
# Runs supabase/tests/permit_skim against a throwaway copy of the WHOLE schema (v2.6835, punch list #302: the skim's
# ground; migration *_permit_skim).
#
#   npm run test:pg:permit-skim
#
# The Supabase Postgres image with every file in supabase/migrations applied in order, then the two newest files that
# write the skim's reads a second time, which must change nothing. The skim's own file and the four after it wrote
# research_builders with builders.customer_id in its body, so none of them runs twice since that column was dropped
# (migration *_builders_customer_id_dropped). The probe, inside one transaction that rolls back: the service role alone sets a
# permit's builder key; research_permits_v2 puts the builder beside each row; a keep shows who it is for; a put-back
# reads as unanswered on both reads; a pursue takes one of three purposes; a mark needs its reason, the newest wins and
# none clears it; a builder row is written in the writer's own name; in San Antonio a plumbing permit at the address
# counts only from the same applicant, and elsewhere the address still ties; v3 says what sits at an open row's address
# uncounted; v4 says a job's first plumbing day beside its newest (migration *_permit_first_plumbing_day); Builders lists each name with its permits, its
# plumber and its mark, and counts our bids with it by the one rule (no practice bid, two years, once a bid; migration
# *_research_builders_our_bids), and neither it nor the table carries a customer (migration
# *_builders_customer_id_dropped); only the building's own plumbing permit closes a job, on every read (migration
# *_permit_building_plumbing_only, which runs last and twice: the two files before it pair any plumbing permit); Builders reads
# every city at once with the dollars declared, and one city of that read is the old read (migration *_research_builders_v2, which
# also runs twice); the Scoreboard reads every plumbing permit of the cities asked for in one value, with the commercial
# jobs research_permits names a plumber on (migration *_scoreboard_permits, which runs twice too); one job's value written on
# each of its permits counts once, on Builders and on the People side alike (migration *_research_builders_job_dollars_once,
# which runs twice: the two files before it add every permit's value), across a site's buildings and units too (migration
# *_research_builders_site_dollars_once, which runs last and twice); the count adds up; a helper reads and marks nothing; the fences reached both tables and anon
# runs none of the new functions. It raises on its first failed assertion and ends with "permit_skim PASSED".
# PGTEST_KEEP=1 leaves the container up. Needs docker; the SQL beds workflow runs it from scripts/sql-beds.txt. Never
# touches prod.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-55577}"
NAME="pgtest-permit-skim"
IMAGE="${PGTEST_SUPABASE_IMAGE:-public.ecr.aws/supabase/postgres:17.6.1.071}"
WRITES="$(ls supabase/migrations/*_builders_customer_id_dropped.sql)"
LATER="$(ls supabase/migrations/*_permit_first_plumbing_day.sql)"
RULE="$(ls supabase/migrations/*_permit_building_plumbing_only.sql)"
EVERY_CITY="$(ls supabase/migrations/*_research_builders_v2.sql)"
SCOREBOARD="$(ls supabase/migrations/*_scoreboard_permits.sql)"
PEOPLE="$(ls supabase/migrations/*_research_builder_contacts.sql)"
ONCE="$(ls supabase/migrations/*_research_builders_job_dollars_once.sql)"
SITE="$(ls supabase/migrations/*_research_builders_site_dollars_once.sql)"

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
# A second run must change nothing: research_builders is dropped and made the same, with its grants, and the column
# is already gone.
psql_as postgres -f - < "$WRITES" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $WRITES"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
# The file that adds research_permits_v4 names no builder's customer, so it still runs a second time. The probe then
# reads the functions prod runs.
for later in $LATER; do
  psql_as postgres -f - < "$later" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $later"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
# The two files above wrote research_builders and research_permits_v4 as they stood, pairing any plumbing permit. The
# rule's own file puts every read back as prod runs it, and its second run must change nothing.
for _ in 1 2; do
  psql_as postgres -f - < "$RULE" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $RULE"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
# Builders' read of every city is a function of its own, made after the rule: a second run must change nothing.
psql_as postgres -f - < "$EVERY_CITY" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $EVERY_CITY"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
# The Scoreboard's read is a function of its own too, and a second run must change nothing.
psql_as postgres -f - < "$SCOREBOARD" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $SCOREBOARD"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
# The People side's read is a function of its own as well, and a second run must change nothing.
psql_as postgres -f - < "$PEOPLE" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $PEOPLE"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
# The two files above wrote research_builders_v2 and research_builder_contacts as they stood, adding one job's value on
# each of its permits. The file that counts it once puts both back as prod runs them, and its second run must change
# nothing.
for _ in 1 2; do
  psql_as postgres -f - < "$ONCE" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $ONCE"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
# That file wrote both reads with the first rule alone, one address at a time. The file that folds a site's buildings
# and units puts both back as prod runs them, and its second run must change nothing.
for _ in 1 2; do
  psql_as postgres -f - < "$SITE" >/dev/null 2>"$ERR" || { echo "FAILED re-applying $SITE"; grep -E -A6 "ERROR|FATAL" "$ERR" | head -20; exit 1; }
done
out="$(psql_as postgres -f - < supabase/tests/permit_skim/20_scenario.sql 2>&1 || true)"
if ! grep -q "permit_skim PASSED" <<<"$out"; then echo "$out" | tail -40; exit 1; fi
grep -o "ok: .*" <<<"$out"
echo "permit-skim bed ok"
