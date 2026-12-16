# 20261211062600_photo_taken_at_from.sql (2026-12-11, v2.9707)

A photo's row says where its time came from ([v2.9707](../recent-features/v2.9707.md), punch list #496, call 496-A).

**Applied 2026-12-11 07:30 UTC** with `bash scripts/db-push.sh` from a checkout at `origin/main`, under the hand-off's push lock. `npm run check:migration-drift` read back *1604 local file(s), 1604 remote version(s), fully applied*.

## Why

`job_photo_notes` and `report_photos` each keep `taken_at`. The phone writes it from the picture's own record when the camera wrote one. When the picture carried none, as a screenshot or a forwarded picture does, the phone writes the moment the picture was added. The row kept the time and not which of the two it was. The line under a photo has to tell them apart, to say *Taken* for one and *Received* for the other.

## What it adds

- **`job_photo_notes.taken_at_from text`** and **`report_photos.taken_at_from text`**. `file` when the time is the picture's own. `upload` when the picture carried none and the time is when it reached the app. Empty on every row before this migration.
- **A check on each**, `job_photo_notes_taken_at_from_check` and `report_photos_taken_at_from_check`: empty, `file` or `upload`, and no third word.
- **A comment** on each column.

## Notes

- Nothing is written back onto the rows that are there. The app never knew where their time came from, and their line says so in its own words.
- The phone writes the column at the send, with the row, under the policies the row already has.
- No new table, so no fence calls. Each `ALTER TABLE` adds one nullable column with no default, which rewrites no row.
- Nothing writes or reads the column yet. The send and the line come in their own PR after the push and the types.
- The `uploaded_photos` view does not carry the column. The filter on Documents → Photos needs it there, and that is a later migration of the card.
- The bed `supabase/tests/painted_maps/95_spot_ground.sql`, which already writes both photo tables, holds it (`npm run test:pg:painted-maps`), and the bed's script applies this migration a second time.

## Rollback

`ALTER TABLE public.job_photo_notes DROP COLUMN taken_at_from;` and the same on `report_photos`. Each check goes with its column.
