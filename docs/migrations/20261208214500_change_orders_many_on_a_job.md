# 20261208214500_change_orders_many_on_a_job.sql (2026-12-08, v2.9561)

A job takes more than one change order ([v2.9561](../recent-features/v2.9561.md), punch list #491, call K1).

## Why

`estimates_job_ledger_id_unique` (the baseline) was a unique index on `estimates(job_ledger_id)` where it is not NULL. It held a job to one row, estimate or change order. A second change order on a job, and a first on a job made from an estimate, failed in `apply_estimate_to_job` with a duplicate key. The owner's call on 2026-12-08: lift the rule for change orders alone.

## What it changes

- **`estimates_job_one_estimate`**: a unique index on `estimates(job_ledger_id)` where `job_ledger_id IS NOT NULL AND doc_kind <> 'change_order'`. A job holds one estimate that is not a change order, a bid proposal among them.
- **`idx_estimates_job_ledger_id`**: a plain index on `estimates(job_ledger_id)` where it is not NULL, for the reads by job the old index served.
- **`estimates_job_ledger_id_unique`** is dropped, after the two above are made.
- **`migrate_job_ledger_costs_and_delete(uuid, uuid, boolean)`** restated from its newest body (`20261129053604_combine_carries_in_kind.sql`), with one block changed.

## The combine's block

Before, when both jobs held an `estimates` row, every row on the source job lost its job link.

Now, in order:

1. Every change order on the source job moves to the kept job. The trigger `estimates_fill_contract_job` carries `contract_job_id` along.
2. Every change order that names the source job in `contract_job_id` and is on no job names the kept job. Left alone, the source's delete would empty the column and the row would fall off the job's list.
3. The estimate that is not a change order moves to the kept job, unless the kept job has one of its own. Then it drops its job link and keeps its record, and the answer says `estimate_unlinked: true`, as before.

Nothing else in the body changes.

## The guard

The file checks `md5(prosrc)` of the combine before it replaces it, as `20261129053604` does.

| | md5 of the body |
|---|---|
| before | `a42e4faee016b38483251eb8c63059a0` |
| after | `51db22bed2bbcb50a4249911710d7b86` |

A body that is neither stops the push with nothing changed, the indexes among it: someone changed the combine since, and this file must be cut again from the newer body.

## What a reader should know

- **`apply_estimate_to_job` is not restated.** It sets `job_ledger_id` by `UPDATE` and never read the index. It must run after `20261208213000_change_order_lines.sql`, which restates it, only because the stamps say so.
- **No table is made**, so there is no fence to call. `CREATE OR REPLACE` keeps the function's owner and grants.
- **`draft_estimate_line_from_message` is unchanged.** It still starts its estimate apart from a job that holds any `estimates` row.
- **Safe to run twice.** The indexes are `IF NOT EXISTS` and `IF EXISTS`, and the guard knows the body the first run wrote.
- **Safe on either side of the push.** The client reads nothing this adds.

## Locks

`CREATE INDEX` holds writes to `estimates` while it builds, on a table of a few hundred rows, and `DROP INDEX` takes a brief lock on it. The file starts with `SET lock_timeout = '3s'`, so on a busy moment the push fails fast and is tried again.

## Proof

The SQL bed `change-orders-many-on-a-job` (`npm run test:pg:change-orders-many-on-a-job`), listed in `scripts/sql-beds.txt`. The beds `combine-rows` and `combine-in-kind` play the rest of the combine on this body.

## Applied

2026-12-09, 01:34 UTC, with `bash scripts/db-push.sh` after its PR (#11128) merged at 01:31 UTC. The push carried this migration alone, after `20261208213000`.

Read back the same minute: the ledger holds 1,582 versions and the newest is `20261208214500`, and `npm run check:migration-drift` reads 1,582 local and 1,582 remote.

No types follow it. The types were regenerated from prod at 02:22 UTC and this migration adds none: it changes two indexes and one function's body.
