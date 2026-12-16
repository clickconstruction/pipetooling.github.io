# 20261207034500_removed_payment_drops_paid_emails.sql (2026-12-07, v2.9422)

A payment taken off drops its unsent paid emails. It is the second half of the person's answer on run 24's finding 986 ([v2.9422](../recent-features/v2.9422.md)): *removing drops the queue*. The first half, the sender's own check, is [v2.9421](../recent-features/v2.9421.md) and needs no migration.

Two triggers fill `paid_job_email_queue`: a payment queues a `payment` row, and a job that turns paid queues a `paid_in_full` row. Nothing took a row back, so a payment typed on the wrong job and removed inside the timer's wait left both rows queued.

No table changes. Two new trigger functions and two new triggers. No existing function or trigger changes.

| New | On | When | What it does |
|---|---|---|---|
| `drop_payment_made_email_ad` → `drop_payment_made_email()` | `jobs_ledger_payments`, after delete, a row with a positive amount | the job keeps no payment with a positive amount | deletes the job's unsent `payment` rows |
| `drop_paid_job_email_au` → `drop_paid_job_email()` | `jobs_ledger`, after update of `status` | the job leaves `paid` | deletes the job's unsent `paid_in_full` rows |

- **Each is the mirror of the trigger that queues.** `enqueue_payment_made_email_ai` queues on a payment's insert, and `enqueue_paid_job_email_au` on a job's turn to `paid`.
- **Taking off a job's last payment drops both kinds.** The remove verb turns the job back to billed in the same call, so the second trigger fires behind the first.
- **One payment of several taken off deletes nothing here.** The queued row may be another payment's. The sender's check of v2.9421 judges it when the timer runs.
- **A job that still reads paid keeps its `paid_in_full` row.** That email is still true.
- **Only unsent rows go** (`sent_at IS NULL`). A row that was sent, skipped or superseded stays as the record. Since [20261207053800](./20261207053800_out_of_tries_paid_emails_stay.md) a row that ran out of tries (`attempts` at 5) stays too. Ready to Bill rows are never touched.

## Who may call what

- Both functions are `SECURITY DEFINER` with `search_path = public`, as the two that queue are. The queue takes no write from a signed-in user: its one policy is a dev's read.
- Neither is callable as an RPC: each returns `trigger`.

## Locks

- `CREATE TRIGGER` takes a short lock on `jobs_ledger_payments` and on `jobs_ledger`. The file opens with `SET lock_timeout = '3s'`, so a push that cannot get one fails fast and is tried again in a quieter moment.
- No row is read or written by the push itself.

## How it was checked

- No SQL bed of its own. The machine this was written on has no Postgres to run one.
- After the push the two triggers are read back through the dev seat's ledger read. The walk is the payment road on a ZZ Test job: a payment, then the payment taken off, then the dev seat reads no unsent row of that job in the queue.

## Applying it

`bash scripts/db-push.sh` from a checkout level with `origin/main`, right after the PR merges. Idempotent: `CREATE OR REPLACE`, and each trigger is dropped if it exists before it is made.

**Undo:** `DROP TRIGGER drop_payment_made_email_ad ON public.jobs_ledger_payments; DROP TRIGGER drop_paid_job_email_au ON public.jobs_ledger;` in a new migration. The sender's check stands without them.

**Applied.** On prod on 2026-12-07, pushed after its merge (#10951): the dev seat's `check_migration_ledger` read 1,566 applied at 05:53 UTC, with this file the newest.
