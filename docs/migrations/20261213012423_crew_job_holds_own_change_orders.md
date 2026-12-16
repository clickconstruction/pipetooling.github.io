# 20261213012423_crew_job_holds_own_change_orders.sql (2026-12-13, v2.9723)

`gc_crew_job_holds` answers the job's own unsigned change orders too ([v2.9723](../recent-features/v2.9723.md), punch list #507, call 5).

## Why

The Job Mode card reads `gc_crew_job_holds` to say when work on the job waits on a change order nobody has signed ([`20261210131700`](20261210131700_gc_crew_job_holds.md)). The function read one road: a GC change order that holds a scope line of the trade linked to the job. A change order written from the field, or by the office, on one of our own jobs is an `estimates` row of kind `change_order` that names its job in `contract_job_id` ([`20261208204800`](20261208204800_estimates_contract_job_id.md)). It has no GC project and no schedule bar, so the card said nothing of it.

## What it changes

- **`gc_crew_job_holds(p_job_ids uuid[])`** restated by the same name, argument and answers (`job_id`, `status`, `description`). Still `SECURITY DEFINER`, `STABLE`, for `authenticated`. Its body is two legs in one answer, the GC leg first.
  - **The GC leg** is the body of `20261210131700`, unchanged.
  - **The job's own leg**: an `estimates` row where `doc_kind = 'change_order'`, `contract_job_id` is a job asked about, and `status` is `draft` or `sent`.
- **Which rows of the new leg hold.**
  - One with a line that adds money: an element of `line_items_snapshot` whose amount is over zero. The amount is `amount_cents` when that is a number, else `quantity` times `unit_price_cents` when both are numbers, else zero. No cast can fail.
  - A field write-up handed to the office (`field_write_up` and `sent_to_dispatch_at` both set) with no line priced yet. The field wizard saves every line at $0.
  - A credit alone, a half-typed field draft and an unpriced office draft hold nothing.
- **What lifts it.** `customer_accepted`, `declined` and `superseded` are not in the status list, and a deleted row is gone. There is no lift table and no press on this leg.
- **The description.** `change_order_fields.description_of_change`, split on a blank line, with a *Job: …* paragraph and the first *Phone: …* paragraph left out and the rest joined by a space. This is how `quickEstimateSplitChangeDescription` (`src/lib/quickEstimate.ts`) reads what the wizard wrote. Never the title, a line, the ballpark or `total_cents`.
- **The gates, said again on the new leg.** `auth.uid()` not null, `NOT is_digital_twin()`, `NOT caller_is_archived()` and `can_read_job_activity(contract_job_id, false)`.

It still answers no price, cost, number, day or name.

## What it does not add

No table, so the four fences have nothing to add. No policy changes. No new function, so no types PR: `src/types/database.ts` already carries this signature.

## Safety

`SET lock_timeout = '3s';` first. `CREATE OR REPLACE`, the two revokes, the grant and the comment said again: it takes no lock on a table and can run again as written. The client is safe on either side of the push, since the call and the rows' shape do not change.

## After the push

**Applied 2026-12-13 at about 02:00 UTC** with `bash scripts/db-push.sh`, right after its PR merged (#11327), in one run with `20261213012632_delivery_order_pick`. The ledger then read 1607 local files and 1607 remote versions.
Read back through the dev seat: `gc_crew_job_holds` runs on the real schema and answers no row for the one job a real unsigned change order names, so no real crew's card changed.
The signature did not change, so it owed no types.
