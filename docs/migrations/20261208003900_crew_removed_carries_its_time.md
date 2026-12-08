# 20261208003900_crew_removed_carries_its_time.sql (2026-12-07, v2.9511)

Jobs, Activity: a *removed from crew* line carries the time of the removal ([v2.9511](../recent-features/v2.9511.md), run 27's mend D1). One function replaced. No table, column, policy or trigger changes.

**Applied** to prod by 2026-12-08: `node scripts/check-migration-drift.mjs` read 1,576 local files against 1,576 remote versions, fully applied, this version among them (run at 04:00 UTC in the docs pass after #11051).

## Why

`jobs_ledger_team_members_to_activity()` writes both crew lines on a job's Activity: *added to crew* when a row is inserted and *removed from crew* when one is deleted ([`20260608010000_job_activity_events.sql`](../../supabase/migrations/20260608010000_job_activity_events.sql), guarded in `20260619120000_guard_activity_events_on_job_delete.sql`). It stamped both with `coalesce(r.created_at, now())`. On a delete `r` is the old row, and its `created_at` is the day the person was added. So a removal made today landed on the feed beside the add, days or months back.

## What it changes

One expression in the insert:

```sql
case when tg_op = 'DELETE' then now() else coalesce(r.created_at, now()) end
```

A removal is stamped with its own time. An add keeps the row's own `created_at`, as before. Everything else in the function is as it was: the name, the summary, the `source_id` that keeps a line from being written twice, and the guard that writes no line for a job that is being deleted.

## What it does not change

- **No old line.** No row of `job_activity_events` is rewritten. The time of an old removal was never kept anywhere, so there is nothing to restore it from.
- **No trigger.** Both triggers call this function, and `create or replace` updates them in place.
- `jobs_ledger_payments_to_activity()` stamps *Payment removed* with the payment's own `created_at` in the same way. It is left as it is: the mend names the crew line.

## Safety

`SET lock_timeout = '3s'`. `create or replace function` takes no lock on `jobs_ledger_team_members` or `job_activity_events`. Idempotent: a second run replaces the function with itself. No table is created, so no fence call follows.

## Proof

`npm run test:pg:crew-removed-time` (`supabase/tests/crew_removed_time/20_scenario.sql`): an add is dated the day of the add, a removal is dated now and never the day of the add, a second add is its own line, and deleting the whole job writes no line and raises nothing.

## After the push

Take a ZZ Test person off a ZZ Test job's crew and read the job's Activity: *removed from crew* sits at the top, at the time of the press.
