# 20261207053800_out_of_tries_paid_emails_stay.sql (2026-12-07, v2.9432)

A paid email that ran out of tries stays on the queue as its record. It narrows the two take-back triggers of [20261207034500](./20261207034500_removed_payment_drops_paid_emails.md) ([v2.9432](../recent-features/v2.9432.md), run 24's finding 986).

The first file's deletes tested `sent_at IS NULL` and the kind alone. The sender stamps `sent_at` on a row it sends, skips, supersedes or finds no recipient for, so those always stayed. A row that failed five times keeps `sent_at` null, and the sender stops picking it. That row is the only record that the mail never went, and a later take-back on its job would have deleted it.

| Changed | Before | After |
|---|---|---|
| `drop_payment_made_email()` | deletes the job's `payment` rows with `sent_at IS NULL` | also asks `attempts < 5` |
| `drop_paid_job_email()` | deletes the job's `paid_in_full` rows with `sent_at IS NULL` | also asks `attempts < 5` |

- The `5` is `MAX_ATTEMPTS` in `supabase/functions/paid-job-email/index.ts`. A change to that number is made in both places.
- Only the two function bodies change, by `CREATE OR REPLACE`, which takes no lock on a table. The triggers and their `WHEN` clauses stay as they are. No table is created, so no fence is called. Safe to run twice.
- Real rows: read through the dev seat before arming, 93 rows of the two kinds sat unsent at five tries, all from an older stretch, and none had been deleted since the first file was pushed. This file deletes nothing. It only stops a later delete of those rows.
- Applied with `bash scripts/db-push.sh` after the merge, and read back with `npm run check:migration-drift` and the dev seat's ledger read.
