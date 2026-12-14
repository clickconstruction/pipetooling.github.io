#!/bin/bash
# No URL or credentials. Use a fresh private socket for the two contract tests.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cd "${1:-$here/../..}"
if [[ -x /usr/local/opt/postgresql@15/bin/postgres ]]; then export PATH="/usr/local/opt/postgresql@15/bin:$PATH"; fi
d=$(mktemp -d /private/tmp/astra-gui.XXXXXXXX)
cleanup() {
  if [[ -e "$d/db/postmaster.pid" ]]; then pg_ctl -D "$d/db" -w -m fast stop >/dev/null; fi
  python3 -c 'import shutil,sys; shutil.rmtree(sys.argv[1])' "$d"
}
trap cleanup EXIT
initdb -D "$d/db" -U postgres --no-locale -E UTF8 -A trust >/dev/null
pg_ctl -D "$d/db" -l "$d/log" -o "-h '' -k $d" -w start >/dev/null
psql -X -U postgres -h "$d" -d postgres -v ON_ERROR_STOP=1 -q \
  -f scripts/astra/fixture.sql \
  -f supabase/migrations/20261214040835_astra_request_rounds.sql \
  -f supabase/migrations/20261214051910_astra_fleet.sql \
  -f "$here/priority.sql" \
  -f scripts/astra/scenario.sql
echo "Astra priority, fleet and queue scenarios passed."
