SET lock_timeout = '3s';

-- Lien desk (punch list #477): the office's override on a lien release, held to its three boxes by the database.
--
-- Since v2.8742 one trigger on job_lien_filings refuses three writes from anyone but a leader, a controller or a dev
-- (20261127164654_lien_early_on_check_three_roles.sql): a release_of_record row that gains
-- releasedBeforeClearedReason, one that gains releasedUnpaidReason, and any change to fields.fundsConfirmed.
--
-- The owner's words of 2026-12-02 change the second. "the office should still be able to override and release a
-- lien", the override "can cover anything but there should be a prompt telling the user to wait until things land
-- unless there is a legal situation and then that person should make a note and give a reason on the button press
-- to be saved with the job". And the prompt's condition: "checkboxes in it forcing the person overriding it to mark
-- that they know once released there is no way to re-lien and all legal rights are lost AND that they should check
-- to make sure the money actually cleared the acccount ... AND that everyone in their chain of command ... all
-- agree". The office is a dev, a leader, an assistant and a controller (is_office_staff).
--
-- So a release with money still open (releasedUnpaidReason) is now taken from the whole office, on one condition:
-- the row is new and carries the prompt's record, fields.releaseOverride, whole:
--
--   by       the caller's own id
--   boxes    { noReLien, fundsCleared, chainAgrees }, each true
--   reason   words, and the same words as releasedUnpaidReason
--   note     words
--
-- A leader, a controller and a dev pass as before, with or without the record. The screen asks them for it too.
--
-- What does not change:
--
--   * A release before its check clears (releasedBeforeClearedReason) stays with the three. Nobody can truthfully
--     tick "the money cleared" on a check that has not, so the boxes are no way round the wait on a check (the
--     owner, 2026-12-02 and 2026-12-03).
--   * fields.fundsConfirmed stays with the three.
--
-- What is added: fields.releaseOverride is the job's record of who overrode and why. A signed-in caller who is not
-- one of the three cannot write it on any row but a new release that passes the rule above, and cannot change it or
-- take it off afterwards.
--
-- The database still reads no bank row and no bill. It cannot tell an early release from an ordinary one: it makes
-- sure the things the screen writes when a release goes early cannot be written without the record.
--
-- What the push leaves on prod: the one function, replaced. The trigger is the one already there and is not
-- touched, so no lock is taken on the table. No table, column, row, policy or grant is made or changed. Safe to run
-- twice.

CREATE OR REPLACE FUNCTION public.job_lien_filings_early_on_check_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  o jsonb;
  whole boolean;
BEGIN
  -- No sign-in (the service role, an edge function, postgres): allow. Edge functions gate in code.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  -- A leader, a dev or a controller may do all of it.
  IF public.is_master_or_dev() OR public.is_controller() THEN
    RETURN NEW;
  END IF;

  IF NEW.kind = 'release_of_record' AND (NEW.fields ? 'releasedBeforeClearedReason')
     AND (TG_OP = 'INSERT' OR (OLD.fields -> 'releasedBeforeClearedReason') IS DISTINCT FROM (NEW.fields -> 'releasedBeforeClearedReason')) THEN
    RAISE EXCEPTION 'Only a leader, a controller or a dev can release a lien before its check clears.' USING ERRCODE = '42501';
  END IF;

  -- The prompt's record, whole: the caller's own, every box ticked, a reason and a note in words.
  o := NEW.fields -> 'releaseOverride';
  -- Every test is folded to false when it reads NULL: a box left out of the record reads NULL, and a NULL here
  -- would slip past the refusals below, since IF takes NULL as not true.
  whole := coalesce(
    o IS NOT NULL
    AND jsonb_typeof(o) = 'object'
    AND (o ->> 'by') = auth.uid()::text
    AND jsonb_typeof(o -> 'boxes') = 'object'
    AND (o -> 'boxes' -> 'noReLien') = 'true'::jsonb
    AND (o -> 'boxes' -> 'fundsCleared') = 'true'::jsonb
    AND (o -> 'boxes' -> 'chainAgrees') = 'true'::jsonb
    AND btrim(coalesce(o ->> 'reason', '')) <> ''
    AND btrim(coalesce(o ->> 'note', '')) <> '',
    false);

  IF NEW.kind = 'release_of_record' AND (NEW.fields ? 'releasedUnpaidReason')
     AND (TG_OP = 'INSERT' OR (OLD.fields -> 'releasedUnpaidReason') IS DISTINCT FROM (NEW.fields -> 'releasedUnpaidReason')) THEN
    IF NOT coalesce(
      TG_OP = 'INSERT'
      AND public.is_office_staff()
      AND whole
      AND (o ->> 'reason') = (NEW.fields ->> 'releasedUnpaidReason'),
      false) THEN
      RAISE EXCEPTION 'A lien is released with money still open only by the office, with all three boxes ticked, a reason and a note.' USING ERRCODE = '42501';
    END IF;
  END IF;

  -- The record itself: written once, on a new release that goes with money still open, and never changed after.
  IF TG_OP = 'INSERT' AND (NEW.fields ? 'releaseOverride')
     AND NOT coalesce(NEW.kind = 'release_of_record' AND (NEW.fields ? 'releasedUnpaidReason') AND public.is_office_staff() AND whole, false) THEN
    RAISE EXCEPTION 'An override is kept only on a release the office made with all three boxes ticked, a reason and a note.' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND (OLD.fields -> 'releaseOverride') IS DISTINCT FROM (NEW.fields -> 'releaseOverride') THEN
    RAISE EXCEPTION 'Only a leader, a controller or a dev can change what an override kept.' USING ERRCODE = '42501';
  END IF;

  IF (TG_OP = 'INSERT' AND (NEW.fields ? 'fundsConfirmed'))
     OR (TG_OP = 'UPDATE' AND (OLD.fields -> 'fundsConfirmed') IS DISTINCT FROM (NEW.fields -> 'fundsConfirmed')) THEN
    RAISE EXCEPTION 'Only a leader, a controller or a dev can say the bank confirmed the funds, or take that back.' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END
$fn$;

COMMENT ON FUNCTION public.job_lien_filings_early_on_check_guard() IS
  'Lien desk (v2.8742, punch list #437 call 4; the office''s override, punch list #477): only a leader (master_technician), a controller or a dev may write a release_of_record row''s releasedBeforeClearedReason or change fields.fundsConfirmed. A release with money still open (releasedUnpaidReason) is taken from the whole office on a new row that carries fields.releaseOverride whole: the caller''s own id, three boxes true, a reason equal to releasedUnpaidReason and a note. Nobody else writes or changes fields.releaseOverride. A caller with no sign-in passes.';

REVOKE ALL ON FUNCTION public.job_lien_filings_early_on_check_guard() FROM PUBLIC, anon, authenticated;
