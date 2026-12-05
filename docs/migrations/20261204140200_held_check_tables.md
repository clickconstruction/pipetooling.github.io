# 20261204140200_held_check_tables.sql (2026-12-04, v2.9344)

The record of a held check, and the three functions that write it. Punch list #437, piece 3, the first half.

Today a paper check typed on a bill counts the moment it is saved. Card #437 holds a check for its bills from the day it comes and counts it only once the bank has made it good. This file is the record of a hold and nothing else.

**It is additive whole.** No table, policy, trigger or function that exists is changed. No screen called these functions until v2.9350, whose Dashboard **Checks** card and Needs you line call the three presses (`src/lib/jobs/heldCheckIo.ts`). Nothing here counts a check: no payment is written, no bill or job is marked paid, and nothing reads a hold to decide whether a bill is chased, a lien is released or a deposit is offered in Accounts Receivable. The count is a migration of its own, and it is not this one.

## The tables

### `held_checks`, one row a check

| Column | Type | What it holds |
|---|---|---|
| `id` | `uuid`, primary key | |
| `mercury_transaction_id` | `uuid` → `mercury_transactions(id)`, `ON DELETE SET NULL`, nullable | The bank's row for the deposit. NULL while the check is in the drawer. |
| `check_number` | `text`, up to 60 | The number the bank read off the check, or the one the office typed for a drawer check. |
| `check_amount` | `numeric(12,2)`, over zero | The check, whole. |
| `payer_name` | `text`, up to 200 | The bank's name for the payer, or the one typed. |
| `received_on` | `date` | The day the paper came, when the office said. |
| `deposited_on`, `bank_day` | `date` | Copied off the bank's row when the hold is made or paired: the day the bank shows the deposit, and the day the bank names for it to clear. Each instant is read as its day in the company's calendar, as `bankCheckFacts` reads it. |
| `held_by`, `held_at` | `uuid` → `users(id)`, `timestamptz` | Who and when, set by the function. |
| `unread_at`, `unread_mercury_transaction_id` | `timestamptz`, `uuid` → `mercury_transactions(id)`, `ON DELETE SET NULL` | For the count to write: the bank could not read the check, and which deposit failed. The hold stands, back in the drawer. Pairing clears both. |
| `counted_on` | `date` | For the count to write: the day its payments are dated. |
| `ended_at`, `ended_by`, `end_reason`, `end_note` | `timestamptz`, `uuid` → `users(id)`, `text`, `text` up to 500 | The one end. `end_reason` is `counted`, `let_go` or `came_back`. `ended_at` and `end_reason` are both set or neither (`held_checks_end_pair`). `ended_by` is NULL when the bank's own answer ended it. |

`held_checks_one_live_hold_a_deposit` is a unique index on `mercury_transaction_id` over the rows not ended that have a bank row: one live hold a deposit.

**Why the copies.** `mercury_transactions` is read by the office alone. A primary reads the bills of their own jobs, and the customer's page reads a bill too. The copied number and days let a reader of the bill say which check holds it and when it clears without opening the bank's table.

### `held_check_lines`, one row a bill the check is held for

| Column | Type | What it holds |
|---|---|---|
| `id` | `uuid`, primary key | |
| `held_check_id` | `uuid` → `held_checks(id)`, `ON DELETE CASCADE` | |
| `job_id` | `uuid` → `jobs_ledger(id)`, `ON DELETE CASCADE` | The bill's job, copied when the line is written. |
| `invoice_id` | `uuid` → `jobs_ledger_invoices(id)`, `ON DELETE CASCADE` | The bill. A deleted bill takes its line with it, so no delete that works today is refused by a hold. |
| `amount` | `numeric(12,2)`, over zero | What the check holds for this bill. |
| `counted_at`, `payment_id` | `timestamptz`, `uuid` → `jobs_ledger_payments(id)`, `ON DELETE SET NULL` | For the count to write: when the line was counted and the payment it made. |
| `left_reason` | `text`, up to 300 | For the count to write: why it left the line held. |
| `created_at` | `timestamptz` | |

One line a bill a check (`held_check_lines_one_bill`).

## Who reads and who writes

- **A line is read by whoever reads its bill.** The policy `held_check_lines_select_bill_readers` asks whether the caller can read the line's row in `jobs_ledger_invoices`, and that read runs under the bill table's own rules for the caller. So today the office's four read every line, a primary reads the lines on the bills of their own jobs, and nobody else reads any. A later change to who reads a bill carries over with no change here.
- **A check is read by the office's four, and by whoever reads one of its lines** (`held_checks_select_office_and_line_readers`).
- **Write:** no insert, update or delete policy on either table, and `authenticated` is granted `SELECT` alone. The functions below are the only way in.
- The four fences are applied at the end: training mode writes nothing, a twin writes nothing here, an archived caller reads nothing.

## The functions

All three are `SECURITY DEFINER`, `search_path = public`, EXECUTE for `authenticated` and `service_role`, revoked from `anon`. Each is the office's four alone (`is_office_staff()`: dev, leader, assistant, controller), as Accounts Receivable's apply is. Each answers `{ ok, … }`, or `{ error }` with nothing written.

### `hold_check_for_bills(p_mercury_transaction_id uuid, p_lines jsonb, p_check jsonb DEFAULT NULL)`

- `p_lines` is `[{ "invoice_id", "amount" }]`, one a bill.
- **A check at the bank** names its bank row. Its number, amount, payer and days are the bank's, and none is typed. The row is locked first, as the apply locks it, so a hold and an apply take turns.
- **A check in the drawer** passes NULL for the bank row and `p_check`: `{ "amount", "check_number", "payer_name", "received_on" }`. It needs its amount and its number.
- **A deposit is refused** when it is not found, is not a check deposit, is not money in, was failed or cancelled by the bank, is marked as come back, is closed in Accounts Receivable, or already has a live hold.
- **A line is refused** when its bill is not found, is not sent and open (`status = 'billed'`), or the line is more than the bill has open. What a bill has open is its amount, less its payments, less what other live holds keep for it.
- **The lines may not come to more than the check has left**: the deposit, less what Accounts Receivable has applied from it. They may come to less.
- One line that does not fit refuses the whole hold.
- It writes the hold and its lines. A bill on Stripe may be held for, as the apply takes one.

### `let_held_check_go(p_held_check_id uuid, p_note text DEFAULT NULL)`

*Let it go.* Ends a live hold with who, when and an optional note. Pressed twice it answers `changed: false`. A line already counted keeps its payment: letting go takes nothing back.

### `pair_held_check(p_held_check_id uuid, p_mercury_transaction_id uuid)`

A live hold with no bank row takes the deposit that is this check. The deposit must pass the same refusals as a hold, be the check's amount to the cent, and have nothing applied from it. The hold takes the bank's number and days. Pressed twice it answers `changed: false`.

### `_held_check_deposit_refusal(p_mercury_transaction_id uuid, p_but_hold uuid DEFAULT NULL)`

The reason a bank row cannot take a hold, or NULL. Read by the two functions above. EXECUTE is revoked from `PUBLIC`, `anon` and `authenticated`.

## What is not here, and what that means

- **The count.** A trigger on `mercury_transactions`, a daily run and the payments it writes are the next migration. It touches the bank's table and writes money, so it is opened for Taunya and not armed by a session.
- **Accounts Receivable did not know a deposit is held until `20261204171800_held_check_accounts_receivable.sql` (v2.9351).** Until that file its list, its count and its apply read nothing here. Since it a deposit under a live hold leaves the list and the count, and the apply and the bill's own payment press refuse what a hold keeps. The screens that make a hold (v2.9350) merged after it.
- **A bill does not know it is held.** *Record payment*, the chase list, the statements, the customer's page and the lien lists read nothing here. Those are pieces 4 and 5.

## Bed

`npm run test:pg:held-check` (`scripts/pgtest-held-check.sh`, `supabase/tests/held_check/`): the whole schema, the migration applied a second time, then 64 checks in one transaction that rolls back. Who may press and who is refused. Every refusal of a deposit or a line, with nothing written. What a hold writes and what it leaves alone. One live hold a deposit. A bill's room shared between holds. Who reads a check and its lines. That nobody writes either table by hand or calls the helper. *Let it go* and the same press twice. A check in the drawer and the deposit it takes. That training mode writes nothing.

Docker is down on the office Mac, so the bed's first run on the real schema is CI's. Before that it ran on a stand-in rig on a local Postgres 15: stand-in tables with the bill table's read rule in short, the migration twice, then the same scenario, all 64 checks.

## Push

Nothing on `main` called a name this file creates at its push, so the push owed no client and no client owed the push. Additive: two tables, seven indexes, two policies and four functions. The only locks on tables that exist are the brief ones the foreign keys take on `mercury_transactions`, `jobs_ledger`, `jobs_ledger_invoices`, `jobs_ledger_payments` and `users`, under a 3 second timeout: a push that meets a busy table fails fast and is tried again.

To undo: drop the four functions, then `held_check_lines`, then `held_checks`. Nothing else was changed.

**Applied** on 2026-12-04 at 14:38 UTC from `main` at `bd3be31571`, by `scripts/db-push.sh`, right after the merge. The drift check read 1,560 of 1,560 after. Read back on prod: both tables with row security on, one read policy each beside the fences, `authenticated` granted `SELECT` alone, the three presses open to `authenticated` and shut to `anon`, the helper shut to both, and no row in either table. CI's whole-schema bed had passed before the merge, all 64 checks. The generated types and the dev seat's catalog follow in a `chore(types)` PR.
