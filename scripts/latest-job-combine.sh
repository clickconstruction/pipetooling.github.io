#!/usr/bin/env bash
# A migration may replace the whole function or carry forward its installed
# definition with a guarded pg_get_functiondef edit. Replay the last of either.
set -euo pipefail
grep -Fl -e 'CREATE OR REPLACE FUNCTION public.migrate_job_ledger_costs_and_delete' \
  -e "pg_get_functiondef('public.migrate_job_ledger_costs_and_delete(" \
  supabase/migrations/*.sql | sort | tail -1
