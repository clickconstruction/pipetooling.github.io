# 20261209223000_gc_company_change_receipts.sql (2026-12-09, v2.9628)

A trade company's receipt of a change on a job ([v2.9628](../recent-features/v2.9628.md), punch list #494, PR 5).

## Why

A change on a job reaches two kinds of people. Our own crew holds a phone and has `job_change_receipts`, where each row is a person's. A trade company signs in nowhere, so that table cannot say a company was told. The owner's pick of 2026-12-08: **Tell the trades** also sends a signed change order and an answered question, and the trade's portal holds each under *Changed since you last opened* until the company presses **We saw it**. Both need one row for each company a change was sent to.

## What it adds

- **`gc_company_change_receipts`**: one row for a change and a company.
  - `project_id` is the GC job. `company_id` is the trade company.
  - `change_kind` is `change_order_signed` or `rfi_answered`. `change_id` is the id of the change order (`gc_change_orders`) or of the RFI (`gc_rfis`). It has no foreign key, since one column names two tables.
  - `told_on` is the day Tell the trades sent it, `told_by` who pressed, and `email_send_log_id` the email it went in.
  - `seen_at` is when the company pressed **We saw it**. Null until then.
  - One row for a change and a company (`gc_company_change_receipts_once`).
- **`gc_record_change_tells(project, company, email log id, tells)`**: the office's record after the email went. `tells` is an array of `{ kind, changeId }`. It returns how many rows it added.
- **`gc_trade_saw_change(company, receipt)`**: **We saw it**, from the company's portal.

## What a reader should know

- **A moved date is not here.** It keeps its own record (`gc_schedule_move_tells`) and its own answer (`gc_schedule_move_answers`), where the company says the dates work or asks for another day.
- **The record is made after the send**, as the schedule's tells are. A row already there stays, so a press again after a send that went but was not recorded records it once.
- **A tell is refused whole** when one change in it does not stand: a change order that is not signed and sent to that company as a change to its statement of work, an RFI that is not answered, or a change on another job.
- **The verb runs as its caller.** It reads the change order and the RFI under the caller's own policies. Building's records are a dev's while they are built, so today only a dev finds a change to tell.
- **We saw it stamps once.** The first press stands, and a company presses only on its own row. Its refusals are the portal's keys, `notFound` and `notYours`.
- **A receipt is a record.** A signed-in person has no UPDATE and no DELETE on the table.
- **A deleted job or company takes its rows with it** (`ON DELETE CASCADE` on both). A deleted RFI leaves its rows, which name it by id alone.
- **Who reads and writes it.** The trade's portal reads it since v2.9635 and the GC desk since v2.9636. **Tell the trades** writes it since v2.9643, through `gc_record_change_tells`.

## Who may read and write

- **Read and add**: the schedule's team for that job (`gc_on_schedule_team`), which is the GC office and the job's project manager, since Tell the trades is the schedule's press.
- **We saw it**: the service role alone, through the portal's function once it has turned a link into its company.
- **Edit, delete**: nobody signed in.
- `anon` has no grant. The four fences apply: a training account and a digital twin record nothing, and an archived caller reads nothing.

## Checks

`npm run test:pg:gc-building` (`supabase/tests/gc_building/95_change_receipts.sql`). The migration is one of Building's presses in `scripts/pgtest-gc-building.sh`, so the bed applies it a second time. `src/lib/gc/doors.test.ts` holds the table to the schedule's door and to no table-wide write.

## Push

Pushed 2026-12-09 at 23:03 UTC with `bash scripts/db-push.sh`, after #11210 merged at 23:03 UTC. `npm run check:migration-drift` then read 1588 local files and 1588 remote versions, fully applied. Nothing on the live client reads the table, so the push waited on nothing and nothing waited on it.
