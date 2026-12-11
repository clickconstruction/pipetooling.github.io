SET lock_timeout = '3s';

-- A photo's row says where its time came from (a photo says when and where it was taken, punch list #496, call
-- 496-A).
--
-- job_photo_notes (20261102171500) and report_photos (20261029220000) each keep taken_at. The phone writes it from
-- the picture's own record when the camera wrote one, and from the moment the picture was added when it carried
-- none: a screenshot, a forwarded picture. The row kept the time and not which of the two it was, so a camera shot
-- sent at once and a screenshot read the same. The line under a photo (photoFacts.ts, v2.9703) has to tell them
-- apart to say "Taken" for one and "Received" for the other.
--
--   * taken_at_from is 'file' when the time is the picture's own, and 'upload' when the picture carried none and
--     the time is when it reached the app.
--   * It is empty on every row before this migration. Nothing is written back onto them: the app never knew, and
--     their line says so.
--   * The phone writes it at the send, with the row, under the policies the row already has.
--
-- No table is made, so the four fence calls are not needed. Each ALTER TABLE adds one nullable column with no
-- default, which rewrites no row. A second run changes nothing.

ALTER TABLE public.job_photo_notes ADD COLUMN IF NOT EXISTS taken_at_from text;
ALTER TABLE public.report_photos ADD COLUMN IF NOT EXISTS taken_at_from text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.job_photo_notes'::regclass AND conname = 'job_photo_notes_taken_at_from_check') THEN
    ALTER TABLE public.job_photo_notes ADD CONSTRAINT job_photo_notes_taken_at_from_check CHECK (taken_at_from IS NULL OR taken_at_from IN ('file', 'upload'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.report_photos'::regclass AND conname = 'report_photos_taken_at_from_check') THEN
    ALTER TABLE public.report_photos ADD CONSTRAINT report_photos_taken_at_from_check CHECK (taken_at_from IS NULL OR taken_at_from IN ('file', 'upload'));
  END IF;
END $$;

COMMENT ON COLUMN public.job_photo_notes.taken_at_from IS
  'Where taken_at came from (punch list #496): file when it is the picture''s own time, upload when the picture carried none and it is when the picture reached the app. Empty on a row from before the column.';
COMMENT ON COLUMN public.report_photos.taken_at_from IS
  'Where taken_at came from (punch list #496): file when it is the picture''s own time, upload when the picture carried none and it is when the picture reached the app. Empty on a row from before the column.';
