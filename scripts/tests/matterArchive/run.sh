#!/usr/bin/env bash
# scripts/tests/matterArchive/run.sh --docker  (cached image, no pull)
# Or omit --docker for a local PostgreSQL installation with pgcrypto.
# Set PGTEST_PGBIN to the server bin directory if discovery fails.
set -euo pipefail
cd "$(dirname "$0")/../../.."
tests=scripts/tests/matterArchive
# --docker runs only a previously cached image, with no network or host mounts.
if [[ ${1:-} == --docker ]]; then
  shift
  socket=/var/run/docker.sock
  if [[ -S "$HOME/.docker/run/docker.sock" ]]; then socket="$HOME/.docker/run/docker.sock"; fi
  COPYFILE_DISABLE=1 tar --format=ustar -cf - "$tests"/{run.sh,fixtures.sql,acceptance.sql,monitor.sql} \
    supabase/migrations/*_matter_{scope,archive,preservation}.sql supabase/migrations/*_legal_desk_monitor.sql supabase/tests/matter_scope/10_scope.sql \
    supabase/migrations/{20260911195745_legal_matters,20260911204604_legal_firm_recipients,20261006150000_legal_matter_lifecycle,20261025160000_legal_in_house}.sql |
    env -i PATH="$PATH" HOME="$PWD/$tests" docker -H "unix://$socket" run -i --rm --pull=never \
      --network none --read-only --tmpfs /tmp:rw,nosuid,nodev,mode=1777 --user postgres \
      --workdir /tmp --entrypoint bash public.ecr.aws/supabase/postgres:17.6.1.071 \
      -ec 'tar -xf - && exec bash scripts/tests/matterArchive/run.sh "$@"' bash "$@"
  exit
fi
bin=${PGTEST_PGBIN:-}
if [[ -z "$bin" ]]; then
  for path in "$(pg_config --bindir 2>/dev/null || true)" /usr/local/opt/postgresql@*/bin /opt/homebrew/opt/postgresql@*/bin /usr/lib/postgresql/*/bin; do
    if [[ -x "$path/postgres" ]]; then bin=$path; break; fi
  done
fi
[[ -x "$bin/postgres" ]] || { echo "Set PGTEST_PGBIN to a PostgreSQL server bin directory" >&2; exit 2; }

# A short, private socket path (macOS has a 104-byte limit). Never inherit a
# connection string, host override, startup script, service or password file.
tmp=$(mktemp -d "$PWD/.pgXXXXXX")
local_pg() { env -i LC_ALL=C PATH="$bin:/usr/bin:/bin" HOME="$tmp" PGPASSFILE="$tmp/unused" "$@"; }
cleanup() {
  if [[ -f "$tmp/data/postmaster.pid" ]]; then
    local_pg pg_ctl -D "$tmp/data" -m immediate -w stop >/dev/null || return 1
  fi
  rm -rf -- "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
local_pg initdb --no-sync -D "$tmp/data" -U postgres -E UTF8 --locale=C --auth-local=trust --auth-host=reject >/dev/null
printf "listen_addresses = ''\nunix_socket_directories = '%s'\ntimezone = 'UTC'\n" "${tmp//\'/\'\'}" >> "$tmp/data/postgresql.conf"
local_pg pg_ctl -D "$tmp/data" -l "$tmp/log" -w start >/dev/null || { cat "$tmp/log"; exit 1; }
sql() {
  local_pg psql -X -w -qAt -h "$tmp" -U postgres -d postgres -v ON_ERROR_STOP=1 -f "$1"
}
local_pg postgres --version
if [[ ${1:-} != --fixtures-only ]]; then
  sql supabase/tests/matter_scope/10_scope.sql
fi
sql "$tests/fixtures.sql"
if [[ ${1:-} == --fixtures-only ]]; then echo 'Fixtures only. No migrations tested.'; exit 0; fi

# Replay the original RPCs and every preservation amendment in ledger order.
for migration in supabase/migrations/*_matter_{scope,archive,preservation}.sql supabase/migrations/*_legal_desk_monitor.sql; do
  echo "Loading $migration"
  sql "$migration" >/dev/null
done
sql "$tests/acceptance.sql"
sql "$tests/monitor.sql"
