-- The stage checklist is fenced for a primary, and the field report keeps its photo answer (v2.8881, punch list #400,
-- migration *_primary_scope_stage_checklist). Luis is a primary and the account manager of J1. Pat is a primary on
-- nothing. Kim is a primary on J3's crew and nothing more. J3 is the office's. Sam, a helper who clocked on both jobs,
-- answered the first question on each job's Rough In and skipped the second on J3. Each job has a checklist photo of
-- Sam's, and Pat left one of his own on J3. Pat reads none of Sam's rows and still answers a question with a report
-- photo on J3, on the row Sam made and on a row of his own. Luis reads J1's, Kim J3's, Rosa the assistant and Sam all
-- as before. Ned, a helper on no job, and Tia, an assistant in training, answer nothing. Everything rolls back. Raises
-- on the first failed assertion; ends with "primary_scope_stage_checklist PASSED". See
-- scripts/pgtest-primary-scope-stage-checklist.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000000410a04', 'luis@checklistfence.test'),
  ('00000000-0000-0000-0000-000000410a05', 'pat@checklistfence.test'),
  ('00000000-0000-0000-0000-000000410a06', 'kim@checklistfence.test'),
  ('00000000-0000-0000-0000-000000410a03', 'rosa@checklistfence.test'),
  ('00000000-0000-0000-0000-000000410a07', 'mo@checklistfence.test'),
  ('00000000-0000-0000-0000-000000410a08', 'sam@checklistfence.test'),
  ('00000000-0000-0000-0000-000000410a09', 'ned@checklistfence.test'),
  ('00000000-0000-0000-0000-000000410a0a', 'tia@checklistfence.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-000000410a04', 'luis@checklistfence.test', 'Fence Luis', 'primary', false, false),
  ('00000000-0000-0000-0000-000000410a05', 'pat@checklistfence.test', 'Fence Pat', 'primary', false, false),
  ('00000000-0000-0000-0000-000000410a06', 'kim@checklistfence.test', 'Fence Kim', 'primary', false, false),
  ('00000000-0000-0000-0000-000000410a03', 'rosa@checklistfence.test', 'Fence Rosa', 'assistant', false, false),
  ('00000000-0000-0000-0000-000000410a07', 'mo@checklistfence.test', 'Fence Mo', 'master_technician', false, false),
  ('00000000-0000-0000-0000-000000410a08', 'sam@checklistfence.test', 'Fence Sam', 'helpers', false, false),
  ('00000000-0000-0000-0000-000000410a09', 'ned@checklistfence.test', 'Fence Ned', 'helpers', false, false),
  ('00000000-0000-0000-0000-000000410a0a', 'tia@checklistfence.test', 'Fence Tia', 'assistant', true, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000000410b01', 'Checklist Fence Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-000000410c01', '00000000-0000-0000-0000-000000410a07', 'Dana Whitfield');
-- J1 is Luis's. J3 is nobody's but the office's, with Kim and Sam on its crew. Sam clocked on both.
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, bill_to_party, revenue, payments_made, status, account_manager_user_id, account_manager_relationship) VALUES
  ('00000000-0000-0000-0000-000000410f01', '00000000-0000-0000-0000-000000410a07', '00000000-0000-0000-0000-000000410b01', '8201', 'Linda Lou vanity', 'Dana Whitfield', '00000000-0000-0000-0000-000000410c01', 'customer', 0, 0, 'working', '00000000-0000-0000-0000-000000410a04', 'primary'),
  ('00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410a07', '00000000-0000-0000-0000-000000410b01', '8203', 'Water heater removal', 'Dana Whitfield', '00000000-0000-0000-0000-000000410c01', 'customer', 0, 0, 'working', NULL, NULL);
INSERT INTO public.jobs_ledger_team_members (job_id, user_id) VALUES
  ('00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410a06'),
  ('00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410a08') ON CONFLICT DO NOTHING;
INSERT INTO public.clock_sessions (user_id, clocked_in_at, work_date, job_ledger_id) VALUES
  ('00000000-0000-0000-0000-000000410a08', now() - interval '1 day', current_date - 1, '00000000-0000-0000-0000-000000410f01'),
  ('00000000-0000-0000-0000-000000410a08', now() - interval '2 days', current_date - 2, '00000000-0000-0000-0000-000000410f03');
-- A Rough In on each job, and three company questions for it. Q1 and Q3 ask for a photo.
INSERT INTO public.jobs_ledger_fixtures (id, job_id, name) VALUES
  ('00000000-0000-0000-0000-000000410e01', '00000000-0000-0000-0000-000000410f01', 'Rough In'),
  ('00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410f03', 'Rough In');
INSERT INTO public.stage_checklist_templates (id, stage_kind, sort_order, words, asks_photo, created_by) VALUES
  ('00000000-0000-0000-0000-000000410d01', 'rough_in', 9001, 'Did the bed test hold water?', true, '00000000-0000-0000-0000-000000410a07'),
  ('00000000-0000-0000-0000-000000410d02', 'rough_in', 9002, 'Is the bed test tub set?', false, '00000000-0000-0000-0000-000000410a07'),
  ('00000000-0000-0000-0000-000000410d03', 'rough_in', 9003, 'Is the bed test stub capped?', true, '00000000-0000-0000-0000-000000410a07');
-- Sam's answer to Q1 on each job, and his skip of Q2 on J3.
INSERT INTO public.stage_checklist_answers (id, job_id, fixture_id, question_id, note, answered_by, answered_by_name) VALUES
  ('00000000-0000-0000-0000-000000410101', '00000000-0000-0000-0000-000000410f01', '00000000-0000-0000-0000-000000410e01', '00000000-0000-0000-0000-000000410d01', 'A1', '00000000-0000-0000-0000-000000410a08', 'Fence Sam'),
  ('00000000-0000-0000-0000-000000410103', '00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410d01', 'A3', '00000000-0000-0000-0000-000000410a08', 'Fence Sam');
INSERT INTO public.stage_checklist_skips (id, job_id, fixture_id, question_id, why, skipped_by, skipped_by_name) VALUES
  ('00000000-0000-0000-0000-000000410203', '00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410d02', 'No tub on this job', '00000000-0000-0000-0000-000000410a08', 'Fence Sam');
-- A checklist photo of Sam's on each job, and one Pat left on J3. A report photo of Pat's on each job.
INSERT INTO storage.objects (bucket_id, name, owner) VALUES
  ('stage-checklist-photos', '00000000-0000-0000-0000-000000410f01/s1.jpg', '00000000-0000-0000-0000-000000410a08'),
  ('stage-checklist-photos', '00000000-0000-0000-0000-000000410f03/s3.jpg', '00000000-0000-0000-0000-000000410a08'),
  ('stage-checklist-photos', '00000000-0000-0000-0000-000000410f03/p3.jpg', '00000000-0000-0000-0000-000000410a05');
INSERT INTO public.report_photos (id, job_id, by_user_id, by_name, caption, storage_path) VALUES
  ('00000000-0000-0000-0000-000000410301', '00000000-0000-0000-0000-000000410f01', '00000000-0000-0000-0000-000000410a05', 'Fence Pat', 'R1', '00000000-0000-0000-0000-000000410f01/r1.jpg'),
  ('00000000-0000-0000-0000-000000410303', '00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410a05', 'Fence Pat', 'R3', '00000000-0000-0000-0000-000000410f03/r3.jpg');

CREATE SCHEMA psc;
CREATE FUNCTION psc.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION psc.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- Everything the signed-in person reads of the bed's two jobs, door by door. Invoker: the policies and the functions
-- decide. An answer is named by its job and its question: 1.1 is J1's answer to Q1.
CREATE FUNCTION psc.reads() RETURNS text LANGUAGE sql AS $$
  SELECT 'answers ' || coalesce((SELECT string_agg(right(job_id::text, 1) || '.' || right(question_id::text, 1), ' ' ORDER BY job_id, question_id) FROM public.stage_checklist_answers WHERE job_id IN ('00000000-0000-0000-0000-000000410f01', '00000000-0000-0000-0000-000000410f03')), 'none')
      || ' · skips ' || (SELECT count(*) FROM public.stage_checklist_skips WHERE job_id = '00000000-0000-0000-0000-000000410f03')::text
      || ' · files ' || coalesce((SELECT string_agg(right(name, 6), ' ' ORDER BY right(name, 6)) FROM storage.objects WHERE bucket_id = 'stage-checklist-photos' AND name LIKE '00000000-0000-0000-0000-000000410f0%'), 'none')
      || ' · the report''s skipped ' || (SELECT count(*) FROM public.report_checklist_skipped('00000000-0000-0000-0000-000000410f03'))::text
      || ' · report gate ' || public.can_report_stage_progress('00000000-0000-0000-0000-000000410f03')::text
$$;
-- A write in a few words: "ok", "no row" when the policy hid the row, or "refused" when the policy refused it.
CREATE FUNCTION psc.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
  BEGIN
    EXECUTE p_sql; GET DIAGNOSTICS n = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN RETURN 'refused';
  END;
  RETURN CASE WHEN n = 0 THEN 'no row' ELSE 'ok' END;
END $$;
-- The report's photo answer as the caller: "ok", or the function's own words.
CREATE FUNCTION psc.answer(p_job uuid, p_fixture uuid, p_question uuid, p_photo uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v jsonb;
BEGIN
  v := public.report_photo_answers_question(p_job, p_fixture, p_question, p_photo, 'bed photo.jpg', now(), 1200);
  RETURN CASE WHEN (v->>'ok')::boolean AND v->>'answer_id' IS NOT NULL THEN 'ok' ELSE v::text END;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLERRM;
END $$;
-- An answer row as postgres reads it: who answered and which report photo it carries.
CREATE FUNCTION psc.row_of(p_fixture uuid, p_question uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT coalesce((SELECT a.answered_by_name || ' · photo ' || coalesce(right(a.report_photo_id::text, 2), 'none') || ' · ' || coalesce(a.photo_file_name, 'no name')
                     FROM public.stage_checklist_answers a WHERE a.fixture_id = p_fixture AND a.question_id = p_question AND a.voided_at IS NULL), 'no row')
$$;
GRANT USAGE ON SCHEMA psc TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA psc TO anon, authenticated, service_role;

-- ---------- The file as it leaves the database ----------

SELECT psc.same('the three fences are restrictive and for every verb', (
  SELECT string_agg(tablename || ' ' || permissive || ' ' || cmd, ', ' ORDER BY tablename) FROM pg_policies
   WHERE schemaname = 'public' AND policyname IN ('primary_scope_stage_checklist_answers', 'primary_scope_stage_checklist_skips', 'primary_scope_stage_checklist_records')
), 'stage_checklist_answers RESTRICTIVE ALL, stage_checklist_records RESTRICTIVE ALL, stage_checklist_skips RESTRICTIVE ALL');
SELECT psc.same('each fence names its own row and the two claims', (
  SELECT string_agg(tablename || ' ' || (qual LIKE '%is_primary()%' AND qual LIKE '%primary_can_read_job_reports(job_id)%' AND qual LIKE '%helper_on_job(job_id)%')::text
                    || ' ' || CASE tablename WHEN 'stage_checklist_answers' THEN (qual LIKE '%answered_by =%')::text WHEN 'stage_checklist_skips' THEN (qual LIKE '%skipped_by =%')::text ELSE (qual LIKE '%filed_by =%')::text END,
                    ', ' ORDER BY tablename) FROM pg_policies
   WHERE schemaname = 'public' AND policyname LIKE 'primary_scope_stage_checklist_%'
), 'stage_checklist_answers true true, stage_checklist_records true true, stage_checklist_skips true true');
SELECT psc.same('the two functions are definers that anon cannot call', (
  SELECT string_agg(p.proname || ' ' || p.prosecdef::text || ' ' || has_function_privilege('anon', p.oid, 'EXECUTE')::text || ' ' || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text, ', ' ORDER BY p.proname)
    FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('report_checklist_skipped', 'report_photo_answers_question')
), 'report_checklist_skipped true false true, report_photo_answers_question true false true');

SET LOCAL ROLE authenticated;

-- ---------- 1. Pat, a primary on nothing: none of Sam's rows, his own file, and the report still works ----------

SELECT psc.as_user('00000000-0000-0000-0000-000000410a05');
SELECT psc.same('Pat reads no answer and no skip, his own file, and the report''s skipped pair', psc.reads(), 'answers none · skips 0 · files p3.jpg · the report''s skipped 1 · report gate true');
SELECT psc.same('Pat cannot change Sam''s answer by hand', psc.try($$UPDATE public.stage_checklist_answers SET note = 'x' WHERE id = '00000000-0000-0000-0000-000000410103'$$), 'no row');
-- The report's own door: onto the row Sam made, which Pat cannot read, and onto a row of his own.
SELECT psc.same('Pat''s report photo answers Q1 on J3, on the row Sam made', psc.answer('00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410d01', '00000000-0000-0000-0000-000000410303'), 'ok');
SELECT psc.same('the row is still Sam''s and carries Pat''s photo', psc.row_of('00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410d01'), 'Fence Sam · photo 03 · bed photo.jpg');
SELECT psc.same('Pat''s report photo answers Q3 on J3, where there was no row', psc.answer('00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410d03', '00000000-0000-0000-0000-000000410303'), 'ok');
SELECT psc.same('that row is Pat''s', psc.row_of('00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410d03'), 'Fence Pat · photo 03 · bed photo.jpg');
SELECT psc.same('Pat reads the row he made and still not Sam''s', psc.reads(), 'answers 3.3 · skips 0 · files p3.jpg · the report''s skipped 1 · report gate true');
SELECT psc.same('a second answer to the same question lands on the same row', psc.answer('00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410d03', '00000000-0000-0000-0000-000000410303'), 'ok');
-- What the door refuses, in its own words.
SELECT psc.same('a photo of another job is refused', psc.answer('00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410d01', '00000000-0000-0000-0000-000000410301'), 'That photo is not on this job.');
SELECT psc.same('a stage of another job is refused', psc.answer('00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410e01', '00000000-0000-0000-0000-000000410d01', '00000000-0000-0000-0000-000000410303'), 'That stage is not on this job.');

-- ---------- 2. Luis reads his own job's, and none of the office's ----------

SELECT psc.as_user('00000000-0000-0000-0000-000000410a04');
SELECT psc.same('Luis reads J1''s answer and file, and nothing of J3''s', psc.reads(), 'answers 1.1 · skips 0 · files s1.jpg · the report''s skipped 1 · report gate true');

-- ---------- 3. Kim, a primary on J3's crew, reads J3's ----------

SELECT psc.as_user('00000000-0000-0000-0000-000000410a06');
SELECT psc.same('Kim reads J3 as its crew does', psc.reads(), 'answers 3.1 3.3 · skips 1 · files p3.jpg s3.jpg · the report''s skipped 1 · report gate true');

-- ---------- 4. The office and the helper read as before ----------

SELECT psc.as_user('00000000-0000-0000-0000-000000410a03');
SELECT psc.same('Rosa reads all', psc.reads(), 'answers 1.1 3.1 3.3 · skips 1 · files p3.jpg s1.jpg s3.jpg · the report''s skipped 1 · report gate true');
SELECT psc.as_user('00000000-0000-0000-0000-000000410a08');
SELECT psc.same('Sam reads the two jobs he clocked on, as before', psc.reads(), 'answers 1.1 3.1 3.3 · skips 1 · files p3.jpg s1.jpg s3.jpg · the report''s skipped 1 · report gate true');

-- ---------- 5. Who the report's door does not answer ----------

SELECT psc.as_user('00000000-0000-0000-0000-000000410a09');
SELECT psc.same('Ned, a helper on no job, reads nothing and is told no skip', psc.reads(), 'answers none · skips 0 · files none · the report''s skipped 0 · report gate false');
SELECT psc.same('Ned answers nothing', psc.answer('00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410d01', '00000000-0000-0000-0000-000000410303'), 'You cannot report on this job.');
SELECT psc.as_user('00000000-0000-0000-0000-000000410a0a');
SELECT psc.same('Tia, in training, answers nothing', psc.answer('00000000-0000-0000-0000-000000410f03', '00000000-0000-0000-0000-000000410e03', '00000000-0000-0000-0000-000000410d01', '00000000-0000-0000-0000-000000410303'), 'A training account cannot answer a checklist question.');
RESET ROLE;

-- ---------- The mutant: without the fences a primary on nothing reads every job's checklist ----------

SAVEPOINT mutant;
DROP POLICY primary_scope_stage_checklist_answers ON public.stage_checklist_answers;
DROP POLICY primary_scope_stage_checklist_skips ON public.stage_checklist_skips;
SET LOCAL ROLE authenticated;
SELECT psc.as_user('00000000-0000-0000-0000-000000410a05');
SELECT psc.same('the mutant: Pat reads both jobs'' answers and J3''s skip', left(psc.reads(), 33), 'answers 1.1 3.1 3.3 · skips 1 · f');
RESET ROLE;
ROLLBACK TO SAVEPOINT mutant;

DO $$ BEGIN RAISE NOTICE 'primary_scope_stage_checklist PASSED'; END $$;
ROLLBACK;
