# 20261209220000_job_photo_notes_filed_by_server.sql (2026-12-09, v2.9623)

A job photo's filing is the server's to write ([v2.9623](../recent-features/v2.9623.md), the photo link of punch list #501).

## Why

`job_photo_notes` keeps where a photo's bytes are: `storage_path`, where the phone put the shot in the `job-photo-notes` bucket, and `drive_file_id` with `filed_at`, which the photo-save sweep writes once the shot is filed in the job's Drive folder. The Job photos window reads all three and writes none of them after the shot is sent. This migration says in the table what the app already does.

## What it adds

One trigger, `job_photo_notes_hold_filing`, before insert or update, for each row, with its function of the same name.

- **A call with no sign-in writes freely.** That is the sweep (the service role key), a migration and a cron job: `auth.uid()` is null and the key is the service role's or there is none.
- **A signed-in caller's new row** starts with no `drive_file_id` and no `filed_at`, whatever the call carries. Its `storage_path` is nothing, or its own place, `<job_id>/<photo id>.<ext>`, as `jobPhotoNotePath` writes it. Another path is refused with a check violation and plain words.
- **A signed-in caller's change** keeps `drive_file_id`, `filed_at` and `storage_path` as they were. The rest of the change lands: the words, the stage, the caption, the Add press, the job on a combine.

A function that runs for a signed-in person (a combine, a dev seat write) carries their sign-in and takes the signed-in branch. A row moved to another job keeps its first path, which is why the path is checked once, when the row is made.

No table is made, so no fence call. No policy and no grant changes.

## What a reader should know

- **The app's resend of a shot** (an upsert on the shot's id) names the same path again, and the filing a sweep already wrote stays.
- **A change that names one of the three columns is not refused.** It lands without them, so a caller that sends a whole row back is not broken.
- **Safe to run twice.** `CREATE OR REPLACE`, and the trigger is dropped and made again.

## Which way the push is safe

Either. The live client writes none of the three columns after it sends a shot, and the sweep writes with the service role. The `photo-share` deploy of v2.9623 does not lean on the trigger.

## Bed

`npm run test:pg:job-photo-notes-filed-by-server` (`supabase/tests/job_photo_notes_filed_by_server/20_scenario.sql`), in `scripts/sql-beds.txt`.
