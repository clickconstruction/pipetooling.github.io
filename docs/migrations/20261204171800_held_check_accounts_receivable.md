# 20261204171800_held_check_accounts_receivable.sql (2026-12-04, v2.9351)

Accounts Receivable's half of a held check, and the bill's own payment press. Punch list #437, piece 3. It follows [`20261204141600_held_check_count.sql`](./20261204141600_held_check_count.md), which counts a held check on the bank's answer.

**This file replaces four functions that a payment reads.** It is opened for Taunya to arm, and no session arms it. Whoever pushes it reads the four bodies on prod against `main`'s first.

## Why

A check held for its bills is counted by the bank's answer alone. Until this file, Accounts Receivable read nothing of a hold. A held deposit sat in its list and could be applied to other bills. A bill a check was held for could be marked paid a second time. Neither could count money twice, since the count leaves a line held with its reason. Each left a hold that could not finish.

## What is not additive in it

Four functions that exist are replaced. Each is `main`'s newest text with one clause put in, and nothing else moved.

| Function | Its newest text before this | What is put in |
| --- | --- | --- |
| `list_mercury_transactions_for_bank_payments` | `20261119104000` | A deposit under a live hold is hidden, unless the hidden ones are asked for. |
| `count_mercury_transactions_for_bank_payments` | `20261119104000` | The same deposit is not counted. |
| `apply_mercury_bank_payment_allocations` | `20261120090000` | A deposit under a live hold is refused. What live holds keep for a bill, or for a job's bills, is taken out of what is open. |
| `mark_invoice_paid` | `20261019120000` | What live holds keep for the bill is taken out of what is open. |

The four bodies on prod were read on 2026-12-04 and matched those files byte for byte, by the md5 of `prosrc`. The file was written by a script that stops unless each clause finds its place exactly once.

No signature, return type, grant or owner changes. `CREATE OR REPLACE` keeps each function's grants.

## Three helpers, new

- **`_held_open_amount(p_invoice_id, p_job_id)`**: what live holds keep, not yet counted, for one bill or for all of one job's bills. Zero when none.
- **`_held_bill_words(p_invoice_id, p_job_id)`**: the sentence a payment press answers. Null when nothing is held.
- **`_held_deposit_words(p_mercury_transaction_id)`**: the sentence the apply answers for a held deposit. Null when no live hold is on it.

Each is shut to `authenticated` and `anon`. No screen calls one.

## The rules

A hold is live while `held_checks.ended_at` is null. A line waits while `held_check_lines.counted_at` is null.

- **A held deposit is hidden**, as a closed or returned one is. `includeHiddenArDeposits` shows it again.
- **A held deposit is not applied.** The apply locks the bank's row first, as the hold does, so a hold and an apply take turns. Then it answers *Check 4001 is held on this deposit for 2 bills. It is counted when the bank clears it. Let the hold go to match it another way.*
- **What a hold keeps for a bill is not open.** The apply reads a bill's room as its amount, less its payments, less what live holds keep. Past that room it answers *Check 4001 is held for this bill. It is counted when the bank clears it. Let the hold go to record another payment.*
- **A payment on a job** reads the job's room the same way, less what live holds keep for the job's bills. Its words say *this job's bills*.
- **The bill's own press** refuses a payment that does not fit in what is open past the hold. With no amount typed, the press asks for the whole of what is open, so any hold on the bill refuses it.
- **A payment that fits past the hold is taken**, by the apply and by the press.
- Every refusal carries `held: true` beside its `error`, and writes nothing.

A hold that is let go, or counted in full, has ended. Its deposit and its bills are open again at once.

## The call in it

The card says a held bill refuses a second check payment. As built, the press refuses any payment type past the hold. The press cannot tell a second check from the same check typed the old way, and the refusal names its own door.

## What is still not here

- **`mark_job_paid`, the job window's own payment rows, a payment moved between jobs, the two HCP backfills and Stripe's own press** read nothing of a hold. Each can still pay a bill a check is held for. The count then leaves that line held with its reason, and counts nothing twice.
- **Accounts Receivable's window does not say a deposit is held.** A held deposit shown with the hidden ones looks like any other until the apply refuses it. That is a screen's change.
- **A bill does not say it is held** on the Bill tab, Bills sent or the Pipeline, and chasing does not skip it. That is piece 4.

## Bed

`npm run test:pg:held-check`, the third scenario `supabase/tests/held_check/40_accounts_receivable.sql`, 28 checks, with this file applied a second time. A held deposit leaves the list and the count and shows with the hidden ones. The apply refuses a held deposit, a bill a hold keeps in full and a job whose bills a hold keeps. The press and the apply take what is open past a hold and refuse a cent more. No refusal writes a payment. Once the hold is let go, the deposit is listed, counted and applied, and the bill is marked paid. The three helpers are shut.

The first two scenarios, 64 and 35 checks, still pass with this file applied.

**Not tested:** the four functions against prod's rows, and Accounts Receivable's window showing a refusal's words.

## Push

After `20261204141600` is on prod, which it is. Right before the push, read the four bodies on prod again:

```sql
SELECT p.proname, md5(p.prosrc) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN ('list_mercury_transactions_for_bank_payments', 'count_mercury_transactions_for_bank_payments', 'apply_mercury_bank_payment_allocations', 'mark_invoice_paid');
```

They must read `9e5e60580e8d265bc436e79df252fda5`, `2054b9d31bd31b964a9b42ec5351a33d`, `093ca645ae96fc3a2c38874feabb7ff3` and `64fc7a32ad08dd3de4b8806838ed30a3`, in the table's order above. A different one means another change landed on that function, and this file must be rebuilt on it first.

One push by `bash scripts/db-push.sh` from a checkout at `origin/main`, read back with `npm run check:migration-drift` and a read of the four functions for the words `held_checks` or `_held_open_amount`.

To undo: apply each of the four functions again from the file named in the table, then drop the three helpers.

**Applied** on 2026-12-05 at 05:57 UTC from `main` at `ec1112a849`, by `scripts/db-push.sh`, right after the merge. The push listed this one file. The drift check read 1,563 of 1,563 after. The three helpers `_held_open_amount`, `_held_bill_words` and `_held_deposit_words` joined the types and the dev seat's catalog the same day.
