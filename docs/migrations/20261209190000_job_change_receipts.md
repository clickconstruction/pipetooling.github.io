# 20261209190000_job_change_receipts.sql (2026-12-09, v2.9604)

The receipt of a change on a job ([v2.9604](../recent-features/v2.9604.md), punch list #494, PR 3).

## Why

A change on a job pushes the job's people. Without a receipt the app could say it sent a change and never that it reached anyone. The owner's picks of 2026-12-08: a change is held at the top of the job's thread until the person presses **I saw it**, and the office reads one line that says who was told and who has seen it. Both need one row for each person a change was for.

## What it adds

- **`job_change_receipts`**: one row for each person a change on a job was for.
  - `job_id` is the job. `change_kind` is `change_order_signed`, `rfi_answered` or `day_moved`. `change_id` is the id of the record that changed, as text.
  - `user_id` is the person. `title` and `body` are the words that person was told, as the push said them.
  - `told_at` is when. `push` is what became of the push: `sent`, `held` for the person's hours, `no_device`, or `papers_owed` for a person left out because they still owe the job a paper.
  - `seen_at` is when the person pressed **I saw it**. Null until then.
  - One row for a change and a person (`job_change_receipts_once_a_person`).
- **`job_change_receipts_stamp_seen`**: a trigger that stamps **I saw it** with the database's own time and keeps the first press.

## What a reader should know

- **The sender writes the rows** with the service role, with `ON CONFLICT DO NOTHING`. A second run of the same change adds nothing and takes no press back.
- **The words are kept on the row.** A helper cannot read a change order, so their line is the words their own push said.
- **I saw it is an UPDATE of `seen_at`** on the person's own row. A signed-in caller can write no other column. The trigger sets the time, so a caller cannot choose it, and a second press or a null changes nothing.
- **A row waits behind a paper.** The table carries `job_papers_fence`, the short fence of the job's thread. A person who still owes the job a paper reads none of that job's rows until they sign. Their row is kept with `push = 'papers_owed'`, so the change is on the job for them once it opens.
- **A deleted job or account takes its rows with it** (`ON DELETE CASCADE` on both).
- **The sender writes it since v2.9609** (`_shared/jobChangeNotify.ts`). No screen reads it yet.

## Who may read and write

- **Read**: a person reads their own rows. The office and the estimators read every row (`is_office_or_estimator`).
- **I saw it**: a person, on their own row.
- **Insert, delete, every other column**: the service role alone.
- `anon` has no grant. The four fences apply: a training account and a digital twin press nothing, and an archived caller reads nothing.

## Checks

`npm run test:pg:job-change-receipts` (`supabase/tests/job_change_receipts/20_scenario.sql`, in `scripts/sql-beds.txt`). The papers lock's bed (`job_papers_lock`) now counts nine fenced tables.

## Push

Pushed 2026-12-09 at 19:26 UTC with `bash scripts/db-push.sh`, after #11184 merged at 19:25 UTC. `npm run check:migration-drift` then read 1585 local files and 1585 remote versions, fully applied. Nothing on the live client reads the table, so the push waited on nothing and nothing waited on it.
