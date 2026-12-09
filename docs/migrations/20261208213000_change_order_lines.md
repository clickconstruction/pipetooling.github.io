# 20261208213000_change_order_lines.sql (2026-12-08, v2.9555)

A Specific Work line remembers the change order it came from ([v2.9555](../recent-features/v2.9555.md), punch list #491, PR 8 of the card's train, the migration alone).

## Why

`apply_estimate_to_job` copies a signed change order's lines onto a job, and a line never said where it came from. A change order on a job could not be told from one a bill already carries, so the list of a contract's change orders stopped at *On the job*.

## What it adds

- **`jobs_ledger_fixtures.source_estimate_id`**, a `uuid` that references `estimates(id)` with `ON DELETE SET NULL`. It names the estimate or change order whose apply made the line. A line is the job's money, so it outlives its estimate and forgets it.
- **`jobs_ledger_fixtures_source_estimate_id_idx`**, a partial index over the lines that carry one. The list reads by it, and the delete's lookup uses it.
- **`apply_estimate_to_job(uuid, uuid, jsonb)`** restated from `20261119100000_primary_money_verbs.sql`, the newest file that holds it. One change: the insert names `source_estimate_id` and gives it `p_estimate_id`. Its checks, its net, its activity note and its answer are as they were. The body was written by a script that takes the old text and makes that one replacement, and a diff of the two shows four lines.

## What a reader should know

- **Nothing is filled backwards.** Every line older than the push has no source. Nothing ties an old line to its change order but its name, and a guess on a money line is worse than an empty column.
- **`create_job_from_estimate` is left as it was.** A change order made into a job of its own has lines with no source.
- **A save of the job's form keeps the source.** The form upserts the columns it holds and names no other, as it keeps `trip_id`.
- **A later file that restates `apply_estimate_to_job` must start from this one**, or the lines forget again. The bed below would catch it only if it names this file, so it names the newest file called `*_change_order_lines.sql`.
- **A job takes one estimate or change order today.** `estimates_job_ledger_id_unique` refuses a second, and the bed's first run met it: its second change order goes on a job of its own. This file leaves that rule as it is. Whether a job should take several change orders was card #491's call, not this column's: the owner said yes on 2026-12-08, and [`20261208214500_change_orders_many_on_a_job`](20261208214500_change_orders_many_on_a_job.md) lifts the rule for change orders alone.
- No policy changes. The column is read and written under the row policies `jobs_ledger_fixtures` already has.

## Safety

`SET lock_timeout = '3s'`. One nullable column with no default, so no table is rewritten. Adding the reference takes a brief lock on `jobs_ledger_fixtures` and on `estimates`: on a busy moment the push fails fast and is run again. The index is built over no rows. `ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS` and `CREATE OR REPLACE`: a second run changes nothing. No table is created, so no fence call is owed.

## Order of deploy

The migration can go before or after any client. Until the client PR that reads the column merges, nothing asks for it. That PR is opened only after this push, so no client asks for a column that is not there.

## Tested

`npm run test:pg:change-order-lines` (`supabase/tests/change_order_lines/20_scenario.sql`, in `scripts/sql-beds.txt`): the assistant puts a change order of two lines, one a credit, on a job that holds a line. Each new line carries the change order and the old one none. The job's price moves by the net. A second press answers the same job and adds nothing. A change order with no lines, put on a second job, moves that job's price by its total and makes no line. A deleted change order leaves its line on the job with nothing remembered.

The function swallows a failed line insert and goes on, so the bed reads the lines back: a misspelled column would otherwise drop every line in silence.

Docker is off on the Mac this was written on, so the bed's first run was CI's. That run proved the column and the restated function, and failed on the scenario's own fourth step, which put a second change order on the same job.

## Applied

Pushed to prod on 2026-12-08 at 21:50 UTC with `bash scripts/db-push.sh`, one minute after #11119 merged. It was the one pending file, and it went after `20261208204800_estimates_contract_job_id`. The ledger then read 1,581 files and 1,581 applied versions (`npm run check:migration-drift`: fully applied), and the types regenerated from prod carry `jobs_ledger_fixtures.source_estimate_id` and its foreign key to `estimates`.
