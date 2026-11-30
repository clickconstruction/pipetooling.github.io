SET lock_timeout = '3s';

-- ===============================================================================================================
-- Punch list #456, step 5: a GC's levels are read by the office's four roles, approved by two of them, and an
-- assistant or a Leader may enter an approval on a dev's or the controller's word.
--
-- Step 4 (20261130072500) made the answers' table and let a dev or the controller keep or decline. This file adds:
--
--   job_paper_level_answers.on_word, on_word_of, on_word_of_name
--                                 a keep that was entered on someone's word: that it was, whose, and their name as it
--                                 read that day. decided_by stays who entered it. The row never reads as the named
--                                 person's own press.
--   .word_answer, .word_answered_at
--                                 the named person's answer: right, or not_said. not_said undoes the answer, so the
--                                 levels wait again, and the row stays on the record.
--   .denial_seen_at               the one who entered it has read that the named person said it was not theirs.
--
--   job_paper_levels_write        internal: the one place an answer is written, with its line on the job's Activity.
--   job_paper_levels_decide       restated over it. A dev's and the controller's, as in step 4.
--   job_paper_levels_keep_on_word an assistant's and a Leader's: a keep on a named dev's or controller's word. Never
--                                 the caller's own, never a training account's, a twin's or one that has left. It
--                                 takes effect at once.
--   job_paper_levels_word_answer  the named person's: that's right, or I did not say that. The second is offered
--                                 until the paper is required on the job.
--   job_paper_levels_denial_seen  the one who entered it: they have read the denial.
--   job_paper_gc_levels           what the review reads, for the office's four roles: each job's newest picks from a
--                                 builder with the answer that stands, the builder as published, and what the caller
--                                 may do.
--   job_paper_levels_needs        what Needs you reads for the caller: the levels that wait, the approvals entered on
--                                 their word, and the denials of ones they entered.
--   job_paper_levels_approvers    who can be named: every dev and controller but the caller, none in training.
--   job_paper_levels_record       the record of the kept levels for a list of jobs, for the paper and its line.
--
-- The tables' own row security stays a dev's. The three new readers read through the functions above, which hand out
-- only what the review and Needs you draw. So the older line *A GC sent their picks*, whose press opens a side only a
-- dev has, lights for nobody new.
--
-- A stricter proposal on a paper a job already requires is not touched (the owner's answer 7).
--
-- This migration writes no row and no words. Every statement is safe to run twice.
-- Doc: docs/migrations/20261130080000_job_paper_levels_on_their_word.md.
-- ===============================================================================================================

-- 1) Whose word a keep was, and what they said of it.
ALTER TABLE public.job_paper_level_answers
  ADD COLUMN IF NOT EXISTS on_word boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS on_word_of uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS on_word_of_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS word_answer text,
  ADD COLUMN IF NOT EXISTS word_answered_at timestamptz,
  ADD COLUMN IF NOT EXISTS denial_seen_at timestamptz;

ALTER TABLE public.job_paper_level_answers DROP CONSTRAINT IF EXISTS job_paper_level_answers_word_only_on_a_keep;
ALTER TABLE public.job_paper_level_answers ADD CONSTRAINT job_paper_level_answers_word_only_on_a_keep CHECK (NOT on_word OR answer = 'kept');
ALTER TABLE public.job_paper_level_answers DROP CONSTRAINT IF EXISTS job_paper_level_answers_word_named;
ALTER TABLE public.job_paper_level_answers ADD CONSTRAINT job_paper_level_answers_word_named CHECK (on_word = (btrim(on_word_of_name) <> '') AND char_length(on_word_of_name) <= 120);
ALTER TABLE public.job_paper_level_answers DROP CONSTRAINT IF EXISTS job_paper_level_answers_word_answer_known;
ALTER TABLE public.job_paper_level_answers ADD CONSTRAINT job_paper_level_answers_word_answer_known CHECK (word_answer IS NULL OR (on_word AND word_answer IN ('right', 'not_said') AND word_answered_at IS NOT NULL));
-- The named person's own entry is no claim: a keep on a word is entered by somebody else.
ALTER TABLE public.job_paper_level_answers DROP CONSTRAINT IF EXISTS job_paper_level_answers_word_not_own;
ALTER TABLE public.job_paper_level_answers ADD CONSTRAINT job_paper_level_answers_word_not_own CHECK (on_word_of IS NULL OR decided_by IS NULL OR on_word_of <> decided_by);

CREATE INDEX IF NOT EXISTS job_paper_level_answers_on_word_of_idx ON public.job_paper_level_answers (on_word_of) WHERE on_word_of IS NOT NULL;

COMMENT ON COLUMN public.job_paper_level_answers.on_word IS 'Punch list #456 step 5: this keep was entered on somebody else''s word. decided_by is who entered it. True stays true when the named account is later removed.';
COMMENT ON COLUMN public.job_paper_level_answers.on_word_of IS 'Whose word the keep was entered on: a dev or the controller, never the one who entered it. Null on an answer of the presser''s own.';
COMMENT ON COLUMN public.job_paper_level_answers.on_word_of_name IS 'The named person''s name as it read that day. Empty on an answer of the presser''s own.';
COMMENT ON COLUMN public.job_paper_level_answers.word_answer IS 'What the named person said of the keep entered on their word: right, or not_said. Null until they answer. not_said undoes the answer.';
COMMENT ON COLUMN public.job_paper_level_answers.denial_seen_at IS 'When the one who entered a keep on a word read that the named person said it was not theirs.';

-- 2) The one place an answer is written. Internal: the callers below hold who may. The picks' row is the lock.
CREATE OR REPLACE FUNCTION public.job_paper_levels_write(
  p_picks_id uuid,
  p_keep boolean,
  p_book_document_id uuid,
  p_settings jsonb,
  p_basis text,
  p_why text,
  p_on_word_of uuid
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
  v_named text;
  v_paper text;
  v_now timestamptz := clock_timestamp();
  v_id uuid;
BEGIN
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
  v_name := coalesce(v_name, '');

  IF NOT p_keep THEN
    INSERT INTO public.job_paper_level_answers (picks_id, job_id, answer, decline_why, decided_by, decided_by_name, decided_at)
    VALUES (v_picks.id, v_picks.about_job_id, 'declined', nullif(left(btrim(coalesce(p_why, '')), 500), ''), v_uid, v_name, v_now)
    RETURNING id INTO v_id;
    INSERT INTO public.job_activity_events (job_id, event_type, actor_user_id, summary, detail, financial, occurred_at)
    VALUES (v_picks.about_job_id, 'gc_levels_declined', v_uid, 'Declined the levels the GC picked for a paper.',
      jsonb_build_object('answer_id', v_id, 'source', 'job_paper_levels_write'), false, v_now);
    RETURN jsonb_build_object('id', v_id, 'answer', 'declined', 'job_id', v_picks.about_job_id, 'decided_at', v_now);
  END IF;

  IF (v_picks.settings ->> 'off') = 'true' THEN
    RAISE EXCEPTION 'The GC says this job needs no paper. There are no levels to keep.' USING ERRCODE = 'P0001';
  END IF;
  SELECT d.settings_def, d.revision, btrim(d.document_name) INTO v_def, v_rev, v_paper FROM public.contract_template_documents d WHERE d.id = p_book_document_id;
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
  IF p_on_word_of IS NOT NULL THEN
    SELECT left(coalesce(nullif(btrim(u.name), ''), 'A person with no name'), 120) INTO v_named FROM public.users u WHERE u.id = p_on_word_of;
  END IF;

  INSERT INTO public.job_paper_level_answers (picks_id, job_id, answer, book_document_id, book_revision, settings, basis, decided_by, decided_by_name, decided_at, on_word, on_word_of, on_word_of_name)
  VALUES (v_picks.id, v_picks.about_job_id, 'kept', p_book_document_id, v_rev, v_kept, public.job_paper_basis_clean(v_def, p_basis), v_uid, v_name, v_now,
    p_on_word_of IS NOT NULL, p_on_word_of, coalesce(v_named, ''))
  RETURNING id INTO v_id;
  INSERT INTO public.job_activity_events (job_id, event_type, actor_user_id, summary, detail, financial, occurred_at)
  VALUES (
    v_picks.about_job_id,
    CASE WHEN p_on_word_of IS NULL THEN 'gc_levels_kept' ELSE 'gc_levels_kept_on_word' END,
    v_uid,
    CASE WHEN p_on_word_of IS NULL
      THEN 'Kept the levels the GC picked for ' || coalesce(nullif(v_paper, ''), 'a paper') || '.'
      ELSE 'Kept the levels the GC picked for ' || coalesce(nullif(v_paper, ''), 'a paper') || ', approved on ' || v_named || '''s word.'
    END,
    jsonb_build_object('answer_id', v_id, 'on_word_of', p_on_word_of, 'on_word_of_name', coalesce(v_named, ''), 'source', 'job_paper_levels_write'),
    false,
    v_now
  );
  RETURN jsonb_build_object('id', v_id, 'answer', 'kept', 'job_id', v_picks.about_job_id, 'decided_at', v_now, 'on_word', p_on_word_of IS NOT NULL);
END;
$fn$;
COMMENT ON FUNCTION public.job_paper_levels_write(uuid, boolean, uuid, jsonb, text, text, uuid) IS
  'Punch list #456 step 5, internal: writes one answer to a GC''s levels and its line on the job''s Activity. It holds which picks still wait and that kept levels are whole, and it holds nothing about who calls: job_paper_levels_decide and job_paper_levels_keep_on_word do. No role may call it directly.';
REVOKE ALL ON FUNCTION public.job_paper_levels_write(uuid, boolean, uuid, jsonb, text, text, uuid) FROM PUBLIC, anon, authenticated;

-- 3) A dev or the controller keeps or declines. The same press as step 4, over the one writer.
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
BEGIN
  IF auth.uid() IS NULL THEN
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
  RETURN public.job_paper_levels_write(p_picks_id, p_keep, p_book_document_id, p_settings, p_basis, p_why, NULL);
END;
$fn$;
COMMENT ON FUNCTION public.job_paper_levels_decide(uuid, boolean, uuid, jsonb, text, text) IS
  'Punch list #456 steps 4 and 5: the office answers the levels a GC picked for one job. A dev or the controller, signed in, not archived, not a twin and not in training mode. Only picks that wait are answered: they were made for a job, they are the newest for that job from their builder, and no answer stands. A decline keeps why. A keep takes the Contract library paper and the levels as the office kept them, whole against that paper''s settings list, and is refused once the job already requires the paper. It requires nothing of anyone, and writes a line on the job''s Activity. Answers {id, answer, job_id, decided_at}.';
REVOKE ALL ON FUNCTION public.job_paper_levels_decide(uuid, boolean, uuid, jsonb, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_paper_levels_decide(uuid, boolean, uuid, jsonb, text, text) TO authenticated;

-- 4) An assistant or a Leader enters a keep on a dev's or the controller's word. It takes effect at once.
CREATE OR REPLACE FUNCTION public.job_paper_levels_keep_on_word(
  p_picks_id uuid,
  p_book_document_id uuid,
  p_settings jsonb,
  p_basis text,
  p_on_word_of uuid
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_named public.users%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to approve a GC''s levels on someone''s word.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'This account is archived.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot approve a GC''s levels.' USING ERRCODE = '42501';
  END IF;
  IF public.is_dev() OR public.is_controller() THEN
    RAISE EXCEPTION 'You approve a GC''s levels yourself. Keep them.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_office_staff() THEN
    RAISE EXCEPTION 'Only an assistant or a Leader approves a GC''s levels on someone''s word.' USING ERRCODE = '42501';
  END IF;
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'Training mode is read-only. Nothing was changed.' USING ERRCODE = '42501';
  END IF;
  IF p_on_word_of IS NULL THEN
    RAISE EXCEPTION 'Pick whose word it is.' USING ERRCODE = 'P0001';
  END IF;
  IF p_on_word_of = v_uid THEN
    RAISE EXCEPTION 'You cannot approve on your own word.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_named FROM public.users u WHERE u.id = p_on_word_of;
  IF NOT FOUND OR v_named.role NOT IN ('dev', 'controller') THEN
    RAISE EXCEPTION 'Only a dev or the controller can be named.' USING ERRCODE = '42501';
  END IF;
  IF coalesce(v_named.read_only, false) THEN
    RAISE EXCEPTION 'A training account cannot be named.' USING ERRCODE = '42501';
  END IF;
  IF coalesce(v_named.is_digital_twin, false) THEN
    RAISE EXCEPTION 'A digital twin cannot be named.' USING ERRCODE = '42501';
  END IF;
  IF v_named.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'That person has left. Name someone else.' USING ERRCODE = '42501';
  END IF;
  RETURN public.job_paper_levels_write(p_picks_id, true, p_book_document_id, p_settings, p_basis, NULL, p_on_word_of);
END;
$fn$;
COMMENT ON FUNCTION public.job_paper_levels_keep_on_word(uuid, uuid, jsonb, text, uuid) IS
  'Punch list #456 step 5, Approve on their word: an assistant or a Leader keeps the levels a GC picked on the word of a named dev or controller. Signed in, not archived, not a twin, not in training mode. The named person is a dev or the controller, never the caller, never a training account, a twin or one who has left. It takes effect at once, as a keep does, and the row says whose word it was and who entered it. Answers what job_paper_levels_write answers.';
REVOKE ALL ON FUNCTION public.job_paper_levels_keep_on_word(uuid, uuid, jsonb, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_paper_levels_keep_on_word(uuid, uuid, jsonb, text, uuid) TO authenticated;

-- 5) The named person answers: that's right, or I did not say that. The second undoes the keep, so the levels wait
--    again, and is offered until the paper is required on the job.
CREATE OR REPLACE FUNCTION public.job_paper_levels_word_answer(p_answer_id uuid, p_right boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_a public.job_paper_level_answers%ROWTYPE;
  v_name text;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to answer.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'This account is archived.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot answer.' USING ERRCODE = '42501';
  END IF;
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'Training mode is read-only. Nothing was changed.' USING ERRCODE = '42501';
  END IF;
  IF p_right IS NULL THEN
    RAISE EXCEPTION 'Say that''s right, or that you did not say that.' USING ERRCODE = 'P0001';
  END IF;
  SELECT * INTO v_a FROM public.job_paper_level_answers a WHERE a.id = p_answer_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That approval is gone.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT v_a.on_word OR v_a.on_word_of IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'That approval was not entered on your word.' USING ERRCODE = '42501';
  END IF;
  IF v_a.word_answer IS NOT NULL THEN
    RAISE EXCEPTION 'You already answered this one.' USING ERRCODE = 'P0001';
  END IF;
  IF v_a.undone_at IS NOT NULL THEN
    RAISE EXCEPTION 'That approval no longer stands.' USING ERRCODE = 'P0001';
  END IF;
  SELECT left(coalesce(nullif(btrim(u.name), ''), ''), 120) INTO v_name FROM public.users u WHERE u.id = v_uid;
  v_name := coalesce(v_name, '');

  IF p_right THEN
    UPDATE public.job_paper_level_answers SET word_answer = 'right', word_answered_at = v_now WHERE id = v_a.id;
    INSERT INTO public.job_activity_events (job_id, event_type, actor_user_id, summary, detail, financial, occurred_at)
    VALUES (v_a.job_id, 'gc_levels_word_right', v_uid, 'Said the approval entered on their word was right.',
      jsonb_build_object('answer_id', v_a.id, 'source', 'job_paper_levels_word_answer'), false, v_now);
    RETURN jsonb_build_object('id', v_a.id, 'word_answer', 'right', 'job_id', v_a.job_id);
  END IF;

  IF EXISTS (SELECT 1 FROM public.job_required_papers r WHERE r.job_id = v_a.job_id AND r.book_document_id = v_a.book_document_id AND r.removed_at IS NULL) THEN
    RAISE EXCEPTION 'The paper is already required on the job. Tell the office what you did not say.' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.job_paper_level_answers
    SET word_answer = 'not_said', word_answered_at = v_now, undone_at = v_now, undone_by = v_uid, undone_by_name = v_name
    WHERE id = v_a.id;
  INSERT INTO public.job_activity_events (job_id, event_type, actor_user_id, summary, detail, financial, occurred_at)
  VALUES (v_a.job_id, 'gc_levels_word_denied', v_uid, 'Said the approval entered on their word was not theirs. The GC''s levels wait again.',
    jsonb_build_object('answer_id', v_a.id, 'entered_by', v_a.decided_by, 'source', 'job_paper_levels_word_answer'), false, v_now);
  RETURN jsonb_build_object('id', v_a.id, 'word_answer', 'not_said', 'job_id', v_a.job_id);
END;
$fn$;
COMMENT ON FUNCTION public.job_paper_levels_word_answer(uuid, boolean) IS
  'Punch list #456 step 5: the person a keep was entered on the word of answers it, once. That''s right is kept beside the row. I did not say that undoes the keep, so the levels wait again and the one who entered it is told, and is refused once the paper is required on the job. Only the named person, signed in, not archived, not a twin, not in training mode. Each writes a line on the job''s Activity. Answers {id, word_answer, job_id}.';
REVOKE ALL ON FUNCTION public.job_paper_levels_word_answer(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_paper_levels_word_answer(uuid, boolean) TO authenticated;

-- 6) The one who entered it has read the denial. Once: a second press changes nothing.
CREATE OR REPLACE FUNCTION public.job_paper_levels_denial_seen(p_answer_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_a public.job_paper_level_answers%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'This account is archived.' USING ERRCODE = '42501';
  END IF;
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'Training mode is read-only. Nothing was changed.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_a FROM public.job_paper_level_answers a WHERE a.id = p_answer_id FOR UPDATE;
  IF NOT FOUND OR v_a.decided_by IS DISTINCT FROM v_uid OR v_a.word_answer IS DISTINCT FROM 'not_said' THEN
    RAISE EXCEPTION 'There is nothing of yours to mark as read there.' USING ERRCODE = '42501';
  END IF;
  IF v_a.denial_seen_at IS NULL THEN
    UPDATE public.job_paper_level_answers SET denial_seen_at = clock_timestamp() WHERE id = v_a.id RETURNING * INTO v_a;
  END IF;
  RETURN jsonb_build_object('id', v_a.id, 'denial_seen_at', v_a.denial_seen_at);
END;
$fn$;
COMMENT ON FUNCTION public.job_paper_levels_denial_seen(uuid) IS
  'Punch list #456 step 5: the one who entered a keep on someone''s word marks that they read the named person''s I did not say that. Only that person, once. Answers {id, denial_seen_at}.';
REVOKE ALL ON FUNCTION public.job_paper_levels_denial_seen(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_paper_levels_denial_seen(uuid) TO authenticated;

-- 7) What the caller may do with a GC's levels: approve (a dev, the controller), review (an assistant, a Leader), or
--    nothing. A training account and a twin read as their role does, and every write refuses them.
CREATE OR REPLACE FUNCTION public.job_paper_levels_my_part()
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT CASE
    WHEN auth.uid() IS NULL OR public.caller_is_archived() THEN NULL
    WHEN public.is_dev() OR public.is_controller() THEN 'approve'
    WHEN public.is_office_staff() THEN 'review'
    ELSE NULL
  END;
$fn$;
COMMENT ON FUNCTION public.job_paper_levels_my_part() IS 'Punch list #456 step 5: the caller''s part in a GC''s levels. approve for a dev and the controller, review for an assistant and a Leader, null for everyone else, nobody signed in and an archived account.';
REVOKE ALL ON FUNCTION public.job_paper_levels_my_part() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_paper_levels_my_part() TO authenticated;

-- An answer as the screens read it.
CREATE OR REPLACE FUNCTION public.job_paper_level_answer_json(a public.job_paper_level_answers)
RETURNS jsonb
LANGUAGE sql STABLE
SET search_path = public
AS $fn$
  SELECT jsonb_build_object(
    'id', a.id, 'picks_id', a.picks_id, 'job_id', a.job_id, 'answer', a.answer,
    'book_document_id', a.book_document_id, 'settings', a.settings, 'basis', a.basis, 'decline_why', a.decline_why,
    'decided_by', a.decided_by, 'decided_by_name', a.decided_by_name, 'decided_at', a.decided_at, 'undone_at', a.undone_at,
    'on_word', a.on_word, 'on_word_of', a.on_word_of, 'on_word_of_name', a.on_word_of_name,
    'word_answer', a.word_answer, 'word_answered_at', a.word_answered_at
  );
$fn$;
REVOKE ALL ON FUNCTION public.job_paper_level_answer_json(public.job_paper_level_answers) FROM PUBLIC, anon, authenticated;

-- 8) What the review reads: each job's newest picks from one builder with the answer that stands, the builder as
--    published, and the caller's part. One job when p_job_id is given.
CREATE OR REPLACE FUNCTION public.job_paper_gc_levels(p_builder_key text, p_job_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
DECLARE
  v_part text := public.job_paper_levels_my_part();
  v_levels jsonb;
  v_builder jsonb;
BEGIN
  IF v_part IS NULL THEN
    RAISE EXCEPTION 'Only the office reads a GC''s levels.' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object('published', b.published, 'revision', b.revision) INTO v_builder
  FROM public.document_builders b WHERE b.key = p_builder_key AND b.revision >= 1;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'picks', jsonb_build_object('id', n.id, 'about_job_id', n.about_job_id, 'revision', n.revision, 'settings', n.settings, 'sent_at', n.sent_at,
        'builder_key', n.builder_key, 'customer_name', coalesce(btrim(c.name), '')),
      'answer', (SELECT public.job_paper_level_answer_json(a) FROM public.job_paper_level_answers a WHERE a.picks_id = n.id AND a.undone_at IS NULL),
      'required', EXISTS (SELECT 1 FROM public.job_required_papers r WHERE r.job_id = n.about_job_id AND r.removed_at IS NULL AND r.settings IS NOT NULL)
    ) ORDER BY n.sent_at, n.id), '[]'::jsonb) INTO v_levels
  FROM (
    SELECT DISTINCT ON (p.about_job_id) p.id, p.about_job_id, p.revision, p.settings, p.sent_at, s.builder_key, s.customer_id
    FROM public.document_builder_picks p
    JOIN public.document_builder_sends s ON s.id = p.send_id
    WHERE p.about_job_id IS NOT NULL AND s.builder_key = p_builder_key AND (p_job_id IS NULL OR p.about_job_id = p_job_id)
    ORDER BY p.about_job_id, p.sent_at DESC, p.id DESC
  ) n
  LEFT JOIN public.customers c ON c.id = n.customer_id;
  RETURN jsonb_build_object('part', v_part, 'builder', v_builder, 'levels', v_levels);
END;
$fn$;
COMMENT ON FUNCTION public.job_paper_gc_levels(text, uuid) IS
  'Punch list #456 step 5: what the review of a GC''s levels reads, for the office''s four roles. Each job''s newest picks from one builder, with the GC''s name, the answer that stands and whether the job already requires a paper built from settings; the builder as published; and the caller''s part, approve or review. Anyone else is refused. Answers {part, builder: {published, revision} | null, levels: [{picks, answer, required}]}.';
REVOKE ALL ON FUNCTION public.job_paper_gc_levels(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_paper_gc_levels(text, uuid) TO authenticated;

-- 9) What Needs you reads for the caller. Quiet for anyone with no part: it answers empty lists, and raises nothing.
CREATE OR REPLACE FUNCTION public.job_paper_levels_needs()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_part text := public.job_paper_levels_my_part();
  v_waiting jsonb := '[]'::jsonb;
  v_claims jsonb := '[]'::jsonb;
  v_denials jsonb := '[]'::jsonb;
BEGIN
  IF v_part IS NULL THEN
    RETURN jsonb_build_object('part', NULL, 'waiting', v_waiting, 'claims', v_claims, 'denials', v_denials);
  END IF;
  -- The levels that wait: the newest picks for a job from a builder, with no answer standing. The longest wait first.
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'picks_id', n.id, 'job_id', n.about_job_id, 'builder_key', n.builder_key, 'sent_at', n.sent_at,
      'job_name', coalesce(btrim(j.job_name), ''), 'gc_name', coalesce(btrim(c.name), '')
    ) ORDER BY n.sent_at, n.id), '[]'::jsonb) INTO v_waiting
  FROM (
    SELECT DISTINCT ON (p.about_job_id, s.builder_key) p.id, p.about_job_id, p.sent_at, s.builder_key, s.customer_id
    FROM public.document_builder_picks p
    JOIN public.document_builder_sends s ON s.id = p.send_id
    WHERE p.about_job_id IS NOT NULL
    ORDER BY p.about_job_id, s.builder_key, p.sent_at DESC, p.id DESC
  ) n
  JOIN public.jobs_ledger j ON j.id = n.about_job_id
  LEFT JOIN public.customers c ON c.id = n.customer_id
  WHERE NOT EXISTS (SELECT 1 FROM public.job_paper_level_answers a WHERE a.picks_id = n.id AND a.undone_at IS NULL);

  -- Approvals entered on the caller's word, not answered, still standing, on a paper the job does not yet require.
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'answer_id', a.id, 'job_id', a.job_id, 'builder_key', s.builder_key, 'entered_by_name', a.decided_by_name, 'entered_at', a.decided_at,
      'job_name', coalesce(btrim(j.job_name), ''), 'gc_name', coalesce(btrim(c.name), '')
    ) ORDER BY a.decided_at, a.id), '[]'::jsonb) INTO v_claims
  FROM public.job_paper_level_answers a
  JOIN public.jobs_ledger j ON j.id = a.job_id
  JOIN public.document_builder_picks p ON p.id = a.picks_id
  JOIN public.document_builder_sends s ON s.id = p.send_id
  LEFT JOIN public.customers c ON c.id = s.customer_id
  WHERE a.on_word AND a.on_word_of = v_uid AND a.word_answer IS NULL AND a.undone_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.job_required_papers r WHERE r.job_id = a.job_id AND r.book_document_id = a.book_document_id AND r.removed_at IS NULL);

  -- Keeps the caller entered that the named person said were not theirs, and the caller has not read yet.
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'answer_id', a.id, 'job_id', a.job_id, 'builder_key', s.builder_key, 'named_name', a.on_word_of_name, 'answered_at', a.word_answered_at,
      'job_name', coalesce(btrim(j.job_name), ''), 'gc_name', coalesce(btrim(c.name), '')
    ) ORDER BY a.word_answered_at, a.id), '[]'::jsonb) INTO v_denials
  FROM public.job_paper_level_answers a
  JOIN public.jobs_ledger j ON j.id = a.job_id
  JOIN public.document_builder_picks p ON p.id = a.picks_id
  JOIN public.document_builder_sends s ON s.id = p.send_id
  LEFT JOIN public.customers c ON c.id = s.customer_id
  WHERE a.decided_by = v_uid AND a.word_answer = 'not_said' AND a.denial_seen_at IS NULL;

  RETURN jsonb_build_object('part', v_part, 'waiting', v_waiting, 'claims', v_claims, 'denials', v_denials);
END;
$fn$;
COMMENT ON FUNCTION public.job_paper_levels_needs() IS
  'Punch list #456 step 5: what Needs you reads of GCs'' levels for the caller. part is approve (a dev, the controller) or review (an assistant, a Leader). waiting lists the levels that wait, the longest wait first. claims lists keeps entered on the caller''s word that they have not answered, until the paper is required. denials lists keeps the caller entered that the named person said were not theirs, until the caller marks them read. Anyone with no part reads empty lists.';
REVOKE ALL ON FUNCTION public.job_paper_levels_needs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_paper_levels_needs() TO authenticated;

-- 10) Who can be named: every dev and controller but the caller, none in training, none a twin, none who has left.
CREATE OR REPLACE FUNCTION public.job_paper_levels_approvers()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
BEGIN
  IF public.job_paper_levels_my_part() IS NULL THEN
    RAISE EXCEPTION 'Only the office reads who approves a GC''s levels.' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'name', coalesce(nullif(btrim(u.name), ''), 'A person with no name'), 'role', u.role) ORDER BY lower(btrim(coalesce(u.name, ''))), u.id), '[]'::jsonb)
    FROM public.users u
    WHERE u.role IN ('dev', 'controller')
      AND u.id <> auth.uid()
      AND NOT coalesce(u.read_only, false)
      AND NOT coalesce(u.is_digital_twin, false)
      AND u.archived_at IS NULL
  );
END;
$fn$;
COMMENT ON FUNCTION public.job_paper_levels_approvers() IS 'Punch list #456 step 5: who an approval can be entered on the word of. Every dev and controller but the caller, none in training, none a twin, none who has left, by name. The office''s four roles read it. Answers [{id, name, role}].';
REVOKE ALL ON FUNCTION public.job_paper_levels_approvers() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_paper_levels_approvers() TO authenticated;

-- 11) The record of the kept levels for a list of jobs, for the paper and its line in Documents: the keep that stands
--     on each job's newest picks, with whose word it was, who entered it, when, and the named person's answer.
CREATE OR REPLACE FUNCTION public.job_paper_levels_record(p_job_ids uuid[])
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
BEGIN
  IF public.job_paper_levels_my_part() IS NULL THEN
    RAISE EXCEPTION 'Only the office reads the record of a GC''s levels.' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT coalesce(jsonb_agg(public.job_paper_level_answer_json(a) ORDER BY a.decided_at, a.id), '[]'::jsonb)
    FROM public.job_paper_level_answers a
    WHERE a.job_id = ANY (coalesce(p_job_ids, '{}'::uuid[]))
      AND a.answer = 'kept'
      AND a.undone_at IS NULL
      AND NOT EXISTS (
        SELECT 1
        FROM public.job_paper_level_answers a2
        WHERE a2.job_id = a.job_id AND a2.answer = 'kept' AND a2.undone_at IS NULL
          AND a2.book_document_id IS NOT DISTINCT FROM a.book_document_id
          AND (a2.decided_at, a2.id) > (a.decided_at, a.id)
      )
  );
END;
$fn$;
COMMENT ON FUNCTION public.job_paper_levels_record(uuid[]) IS 'Punch list #456 step 5: the keep that stands for each of the given jobs and each Contract library paper, newest first where a GC sent again: the levels, who kept them and when, and for a keep on a word whose word it was and what they said of it. The office''s four roles read it. Answers a list of answers.';
REVOKE ALL ON FUNCTION public.job_paper_levels_record(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_paper_levels_record(uuid[]) TO authenticated;
