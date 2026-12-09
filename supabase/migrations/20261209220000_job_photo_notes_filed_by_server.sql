SET lock_timeout = '3s';

-- A job photo's filing is the server's to write (the photo link, punch list #501).
--
-- job_photo_notes (20261102171500) keeps two things about where a photo's bytes are: storage_path, where the phone
-- put the shot in the job-photo-notes bucket, and drive_file_id with filed_at, which the photo-save sweep writes once
-- it has filed the shot in the job's Drive folder. The Job photos window reads them and writes neither after the shot
-- is sent. This migration says so in the table itself, with one trigger:
--
--   * drive_file_id and filed_at are written by the server alone (the sweep, with the service role). A signed-in
--     caller's new row starts with neither, and a signed-in caller's change keeps both as they were.
--   * storage_path is the shot's own place, <job_id>/<photo id>.<ext>, as the phone names it (jobPhotoNotePath). A
--     signed-in caller's new row with another path is refused, and a signed-in caller's change keeps the path as it
--     was. A row moved to another job (a combine) keeps its path, which is why the place is checked once, when the
--     row is made.
--
-- "The server" is a call with no sign-in: the service role key, a migration, a cron job. Every call a person makes,
-- and every function that runs for one, carries their sign-in and takes the signed-in branch.
--
-- No table is made, so the four fence calls are not needed. A second run changes nothing: CREATE OR REPLACE, and the
-- trigger is dropped and made again.

CREATE OR REPLACE FUNCTION public.job_photo_notes_hold_filing()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- The sweep, a migration and the database's own jobs carry no sign-in: they write freely.
  IF auth.uid() IS NULL AND coalesce(auth.role(), 'service_role') = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.drive_file_id := NULL;
    NEW.filed_at := NULL;
    IF NEW.storage_path IS NOT NULL
       AND NEW.storage_path !~ ('^' || NEW.job_id::text || '/' || NEW.id::text || '[.][a-z0-9]{1,5}$') THEN
      RAISE EXCEPTION 'A job photo waits in the bucket at its own place, <job>/<photo>.jpg.' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  NEW.drive_file_id := OLD.drive_file_id;
  NEW.filed_at := OLD.filed_at;
  NEW.storage_path := OLD.storage_path;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.job_photo_notes_hold_filing() IS
  'A job photo''s filing is the server''s: for a signed-in caller a new row starts with no drive_file_id and no filed_at and its storage_path is <job_id>/<photo id>.<ext> or nothing, and a change keeps all three as they were. A call with no sign-in (the photo-save sweep, a migration, a cron job) writes freely.';

DROP TRIGGER IF EXISTS job_photo_notes_hold_filing ON public.job_photo_notes;
CREATE TRIGGER job_photo_notes_hold_filing
  BEFORE INSERT OR UPDATE ON public.job_photo_notes
  FOR EACH ROW EXECUTE FUNCTION public.job_photo_notes_hold_filing();
