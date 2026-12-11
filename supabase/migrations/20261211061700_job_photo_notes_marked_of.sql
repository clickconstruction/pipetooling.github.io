SET lock_timeout = '3s';

-- A marked copy names the photo it was drawn on (draw on a photo, punch list #497, PR 1).
--
-- A person draws on a job photo with a finger and keeps the drawing. The photo as taken is never changed: the
-- drawing is flattened onto a copy, and the copy is a second row of job_photo_notes (20261102171500) with its own
-- bytes in the job-photo-notes bucket. This column is the tie from that copy to its original, so the copy can say
-- "marked" and offer "See it as taken".
--
--   * marked_of is empty on a photo as taken, which is every row before this migration, and names the original's
--     row on a marked copy.
--   * A row is never its own original.
--   * The key has no ON DELETE action, so a photo cannot be deleted from under its marked copy: the copy would
--     have nothing to show as taken. A delete that takes both in one statement passes, since the key is checked
--     when the statement ends. That is how the app lets go of an unadded photo with its copy, and how a job's
--     photos go when the job is deleted (job_id cascades over both rows in one statement).
--
-- The copy's time and place are the original's, written by the phone that drew it: a drawing is never a new proof
-- (punch list #496). The copy's by_user_id and by_name are the person who drew, which is what the insert policy
-- already asks of any row (by_user_id = auth.uid()).
--
-- The photo-save sweep reads none of this. It files the copy as it files any added job photo, named by its day, its
-- by_name and its caption, and the phone writes the caption as the original's with "marked" at its end.
--
-- No table is made, so the four fence calls are not needed: the table's policies, the filing trigger
-- (20261209220000) and the fences already on it cover the new column. A second run changes nothing.

ALTER TABLE public.job_photo_notes
  ADD COLUMN IF NOT EXISTS marked_of uuid REFERENCES public.job_photo_notes(id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.job_photo_notes'::regclass AND conname = 'job_photo_notes_marked_of_not_itself'
  ) THEN
    ALTER TABLE public.job_photo_notes
      ADD CONSTRAINT job_photo_notes_marked_of_not_itself CHECK (marked_of IS NULL OR marked_of <> id);
  END IF;
END $$;

-- The copies of a photo, for "See it marked" from the original and for the key's own check on a delete.
CREATE INDEX IF NOT EXISTS job_photo_notes_marked_of_idx ON public.job_photo_notes (marked_of) WHERE marked_of IS NOT NULL;

COMMENT ON COLUMN public.job_photo_notes.marked_of IS
  'A marked copy (punch list #497): the job_photo_notes row of the photo this copy was drawn on. Empty on a photo as taken. A photo cannot be deleted while a marked copy names it, unless the same statement deletes both.';
