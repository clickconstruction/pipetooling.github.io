# Job issue history

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

The job UUID identifies the case before its first entry.
The job_issue_entries table stores office-only entries with a server timestamp, author, kind, body, sequential reading order and request UUID.
The client can supply only the request UUID, job, kind and body.
Repeated submissions with the same ID ignore the duplicate and verify the saved content.
The authenticated role has no update or delete grant.
Both policies require is_office_staff() and can_read_job_activity(job_id, true).
An ordinary hard delete of a job with saved history is restricted.
The job combine moves the source history to the surviving job inside the existing transaction.
The migration fails safely if the expected job-note move has changed.
Run supabase/tests/job_issue_history/00_schema.sql in a disposable database, the migration twice and 20_scenarios.sql for simulated access, retry and combine checks.
The fixture supplies stand-ins for app gates and global fences.
After merge, apply the migration before deploying the client, then regenerate both schema type copies.
