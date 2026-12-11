# 20261211061700_job_photo_notes_marked_of.sql (2026-12-11, v2.9706)

A marked copy names the photo it was drawn on ([v2.9706](../recent-features/v2.9706.md), punch list #497, PR 1's column).

**Applied 2026-12-11 07:30 UTC** with `bash scripts/db-push.sh` from a checkout at `origin/main`, under the hand-off's push lock. `npm run check:migration-drift` read back *1604 local file(s), 1604 remote version(s), fully applied*.

## Why

Card #497 lets a finger draw on a job photo. The photo as taken is never changed. The drawing is flattened onto a copy, and the copy is a second row of `job_photo_notes` with its own bytes. The copy has to know its original, so it can say *marked* and offer **See it as taken**. Nothing on the row said so.

## What it adds

- **`job_photo_notes.marked_of uuid`**, a key to `job_photo_notes(id)`. Empty on a photo as taken, which is every row before this migration. On a marked copy it names the original's row.
- **A check, `job_photo_notes_marked_of_not_itself`**: a row is never its own original.
- **An index on `marked_of`** where it is set, for the copies of a photo and for the key's own check on a delete.
- **A comment** on the column.

## Notes

- The key has no `ON DELETE` action. A photo cannot be deleted from under its marked copy. A delete that takes both in one statement passes, since the key is checked when the statement ends. That is how the app lets go of an unadded photo with its copy, and how a job's photos go when the job is deleted.
- The copy's time and place are the original's, written by the phone that drew it. A drawing is never a new proof (punch list #496). The copy's `by_user_id` and `by_name` are the person who drew, which the insert policy already asks of any row.
- The `photo-save` sweep reads none of this. It files a copy as it files any added job photo, named by its day, its `by_name` and its caption. The phone writes the caption as the original's with *marked* at its end. No function changes and no deploy.
- No new table, so no fence calls. The table's policies, its filing trigger (`20261209220000`) and its fences cover the new column.
- Nothing writes the column yet. The drawing screen comes in its own PR after the push and the types.
- The bed `supabase/tests/job_photo_notes_filed_by_server/20_scenario.sql` holds it in section 8, and the bed's script applies this migration a second time (`npm run test:pg:job-photo-notes-filed-by-server`).

## Rollback

`ALTER TABLE public.job_photo_notes DROP COLUMN marked_of;` drops the key, the check and the index with it. Marked copies already kept stay as ordinary job photos.
