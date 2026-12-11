# 20261210202000_gc_trade_weeks_on_closed_jobs.sql (2026-12-10, v2.9687)

A company's weeks done as planned on the jobs we have finished, answered for a likely finish ([v2.9687](../recent-features/v2.9687.md), punch list #505, PR 2).

## Why

A likely finish reads each trade's verified look-ahead weeks on the job being built ([v2.9685](../recent-features/v2.9685.md)). A trade that has just started has no weeks there. Its company's record on closed jobs says how it keeps its dates. The marks are rows of `gc_schedule_lookahead_marks`, read a job at a time. Nothing read them across jobs.

## What it adds

- **`gc_trade_weeks_on_closed_jobs()`**, `SECURITY DEFINER`, `STABLE`, for `authenticated`. One row for each company awarded a trade on a closed GC job (`gc_projects.stage = 'closed'`), and one row for our own crew.
  - `company_id`, the company (`gc_companies.id`). Null on our own crew's row.
  - `ours`, true on our own crew's row.
  - `jobs`, the closed jobs the weeks are on.
  - `weeks`, the weeks with a verified mark, counted a job at a time.
  - `weeks_done`, the weeks where every verified mark was done. A superintendent's correction is the mark that counts.
- **The gate.** It answers for the GC office team alone (`gc_office_team()`), the people the Schedule window opens to. Anyone else gets no row, not an error.
- **The two seals, said by the function itself**, as `gc_crew_job_holds` says them. The function is `SECURITY DEFINER`, so no restrictive row policy runs inside it.
  - `NOT caller_is_archived()`.
  - `NOT is_digital_twin()`: a twin is an estimator, and the office team's rule would let it in.
  - A training account may read it. It writes nothing.

It answers counts only: no job, week, bar, reason, name or money. A trade partner holds no login, so no trade reads how its record compares.

## What it does not add

No table, so the four fences have nothing to add. No policy changes.

## Safety

`SET lock_timeout = '3s';` first. `CREATE OR REPLACE`, a revoke from `PUBLIC` and `anon`, a grant and a comment: it takes no lock on a table and can run again as written.

## After the push

**Applied 2026-12-10**, before the card's PR was armed: the drift check then read 1599 local files and 1599 remote versions. The types came in their own PR (#11287).

`fetchTradeRecord` (`src/lib/gc/tradeRecordIo.ts`) calls the function. Since [v2.9692](../recent-features/v2.9692.md) `/gc` reads it once for the page through `useTradeRecord`, for the project's card and the Schedule window's measure.
