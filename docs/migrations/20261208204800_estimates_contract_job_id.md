# 20261208204800_estimates_contract_job_id.sql (2026-12-08, v2.9554)

One typed column that names a change order's job ([v2.9554](../recent-features/v2.9554.md), punch list #491, PR 7 of the train).

## Why

A change order is an `estimates` row of kind `change_order`. It pointed at its job three ways: `job_ledger_id` once it was on the job, `bid_id` through the bid the job came from, and the field wizard's marker `field_write_up.job.id`. A list of a job's change orders had to make three reads.

## What it adds

- **`estimates.contract_job_id`**: `uuid`, nullable, a foreign key to `jobs_ledger(id)` with `ON DELETE SET NULL`. The job a change order is for. NULL on every other kind of estimate, and on a change order whose job is not known yet.
- **`idx_estimates_contract_job_id`**: a partial index on the column where it is not NULL.
- **`estimates_fill_contract_job()`** and the trigger of the same name: `BEFORE INSERT OR UPDATE OF doc_kind, job_ledger_id, bid_id, field_write_up, contract_job_id`, for each row.
- **A backfill** of the change orders already written, as one `UPDATE` through the trigger.

## The rule

For a row of kind `change_order`, in order:

1. `job_ledger_id` is set: the column takes it, whatever it held. A change order that is on a job is that job's.
2. The column is set: it is kept.
3. `field_write_up.job.id` reads as a uuid and that job exists: the column takes it.
4. `bid_id` is set and exactly one `jobs_ledger` row has that `bid_id`: the column takes that job.

Otherwise it stays NULL. A row of any other kind is returned untouched.

## What a reader should know

- **Every writer is covered by the trigger.** The Bids form, the field wizard, the dev seat's `apply_change_order`, **New change order** in Estimates and `apply_estimate_to_job` are unchanged.
- **The trigger fires on five columns alone.** An autosave of a draft's words does not run it. The wizard's saves, which carry `field_write_up`, do.
- **`SECURITY DEFINER`**, with `search_path = public`: the person who saves a change order may not read the job's row under their own policies, and the rule must still find it. The function reads `jobs_ledger` by id or by `bid_id` and writes nothing but the new row's own column.
- **A signed change order can still be put on a job.** `estimates_protect_after_accept` does not list the column among the fields a signature locks.
- **The marker is read with a pattern before it is cast**, so words that are not an id never raise.
- **A bid with two jobs** leaves the column empty until the change order is put on one of them.
- **It is not kept in step with a later link.** A job tied to its bid after the change order was written is filled the next time the row is saved with one of the five columns.
- **The backfill** names `contract_job_id` in its `SET` list, which is what fires the trigger, and touches only change orders whose column is NULL and that name a job, a bid or a marker. `estimates_updated_at` moves `updated_at` on those rows: four at most when it was written. A second run finds nothing it can fill.

## Who may read and write

No policy and no grant changes. The column reads and writes under the row policies `estimates` already has.

## Locks

`ALTER TABLE … ADD COLUMN` with a foreign key takes a brief lock on `estimates` and on `jobs_ledger`, and `CREATE TRIGGER` one on `estimates`. The file starts with `SET lock_timeout = '3s'`, so on a busy moment the push fails fast and is tried again.

## Proof

The SQL bed `estimates-contract-job` (`npm run test:pg:estimates-contract-job`), listed in `scripts/sql-beds.txt`.
