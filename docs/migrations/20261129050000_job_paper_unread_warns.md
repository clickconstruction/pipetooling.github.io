# 20261129050000_job_paper_unread_warns.sql (2026-11-29, v2.8844)

A paper no attorney has read is warned about, never refused (punch lists #389 and #439). One function restated, no table, no fence call.

**Applied** to prod on 2026-11-29 at 09:58 UTC with `bash scripts/db-push.sh`, after #10219 merged, in one push with `20261129052000` and `20261129054500`, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,531 versions applied against 1,531 files on `origin/main` at 15:41 UTC that day, this version among them (read in the docs pass after #10223).

**Whose word.** Asked on 2026-11-29 *Should we lift the single-job rule too?*, the owner said: "yes lift it, replace with a warning". The warning is the client's, v2.8842, and is on `main` before this is pushed.

## What it does

`job_paper_read_problem(p_job_id uuid, p_paper_id uuid) RETURNS text` is restated without its last answer. It is the one place the read-revision rule lived (`20261120163000_settings_on_the_job.sql`).

- **Gone:** *… has not been read by an attorney as it reads today. Until it is, only a ZZ Test job takes it.* That answer held a job that is not a ZZ Test job to the revision an attorney read.
- **Stands:** *That paper is not in the Contract Book.* and *… has no clause yet. Write it in Contracts and clauses first.*
- The job is no longer read. `p_job_id` stays in the signature, so no caller is restated.

Its callers are untouched and now pass an unread revision: `job_paper_settings_check` (where a paper is required and where its settings change) and the read of a job's paper (where it is read or signed). `job_is_zz_test` stays; nothing here asks it.

`SECURITY DEFINER`, the same settings, the same comment's home, and the same `REVOKE` from `PUBLIC`, `anon` and `authenticated`. `CREATE OR REPLACE` on a function takes no lock on a table. A second run changes nothing.

## Order

Either order is safe. The client that warns (v2.8842) is on `main` first: until this is pushed, a real job's press is answered by the old sentence in the page's error line. An older client against this migration still holds its own press on a real job, which is only stricter.

## Before the push

Read on prod that `job_paper_read_problem` is the ground's: one definition, from `20261120163000`. No later migration restates it.

## The bed

`job-paper-settings` (`npm run test:pg:job-paper-settings`, `supabase/tests/job_paper_settings/`) is brought true: a job that is not a ZZ Test job takes a paper nobody has read, reads it at a revision no attorney has read, and changes its settings. Three refusals became these, and one, a signature refused for the read, is dropped. The script applies this file last, after the two it re-applies, as prod has them.

## Verify

After the push, on a ZZ Test built paper at an unread revision and a job whose name does not start with ZZ: none to hand on prod today, since the library holds no paper built from settings. With one: **Add a paper**, pick it, set its settings, press **Require this paper**. The job takes it, and the page shows the amber line.
