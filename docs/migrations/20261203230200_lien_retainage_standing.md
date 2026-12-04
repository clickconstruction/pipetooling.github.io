# 20261203230200_lien_retainage_standing.sql (2026-12-03, v2.9298)

For one job, whether the Lien desk's Retainage list holds it, and when it does not, why. Punch list #486, finding 873. The owner's answer of 2026-12-03 on how the Lien window's Retainage tab should know: "a read for one job or we can do the other method instead of this, your call".

**Applied.** On prod: `npm run check:migration-drift` read 1,554 local files and 1,554 remote versions, fully applied, on 2026-12-04 at 08:31 UTC, and this file is the newest of them.

## Why

The Lien window's Retainage tab had a door, **Open it on the Lien desk ›**, on every job. The desk's Retainage list holds only some jobs: a job under a GC, with retainage held, not marked uncollectible, and with a last day no more than 7 days back. On any other job the desk said the job was not on its list and offered the Lien window back. The door led in a circle.

The tab needs to know whether the desk lists the job before it draws the door. The rule for that is `list_lien_retainage_windows`, and it lives in the database. A copy of the rule in the client would drift from it. Widening the list itself would put at least 400 jobs that owe no notice on the office's desk. So the database answers for one job.

## What it makes

One function, `lien_retainage_standing(p_job_id uuid, p_within_days integer DEFAULT 180)`. `STABLE`, `SECURITY DEFINER`, `search_path = public`. It returns at most one row:

| Column | What it holds |
|---|---|
| `job_id` | the job asked about |
| `on_desk` | true when `list_lien_retainage_windows(p_within_days)` returns the job for this caller |
| `why_off` | null when `on_desk`; otherwise the first fact that keeps the job off the list |

`why_off` is one of five words, tested in this order:

1. `no_gc`: the job has no general contractor over it.
2. `no_retainage`: no retainage held is recorded, or it is 0.
3. `uncollectible`: the job is marked uncollectible.
4. `past_window`: the last day to send is more than 7 days back.
5. `not_listed`: none of those, and the list still does not return it. A last day further ahead than `p_within_days` reads this way.

`on_desk` is never worked out from those tests. It is the list's own answer, so the two cannot disagree. The five words only say why.

## Who it answers

The office: a dev, a leader (`master_technician`), a controller and an assistant, through `is_office_staff()`. These are the same four the desk's list answers, since `is_assistant()` has counted a controller from [`20260714213000`](20260714213000_controller_capabilities.md). Anyone else gets no row. A job that does not exist gets no row.

`EXECUTE` is granted to `authenticated` and revoked from `PUBLIC` and `anon`.

## What a caller can learn from it

An office caller learns, for a job id they hold, that the job exists, whether the desk lists it, and which of four facts keeps it off. They read each of those facts on the job itself today. No name, no address and no amount comes back.

## What the push leaves on prod

One new function and its comment. No table, column, row, policy or trigger is made or changed, and no lock is taken on a table. `SET lock_timeout = '3s'` opens the file. No table is created, so the four closing calls do not apply. `CREATE OR REPLACE`, safe to run twice.

## Order

The client calls a function only this migration creates, so `npm run check:calls-ahead` labels the PR *push right after the merge*. Until the push the read is refused, the tab takes that as no answer and draws no desk door. Nothing wrong is said in that gap: the Edit Job doors work, and a window opened from the desk's own row keeps its desk door without the read.

## Test

`npm run test:pg:lien-retainage-standing` (`supabase/tests/lien_retainage_standing/`). Six made-up jobs, one for each answer. Each of the nine roles through RLS: the four of the office are answered, the other five get no row. The read and the desk's own list agree on every job. A signed-out caller cannot call it. A second run of the file changes nothing.
