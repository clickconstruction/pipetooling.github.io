# 20261211203542_change_order_note_no_price.sql (2026-12-11, v2.9715)

The note a change order leaves on its job carries no amount ([v2.9715](../recent-features/v2.9715.md), finding 1081 of punch list #494).

## Why

`apply_estimate_to_job` leaves one note on the job's thread when the office puts a signed estimate or change order on it. The note read *Change order #52 applied: +$2,450.00 — <what changed>*. A helper or a subcontractor on the job's crew reads that thread (`jobs_ledger_thread_notes_select`, the field branch through `helper_on_job`), so the price of the change reached a teammate in stored words. A teammate reads no money.

## What it changes

- **`apply_estimate_to_job(uuid, uuid, jsonb)`** restated from `20261208213000_change_order_lines.sql`, the newest file that held it. One change: the note reads *Change order #52 applied — <what changed>*, with no amount. The variable that held the amount's words is gone with it. Its checks, the lines it copies with their source, its net, the job's revenue and its answer are as they were. The body was written by a script that takes the old text and makes that replacement, and a diff of the two shows the declaration, the comment and the note's three lines and nothing else.
- **Its comment** names the new words.
- **The stored notes lose their amount.** One `UPDATE` rewrites every note that starts in the function's own shape, *Change order #N applied: +$…* or *Estimate #N applied: -$…*, and cuts the colon and the amount out. What follows the amount stays.

## What a reader should know

- **A note a person typed is not touched.** The shape is anchored at the note's first character and asks for the paper's name, its number, *applied*, a sign and a dollar amount with two decimals. A sentence that quotes the old words further in keeps them.
- **The amount is not lost.** It is on the paper itself and in the job's total, which the crew cannot open.
- **A later file that restates `apply_estimate_to_job` must start from this one**, or the amount comes back. The bed below names the newest file called `*_change_order_note_no_price.sql`.
- **Two older beds still re-apply an older text of the function** (`change-order-lines`, `primary-money-verbs`). Each tests its own rule on that text and neither reads the note.
- No policy changes. Who reads a job's notes is as it was.

## Safety

`SET lock_timeout = '3s'`. `CREATE OR REPLACE` keeps the function's grants. The `UPDATE` reaches only the notes of that shape, which were four on the day it was written, and fires the note count's trigger once for each. A second run finds none. No table is created, so the four fence calls are not needed.

## Order of deploy

The migration can go before or after the client. No client reads the amount out of the note, and this PR's client change is a guide's words. Until the push, a new note still carries its amount.

## Tested

`npm run test:pg:change-order-note-no-price` (`supabase/tests/change_order_note_no_price/`, in `scripts/sql-beds.txt`). One transaction that rolls back. `10_before.sql` stores six notes: three in the old words, one a person typed with a dollar sign, one that quotes the old words mid-sentence, one already in the new words. The migration then runs a second time, over them. `20_scenario.sql` holds what is left:

- the three old notes lost their amounts and the other three are as they were;
- the press, as an assistant, leaves *Change order #N applied — <what changed>*, or the title when the paper says no more, or the paper's name alone;
- the job's total still moves by each paper;
- a helper on the crew reads every note of the job, and the only dollar signs among them are the two a person typed;
- the helper reads nothing of a job they are not on.

The `UPDATE` was also run twice on sample notes in a scratch PostgreSQL 15 on the Mac this was written on. Docker was off there, so the bed's first run was CI's.
