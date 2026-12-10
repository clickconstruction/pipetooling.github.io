# 20261210031118_delivery_arrivals.sql (2026-12-09, v2.9650)

What an arrival keeps, and the functions the phone's press calls ([v2.9650](../recent-features/v2.9650.md), punch list #502, PR 3a).

## Why

A delivery had a day and no arrival. When the truck came nothing kept the hour, where the load was dropped, or whether all of it came. The owner's picks of 2026-12-08: the person on the job says **All of it is here** or **Some is missing**, the press keeps the time and where they stand, and the work the load held is free to start.

A load comes from one of two places, a delivery wait on a GC project's schedule or the ordered lines of a job's order log. So the arrival is a small table of its own, and a helper reaches neither source by their own row policies, so the press goes through functions.

## What it adds

- **`delivery_arrivals`**: one row a press.
  - `source` is `wait` or `order`. A wait's row names its `wait_id` and its `project_id` and no lines. An order's row names its `line_ids`, 1 to 200 of them, and no wait (`delivery_arrivals_source_shape`).
  - `job_id` is the job on the ledger, always.
  - `arrived_at` is the instant of the press, by the database's clock. `arrived_on` is the company's day of it (`app_today()`).
  - `answer` is `all` or `short`. `missing` is what was said to be missing, 1 to 300 characters, on a `short` row alone.
  - `lat`, `lng` and `accuracy_m` are where the person stood. All three are empty, or the first two are on the globe (`delivery_arrivals_place_whole`).
  - `ticket_id` is the ticket's photo, a row of `counter_tickets`.
  - `by_user` is who pressed, and `by_name` is their name as it was that day.
- **`delivery_can_touch_job(job)`**: who may take a delivery on a job.
- **`delivery_loads_for_job(job)`**: the job's loads due today or overdue and not in, as a JSON array.
- **`delivery_arrive(job, source, wait, lines, answer, missing, lat, lng, accuracy)`**: the press. It answers the new row's id.
- **`delivery_arrival_set_ticket(arrival, ticket)`**: ties a ticket's photo to an arrival. It answers the arrival's id.
- **`delivery_order_bid_of_job(job)`**: internal. The bid whose order log is this job's. No signed-in caller may run it.

## What a reader should know

- **Safe for the client already live.** Everything here is new and the live client calls none of it. No row of any table in use changes until a screen calls `delivery_arrive`, which is PR 3b.
- **The gate is written out, and does not call `on_site_can_touch_job`.** That function is SECURITY INVOKER on purpose: its first branch reads `jobs_ledger` under the caller's own row policies. Inside a function that runs as its owner that branch says yes to every job. So `delivery_can_touch_job` restates the rule from the definer pieces `jobs_ledger`'s own policies are made of. The bed asks both of fourteen people on four jobs and holds them to the same answer. A change to who reads a job's row in `jobs_ledger` must be restated in this function.
- **A load's job is the job on the ledger.** A wait's job is its GC project's billing job (`gc_projects.billing_job_id`). An order's job is the newest job made from the line's bid, the rule of the office's list (`newestJobByBid`). An older job of the same bid has no order log here.
- **A GC project's billing job has no crew today.** Nobody is put on its team or its schedule, so the press on a wait is the office's until a crew can be on such a job. An order's press is the crew's now.
- **The list reads the source, not the arrival.** A load leaves the list when its wait has a `done_on` or its lines a `delivered_on`. **All of it is here** sets that in the same transaction as its row. So a load the office puts back to not in is asked about again.
- **Some is missing changes neither source.** The row keeps the words, the load stays on the list with them (`short`: what is missing, when, and who said so), and the work stays held.
- **A load on the list** is one delivery wait, or one purchase order's ordered lines due the same day. A line with no number is a load of its own. An order's name is its first line's, and *and 2 more* after it. A line with no typed name takes its product from the bid's newest submittal that carries its tag, as the office's list does. `from` is the name typed on the wait, or the one supply house the order's lines name, and null where none is named.
- **No money leaves the function.** An element is `source`, `wait_id`, `line_ids`, `project_id`, `title`, `from`, `expected_on` and `short`, and the bed pins that list.
- **The same press sent twice keeps one row.** **All of it is here** by the same person on the same day answers the first row's id. **Some is missing** with the same words within ten minutes does too. A phone that lost the answer may ask again.
- **Two people at once.** The press locks the wait or the lines. The second person waits, then reads that the load is in.
- **A bad place never stops the press.** Half a place, a number off the globe or one that is not a number is kept as no place. A reach below zero is kept as no reach.
- **The ticket is a row of `counter_tickets`, not a file's path.** The Ticket press mints the ticket's id on the phone and sends its row. The screen sends that row first and then calls `delivery_arrival_set_ticket`. A ticket waiting in the phone's outbox must go before the call. A second photo takes the first one's place.
- **It lands nothing on the site's ledger.** The card's call 5, the lines of a purchase order of ours landing in Unsorted, needs the ledger's own landing path and is a later PR. It tells nobody either.
- **Nothing takes a press back.** There is no undo function. The office clears a wait's day in the Schedule window, or a line's delivered day in Procure, and the arrival's row stays as the record of the press.
- **A deleted wait, project or job takes its arrivals with it.** A deleted ticket or account leaves the row and empties its column. The schedule's team may take a wait off, so an arrival on it goes too.
- **The table has no papers fence.** The gate already shuts a job to the person who owes it a paper. The office and the estimators read every row, as they read the list.

## Who each function answers

| Caller | `delivery_loads_for_job` | `delivery_arrive` | `delivery_arrival_set_ticket` | Reads the table |
| --- | --- | --- | --- | --- |
| Signed out (`anon`) | no grant | no grant | no grant | no grant |
| Archived | `[]` | refused, *An archived account cannot say a delivery is here.* | refused | nothing |
| Training (read-only) on the job | the loads | refused, *A training account cannot say a delivery is here.* | refused | the job's rows |
| Digital twin | `[]` | refused, *A digital twin cannot say a delivery is here.* | refused | nothing |
| Helper not on the job | `[]` | refused, *You are not on this job, so its delivery is not yours to take in.* | refused | nothing of that job |
| Helper, superintendent or subcontractor on the job | the loads | the row's id | their own arrival, that day, their own ticket | the job's rows |
| Primary, the job's account manager | the loads | the row's id | their own arrival | the job's rows |
| Estimator not on the job | `[]` | refused, *You are not on this job* | refused | every row |
| The office (dev, leader, assistant, controller) | the loads | the row's id | their own arrival | every row |

On the job means on its team list, on its crew or its schedule this week or last, a clock session of their own on it, or its account manager for a primary. Nobody who still owes the job a paper is on it.

The press also refuses, in words, a wait or a line that is not this job's, a wait that is not a delivery, a load that is already in, a line not ordered yet, an answer that is neither word, a load kept nowhere, no wait or no lines named, and more than 200 lines. The ticket is refused for an arrival that is not the caller's, on a later day, and for a ticket the caller did not take or has removed.

Direct writes to the table are a dev's alone (`delivery_arrivals_dev_insert`, `_dev_update`, `_dev_delete`). The four fences apply. The functions run as their owner, with EXECUTE for `authenticated` and none for `anon` or `PUBLIC`.

## Checks

`npm run test:pg:delivery-arrivals` (`supabase/tests/delivery_arrivals/20_scenario.sql`, in `scripts/sql-beds.txt`). It needs Docker, and the SQL beds workflow runs it on the PR.

Before the PR the file ran twice on a throwaway local Postgres 15 over stub tables, with the real bodies of the four fences, `helper_on_job`, `subcontractor_can_read_jobs_ledger_row` and `on_site_can_touch_job`. The scenario passed its 136 checks there. Three things were proven there and are not in the bed: the papers lock shuts the gate, the list and the table to the person who owes; two presses at once on one line keep one row; and the gate written the short way, as a call to `on_site_can_touch_job`, fails the scenario by saying yes to all fourteen people. A stub is not the app's schema and Postgres 15 is not 17, so the bed on the PR is the first run against the whole schema.

## Locks

`CREATE TABLE` with five foreign keys takes a brief lock on `jobs_ledger`, `users`, `projects`, `gc_schedule_waits` and `counter_tickets`. `lock_timeout` is 3 seconds, so a push at a busy moment fails fast and is run again. The four fence calls create only what is missing, on the new table alone.

## Push

Not pushed. `bash scripts/db-push.sh` after the PR merges, with the dry run first.

- The dry run must list `20261210031118_delivery_arrivals.sql`.
- Three files stamped before it were unpushed when this was written: `20261210024942`, `20261210025618` and `20261210030300`. Each may be listed before this one once it is on `main`. One that is not on `main` yet is not listed, and when it merges later it is out of order, which `scripts/db-push.sh` handles with `--include-all`.
- Any other file on the list is a reason to stop and ask.

The live client calls none of these names, so the push waits on nothing. PR 3b calls them, so the push comes before PR 3b merges, and `src/types/database.ts` is regenerated after it in its own PR.
