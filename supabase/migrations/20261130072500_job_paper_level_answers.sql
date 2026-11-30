SET lock_timeout = '3s';

-- ===============================================================================================================
-- Punch list #456, step 4: the office answers a GC's first levels for a job.
--
-- A GC who was sent a walked builder for one job sends the levels they picked (document_builder_picks, hung off a
-- send that keeps about_job_id). Until now those picks set nothing and nobody answered them. The owner's call of
-- 2026-11-30: they wait on our approval. This file is the answer's home.
--
--   document_builder_picks.about_job_id
--                                the job a GC's picks were made for, stamped on the picks' own row the moment they
--                                are sent, from their send. A GC holds one live send of a builder at a time, and
--                                asking them about another job re-points that row (document_builder_sends_live_key
--                                has no job in it). So the send cannot say which job older picks were for. This can.
--   job_paper_level_answers      one row each time the office answers a GC's picks for a job: kept, with the levels
--                                as the office kept them, or declined, with why. The levels are in the Contract
--                                library paper's own keys (one choice a setting, and a basis), since a level may be
--                                changed where it sits before it is kept, and the picks' row keeps what the GC sent.
--   job_paper_levels_decide(...) the office's one write: keep the levels or decline them.
--
-- A keep requires nothing of anyone. The paper is required on the job afterwards, by job_papers_require, as it is
-- today. Until then the kept levels live here, since a row of job_required_papers shuts the job to its people at once.
--
-- Waiting is worked out and never stored: the newest picks made for a job from one builder, with no answer standing.
-- Picks whose send named no job (all of that GC's jobs) wait on no job, and stay a list on the builder's Share side. An answer stands until it is undone. Nothing undoes one yet: undone_at is here for step 5,
-- where a person named on an approval can say it was not theirs, and the first answer must stay on the record.
--
-- Who: a dev or the controller answers, held here from the first day. A dev alone reads, as the rest of the Document
-- builder, until step 5 opens the screen to the controller, an assistant and a Leader.
--
-- A stricter proposal on a paper a job already requires is not touched: job_paper_proposals and
-- job_paper_proposal_decide stay as they are, for all four office roles.
--
-- This migration writes no row and no words. Picks sent before it keep no job and wait on none: prod held no picks
-- when it was written (read 2026-11-30), and a job copied from a send today could be the wrong one. Every statement
-- is safe to run twice.
-- Doc: docs/migrations/20261130072500_job_paper_level_answers.md.
-- ===============================================================================================================

-- 1) The job a GC's picks were made for, kept on the picks' own row.
ALTER TABLE public.document_builder_picks
  ADD COLUMN IF NOT EXISTS about_job_id uuid REFERENCES public.jobs_ledger(id) ON DELETE CASCADE;
COMMENT ON COLUMN public.document_builder_picks.about_job_id IS 'Punch list #456 step 4: the job these picks were made for, copied from their send (document_builder_sends.about_job_id) the moment they were sent. Null when the send named no job, and on picks sent before this column. The send may later be re-pointed at another job. This is never changed.';
CREATE INDEX IF NOT EXISTS document_builder_picks_job_idx ON public.document_builder_picks (about_job_id, sent_at DESC) WHERE about_job_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.document_builder_picks_keep_job()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  -- Whatever the writer passed, the job is the send's own on this day.
  NEW.about_job_id := (SELECT s.about_job_id FROM public.document_builder_sends s WHERE s.id = NEW.send_id);
  RETURN NEW;
END;
$fn$;
COMMENT ON FUNCTION public.document_builder_picks_keep_job() IS 'BEFORE INSERT on document_builder_picks (punch list #456 step 4): stamps the job the picks'' send is about on the picks'' own row, so the picks stay with that job when the send is later re-pointed or taken off.';
REVOKE ALL ON FUNCTION public.document_builder_picks_keep_job() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS document_builder_picks_keep_job ON public.document_builder_picks;
CREATE TRIGGER document_builder_picks_keep_job
  BEFORE INSERT ON public.document_builder_picks
  FOR EACH ROW
  EXECUTE FUNCTION public.document_builder_picks_keep_job();

-- 2) The answers.
CREATE TABLE IF NOT EXISTS public.job_paper_level_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The picks answered, and the job they were made for, copied so a job's line reads it without the picks.
  picks_id uuid NOT NULL REFERENCES public.document_builder_picks(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  answer text NOT NULL CONSTRAINT job_paper_level_answers_answer_known CHECK (answer IN ('kept', 'declined')),
  -- A keep: the Contract library paper the levels were put on, its revision that day, the levels and the basis.
  book_document_id uuid REFERENCES public.contract_template_documents(id) ON DELETE SET NULL,
  book_revision integer,
  settings jsonb CONSTRAINT job_paper_level_answers_settings_shape CHECK (settings IS NULL OR (jsonb_typeof(settings) = 'object' AND octet_length(settings::text) <= 8000)),
  basis text CONSTRAINT job_paper_level_answers_basis_short CHECK (basis IS NULL OR char_length(basis) <= 40),
  -- A decline: why, in the office's words.
  decline_why text CONSTRAINT job_paper_level_answers_why_short CHECK (decline_why IS NULL OR char_length(decline_why) <= 500),
  -- Who answered. The name is kept beside the account, which may later be removed.
  decided_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  decided_by_name text NOT NULL DEFAULT '' CONSTRAINT job_paper_level_answers_by_short CHECK (char_length(decided_by_name) <= 120),
  decided_at timestamptz NOT NULL DEFAULT now(),
  -- The answer was undone, and the picks wait again. Null while the answer stands.
  undone_at timestamptz,
  undone_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  undone_by_name text NOT NULL DEFAULT '' CONSTRAINT job_paper_level_answers_undone_by_short CHECK (char_length(undone_by_name) <= 120),
  -- A keep carries its levels, and a decline carries none.
  CONSTRAINT job_paper_level_answers_keep_has_levels CHECK ((answer = 'kept') = (settings IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS job_paper_level_answers_one_standing ON public.job_paper_level_answers (picks_id) WHERE undone_at IS NULL;
CREATE INDEX IF NOT EXISTS job_paper_level_answers_job_idx ON public.job_paper_level_answers (job_id, decided_at DESC);
CREATE INDEX IF NOT EXISTS job_paper_level_answers_book_idx ON public.job_paper_level_answers (book_document_id) WHERE book_document_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS job_paper_level_answers_decided_by_idx ON public.job_paper_level_answers (decided_by) WHERE decided_by IS NOT NULL;
CREATE INDEX IF NOT EXISTS job_paper_level_answers_undone_by_idx ON public.job_paper_level_answers (undone_by) WHERE undone_by IS NOT NULL;

COMMENT ON TABLE public.job_paper_level_answers IS
  'Punch list #456 step 4: the office''s answer to the levels a GC picked for one job (document_builder_picks, which keeps the job in about_job_id). answer is kept or declined. A keep holds the levels as the office kept them, in the Contract library paper''s own keys, and requires nothing: job_papers_require does that afterwards. One answer stands for a set of picks at a time, and an undone one stays on the record. Written only by job_paper_levels_decide. A dev reads it.';
COMMENT ON COLUMN public.job_paper_level_answers.job_id IS 'The job the picks were made for (document_builder_picks.about_job_id), copied the day of the answer.';
COMMENT ON COLUMN public.job_paper_level_answers.settings IS 'A keep''s levels: one choice a setting, by the keys of the Contract library paper''s settings list, whole against that list the day they were kept. Null on a decline.';
COMMENT ON COLUMN public.job_paper_level_answers.basis IS 'The level the kept paper expresses, by its key on the paper''s list. Null when the list has no such level, and on a decline.';
COMMENT ON COLUMN public.job_paper_level_answers.book_revision IS 'The Contract library paper''s revision the day the levels were kept.';
COMMENT ON COLUMN public.job_paper_level_answers.decline_why IS 'Why the office declined the levels, in its own words. Kept on our record.';
COMMENT ON COLUMN public.job_paper_level_answers.undone_at IS 'When the answer was undone, so the picks wait again. Null while the answer stands. Nothing sets it yet (step 5).';

ALTER TABLE public.job_paper_level_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.job_paper_level_answers FROM anon, authenticated;
GRANT SELECT ON TABLE public.job_paper_level_answers TO authenticated;
GRANT ALL ON TABLE public.job_paper_level_answers TO service_role;
DROP POLICY IF EXISTS job_paper_level_answers_select ON public.job_paper_level_answers;
CREATE POLICY job_paper_level_answers_select ON public.job_paper_level_answers FOR SELECT TO authenticated USING ((SELECT public.is_dev()));

-- 3) The office keeps the levels or declines them. The picks' row is the lock: two answers to one set of picks run
--    one after the other, and the second is refused.
CREATE OR REPLACE FUNCTION public.job_paper_levels_decide(
  p_picks_id uuid,
  p_keep boolean,
  p_book_document_id uuid DEFAULT NULL,
  p_settings jsonb DEFAULT NULL,
  p_basis text DEFAULT NULL,
  p_why text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_picks public.document_builder_picks%ROWTYPE;
  v_builder text;
  v_def jsonb;
  v_rev integer;
  v_kept jsonb;
  v_problem text;
  v_name text;
  v_now timestamptz := clock_timestamp();
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to answer a GC''s levels.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'This account is archived.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot answer a GC''s levels.' USING ERRCODE = '42501';
  END IF;
  IF NOT (public.is_dev() OR public.is_controller()) THEN
    RAISE EXCEPTION 'Only a dev or the controller answers a GC''s levels.' USING ERRCODE = '42501';
  END IF;
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'Training mode is read-only. Nothing was changed.' USING ERRCODE = '42501';
  END IF;
  IF p_keep IS NULL THEN
    RAISE EXCEPTION 'Keep the levels or decline them.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_picks FROM public.document_builder_picks p WHERE p.id = p_picks_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Those picks are gone.' USING ERRCODE = 'P0001';
  END IF;
  IF v_picks.about_job_id IS NULL THEN
    RAISE EXCEPTION 'Those picks name no job. They wait on none.' USING ERRCODE = 'P0001';
  END IF;
  SELECT s.builder_key INTO v_builder FROM public.document_builder_sends s WHERE s.id = v_picks.send_id;
  -- Only the newest picks for the job wait. Older ones were overtaken by the GC's own later send.
  IF EXISTS (
    SELECT 1
    FROM public.document_builder_picks p2
    JOIN public.document_builder_sends s2 ON s2.id = p2.send_id
    WHERE p2.about_job_id = v_picks.about_job_id
      AND s2.builder_key = v_builder
      AND p2.id <> v_picks.id
      AND (p2.sent_at, p2.id) > (v_picks.sent_at, v_picks.id)
  ) THEN
    RAISE EXCEPTION 'The GC sent newer picks for this job. Answer those.' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.job_paper_level_answers a WHERE a.picks_id = v_picks.id AND a.undone_at IS NULL) THEN
    RAISE EXCEPTION 'Those levels are already answered.' USING ERRCODE = 'P0001';
  END IF;
  SELECT left(coalesce(nullif(btrim(u.name), ''), ''), 120) INTO v_name FROM public.users u WHERE u.id = v_uid;

  IF NOT p_keep THEN
    INSERT INTO public.job_paper_level_answers (picks_id, job_id, answer, decline_why, decided_by, decided_by_name, decided_at)
    VALUES (v_picks.id, v_picks.about_job_id, 'declined', nullif(left(btrim(coalesce(p_why, '')), 500), ''), v_uid, coalesce(v_name, ''), v_now)
    RETURNING id INTO v_id;
    RETURN jsonb_build_object('id', v_id, 'answer', 'declined', 'job_id', v_picks.about_job_id, 'decided_at', v_now);
  END IF;

  IF (v_picks.settings ->> 'off') = 'true' THEN
    RAISE EXCEPTION 'The GC says this job needs no paper. There are no levels to keep.' USING ERRCODE = 'P0001';
  END IF;
  SELECT d.settings_def, d.revision INTO v_def, v_rev FROM public.contract_template_documents d WHERE d.id = p_book_document_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That paper is not in the Contract library.' USING ERRCODE = 'P0001';
  END IF;
  IF v_def IS NULL THEN
    RAISE EXCEPTION 'That paper is not built from settings. It takes no levels.' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.job_required_papers r WHERE r.job_id = v_picks.about_job_id AND r.book_document_id = p_book_document_id AND r.removed_at IS NULL) THEN
    RAISE EXCEPTION 'This job already requires that paper. Change its settings on the job.' USING ERRCODE = 'P0001';
  END IF;
  -- The levels whole against the paper's list: a pick for every setting, each a choice the list has, and nothing else.
  v_kept := public.job_paper_picks_clean(v_def, p_settings);
  v_problem := public.contract_paper_picks_problem(v_def, v_kept);
  IF v_problem IS NOT NULL THEN
    RAISE EXCEPTION '%', v_problem USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.job_paper_level_answers (picks_id, job_id, answer, book_document_id, book_revision, settings, basis, decided_by, decided_by_name, decided_at)
  VALUES (v_picks.id, v_picks.about_job_id, 'kept', p_book_document_id, v_rev, v_kept, public.job_paper_basis_clean(v_def, p_basis), v_uid, coalesce(v_name, ''), v_now)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('id', v_id, 'answer', 'kept', 'job_id', v_picks.about_job_id, 'decided_at', v_now);
END;
$fn$;

COMMENT ON FUNCTION public.job_paper_levels_decide(uuid, boolean, uuid, jsonb, text, text) IS
  'Punch list #456 step 4: the office answers the levels a GC picked for one job. A dev or the controller, signed in, not archived, not a twin and not in training mode. Only picks that wait are answered: they were made for a job, they are the newest for that job from their builder, and no answer stands. A decline keeps why. A keep takes the Contract library paper and the levels as the office kept them, whole against that paper''s settings list, and is refused once the job already requires the paper. It requires nothing of anyone. Answers {id, answer, job_id, decided_at}.';
REVOKE ALL ON FUNCTION public.job_paper_levels_decide(uuid, boolean, uuid, jsonb, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_paper_levels_decide(uuid, boolean, uuid, jsonb, text, text) TO authenticated;

-- The four fences every CREATE TABLE migration closes with (CLAUDE.md, DB migrations).
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
