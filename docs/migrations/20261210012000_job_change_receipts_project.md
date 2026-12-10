# 20261210012000_job_change_receipts_project.sql (2026-12-09, v2.9638)

A change's receipt may name a GC project and no job ([v2.9638](../recent-features/v2.9638.md), punch list #494).

## Why

A change on a GC project is told to the project's own people: its superintendents, its project manager and the person who asked an RFI. They are on no job. A receipt's row hung on a job, so it had nowhere to go.

## What it changes

- **`job_change_receipts.job_id` may be empty.** Every row written before this names a job and keeps it.
- **`job_change_receipts.project_id`**: the GC project the change is on (`projects.id`, `ON DELETE CASCADE`). Empty on a row that names a job.
- **`job_change_receipts_job_or_project`**: a row names a job or a project.
- **`job_change_receipts_project_idx`**: the rows of one project, newest first.
- **`job_papers_fence` restated in place** (`ALTER POLICY`): it passes a row with no job. Before, an empty `job_id` read as unknown against the list of shut jobs, which a restrictive policy refuses. No paper is owed to a project.

## What a reader should know

- **A row with no job is a project's.** The sender's door reads `job_id` alone to tell them apart, so it runs before and after this push.
- **The table's other rules are unchanged.** One row for a change and a person. A person reads their own rows and the office reads every row. **I saw it** is the one write a signed-in person has.
- **Safe for the client already live.** Its reader leaves out a row with no job, and no such row is written until the sender deploys after this push.

## Locks

`ALTER TABLE` on `job_change_receipts`, a small table in use since 2026-12-09, and a brief lock on `projects` for the new foreign key. `lock_timeout` is 3 seconds, so a busy moment fails fast.
