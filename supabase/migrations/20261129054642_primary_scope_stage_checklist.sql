SET lock_timeout = '3s';

-- v2.8881 — The stage checklist is fenced for a primary, and the field report keeps its photo answer (punch list
-- #400, the stage checklist fence; docs/migrations/20261129054642_primary_scope_stage_checklist.md).
--
-- PR 3 of the train (20261119102000_primary_scope_job_photos.sql) held a primary to the photo notes, the first looks
-- and the crew's position of the jobs they have a claim on, and left the stage checklist open on purpose. Its gate,
-- can_report_stage_progress(job), says yes to a primary on any job, and it must: a primary writes a field report on
-- any job, and the report's photo checklist reads the job's skips and the live answer row before it writes one. A
-- read fence there broke that form on a job that is not theirs. So a primary on no job read every job's checklist
-- answers, its skips, its filed records and their photos. The owner's call was answered on 2026-11-25: fence it.
--
--   1. report_checklist_skipped(job): which stage and question pairs are skipped on a job, and nothing more. The
--      report's chips ask it, so a skipped question is still not offered where the skips are fenced.
--   2. report_photo_answers_question(...): the one write the report makes on the checklist, a report photo onto the
--      answer row for a stage and question. It finds the live row or makes it, and sets the photo, as the client did
--      with three statements. It hands back the row's id and nothing of what others answered.
--   3. Three fences, in the words PR 3 used for job_photo_notes:
--        NOT is_primary() OR <their own row> OR primary_can_read_job_reports(job) OR helper_on_job(job)
--      on stage_checklist_answers (their own: answered_by), stage_checklist_skips (skipped_by) and
--      stage_checklist_records (filed_by). RESTRICTIVE FOR ALL, so they narrow and never open.
--   4. The stage-checklist-photos bucket's read policy (20261029210000), dropped and made again with the same
--      clause. The owner of an object is their own upload. Its insert policy stays as it is.
--
-- Both functions stand behind can_report_stage_progress, the report's own write gate, so no one reports where they
-- could not before. A definer passes the read-only blocks, the twin fence and the archived seal, so the write says
-- each before it writes. stage_checklist_templates is not fenced: the questions are the company's, read by all.
-- list_job_stage_progress and record_stage_progress stay open: the report form needs them on any job.
--
-- No table is made, so there is no fence applier to call. Idempotent: CREATE OR REPLACE and DROP POLICY IF EXISTS +
-- CREATE. The client asks each function first and falls back to its old statements while the function is missing, so
-- it is safe on either side of this push.

-- ---------- 1. Which questions are skipped on a job: the report's chips ----------

CREATE OR REPLACE FUNCTION public.report_checklist_skipped(p_job_id uuid)
RETURNS TABLE (fixture_id uuid, question_id uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.fixture_id, s.question_id
  FROM public.stage_checklist_skips s
  WHERE s.job_id = p_job_id
    AND s.put_back_at IS NULL
    AND (SELECT public.can_report_stage_progress(p_job_id))
    AND NOT (SELECT public.caller_is_archived())
$$;

COMMENT ON FUNCTION public.report_checklist_skipped(uuid) IS
  'Punch list #400, the stage checklist fence (v2.8881): the stage and question pairs skipped on a job, for the field report''s photo chips. Answers anyone who may report on the job (can_report_stage_progress), a primary on a job that is not theirs among them, and says nothing of who skipped or why.';

REVOKE EXECUTE ON FUNCTION public.report_checklist_skipped(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_checklist_skipped(uuid) TO authenticated, service_role;

-- ---------- 2. A report photo answers a checklist question ----------

-- What stageChecklistSheetIo.answerWithReportPhoto did with a read, an insert and an update, as one statement of the
-- caller's. The live row is the one not taken back (stage_checklist_answers_live_idx). The row's own triggers run as
-- they do for a direct write: a signed row refuses the change, the photo's Drive standing is read, the record settles.
CREATE OR REPLACE FUNCTION public.report_photo_answers_question(
  p_job_id uuid,
  p_fixture_id uuid,
  p_question_id uuid,
  p_report_photo_id uuid,
  p_file_name text,
  p_taken_at timestamptz,
  p_bytes integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_name text;
  v_file text := NULLIF(left(btrim(COALESCE(p_file_name, '')), 200), '');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to answer a checklist question.' USING ERRCODE = 'P0001';
  END IF;
  -- A definer passes the read-only blocks, the twin fence and the archived seal, so each is said here before the write.
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'A training account cannot answer a checklist question.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot answer a checklist question.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'An archived account cannot answer a checklist question.' USING ERRCODE = '42501';
  END IF;
  IF p_job_id IS NULL OR NOT public.can_report_stage_progress(p_job_id) THEN
    RAISE EXCEPTION 'You cannot report on this job.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.jobs_ledger_fixtures f WHERE f.id = p_fixture_id AND f.job_id = p_job_id) THEN
    RAISE EXCEPTION 'That stage is not on this job.' USING ERRCODE = 'P0002';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.stage_checklist_templates t
    WHERE t.id = p_question_id AND (t.job_id IS NULL OR t.job_id = p_job_id)
  ) THEN
    RAISE EXCEPTION 'That question is not on this job''s checklist.' USING ERRCODE = 'P0002';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.report_photos rp WHERE rp.id = p_report_photo_id AND rp.job_id = p_job_id) THEN
    RAISE EXCEPTION 'That photo is not on this job.' USING ERRCODE = 'P0002';
  END IF;

  SELECT a.id INTO v_id
  FROM public.stage_checklist_answers a
  WHERE a.fixture_id = p_fixture_id AND a.question_id = p_question_id AND a.voided_at IS NULL
  FOR UPDATE;
  IF v_id IS NULL THEN
    SELECT left(btrim(COALESCE(u.name, '')), 120) INTO v_name FROM public.users u WHERE u.id = auth.uid();
    BEGIN
      INSERT INTO public.stage_checklist_answers (job_id, fixture_id, question_id, answered_by, answered_by_name)
      VALUES (p_job_id, p_fixture_id, p_question_id, auth.uid(), COALESCE(v_name, ''))
      RETURNING id INTO v_id;
    EXCEPTION WHEN unique_violation THEN
      -- Another press made the row first, a second phone or a pick landing: the row is there, so take it.
      SELECT a.id INTO v_id
      FROM public.stage_checklist_answers a
      WHERE a.fixture_id = p_fixture_id AND a.question_id = p_question_id AND a.voided_at IS NULL
      FOR UPDATE;
    END;
  END IF;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'The answer did not write. Try it again.' USING ERRCODE = 'P0001';
  END IF;

  -- The bytes stay in the report-photos bucket, so the sheet's own photo columns are cleared and the report sweep
  -- files the one copy.
  UPDATE public.stage_checklist_answers
  SET report_photo_id = p_report_photo_id,
      photo_file_name = v_file,
      photo_taken_at = p_taken_at,
      photo_bytes = GREATEST(0, COALESCE(p_bytes, 0)),
      photo_storage_path = NULL,
      photo_drive_file_id = NULL,
      photo_filed_at = NULL,
      photo_fail_why = NULL,
      updated_at = now()
  WHERE id = v_id;

  RETURN jsonb_build_object('ok', true, 'answer_id', v_id);
END
$$;

COMMENT ON FUNCTION public.report_photo_answers_question(uuid, uuid, uuid, uuid, text, timestamptz, integer) IS
  'Punch list #400, the stage checklist fence (v2.8881): a field report''s photo onto the live answer row for a stage and question, made when there is none. For anyone who may report on the job (can_report_stage_progress), a primary on a job that is not theirs among them; never a training account, a digital twin or an archived one. Hands back the row''s id alone.';

REVOKE EXECUTE ON FUNCTION public.report_photo_answers_question(uuid, uuid, uuid, uuid, text, timestamptz, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_photo_answers_question(uuid, uuid, uuid, uuid, text, timestamptz, integer) TO authenticated, service_role;

-- ---------- 3. The three fences ----------

DROP POLICY IF EXISTS primary_scope_stage_checklist_answers ON public.stage_checklist_answers;
CREATE POLICY primary_scope_stage_checklist_answers ON public.stage_checklist_answers AS RESTRICTIVE FOR ALL
  USING ( NOT (SELECT public.is_primary()) OR answered_by = (SELECT auth.uid()) OR public.primary_can_read_job_reports(job_id) OR public.helper_on_job(job_id) )
  WITH CHECK ( NOT (SELECT public.is_primary()) OR answered_by = (SELECT auth.uid()) OR public.primary_can_read_job_reports(job_id) OR public.helper_on_job(job_id) );

COMMENT ON POLICY primary_scope_stage_checklist_answers ON public.stage_checklist_answers IS
  'Punch list #400 (v2.8881): a primary reads and writes a checklist answer on a job whose reports they read (primary_can_read_job_reports), on a job they are on the crew or schedule of (helper_on_job), or a row they answered themself. The field report writes through report_photo_answers_question on any job.';

DROP POLICY IF EXISTS primary_scope_stage_checklist_skips ON public.stage_checklist_skips;
CREATE POLICY primary_scope_stage_checklist_skips ON public.stage_checklist_skips AS RESTRICTIVE FOR ALL
  USING ( NOT (SELECT public.is_primary()) OR skipped_by = (SELECT auth.uid()) OR public.primary_can_read_job_reports(job_id) OR public.helper_on_job(job_id) )
  WITH CHECK ( NOT (SELECT public.is_primary()) OR skipped_by = (SELECT auth.uid()) OR public.primary_can_read_job_reports(job_id) OR public.helper_on_job(job_id) );

COMMENT ON POLICY primary_scope_stage_checklist_skips ON public.stage_checklist_skips IS
  'Punch list #400 (v2.8881): a primary reads a job''s skipped questions where they read its reports, are on its crew or schedule, or skipped the question themself. The field report''s chips ask report_checklist_skipped on any job.';

DROP POLICY IF EXISTS primary_scope_stage_checklist_records ON public.stage_checklist_records;
CREATE POLICY primary_scope_stage_checklist_records ON public.stage_checklist_records AS RESTRICTIVE FOR ALL
  USING ( NOT (SELECT public.is_primary()) OR filed_by = (SELECT auth.uid()) OR public.primary_can_read_job_reports(job_id) OR public.helper_on_job(job_id) )
  WITH CHECK ( NOT (SELECT public.is_primary()) OR filed_by = (SELECT auth.uid()) OR public.primary_can_read_job_reports(job_id) OR public.helper_on_job(job_id) );

COMMENT ON POLICY primary_scope_stage_checklist_records ON public.stage_checklist_records IS
  'Punch list #400 (v2.8881): a primary reads a stage''s filed checklist record where they read the job''s reports, are on its crew or schedule, or filed it themself.';

-- ---------- 4. The stage-checklist-photos bucket ----------

-- Objects are named <job_id>/<answer_id>.jpg. The insert policy stays as it is.
DROP POLICY IF EXISTS stage_checklist_photos_files_select ON storage.objects;
CREATE POLICY stage_checklist_photos_files_select ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'stage-checklist-photos'
    AND public.can_report_stage_progress(((storage.foldername(name))[1])::uuid)
    AND (
      NOT (SELECT public.is_primary())
      OR owner = (SELECT auth.uid())
      OR public.primary_can_read_job_reports(((storage.foldername(name))[1])::uuid)
      OR public.helper_on_job(((storage.foldername(name))[1])::uuid)
    )
  );
