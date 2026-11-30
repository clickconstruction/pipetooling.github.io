-- A GC's levels by role, and Approve on their word (punch list #456 step 5, migration *_job_paper_levels_on_their_word).
-- The office's four roles read a GC's levels through one function, and nobody else does. A dev and the controller
-- approve. An assistant and a Leader review, and may keep the levels on the word of a named dev or controller: never
-- on their own word, never on a Leader's, a helper's, a training account's, a twin's or a departed person's. The keep
-- takes effect at once, says whose word it was and who entered it, and writes a line on the job's Activity. The named
-- person answers once. That's right is kept beside the row. I did not say that puts the levels back to waiting, tells
-- the one who entered it, and is refused once the paper is required on the job. Step 4's rule survives the restating:
-- an assistant and a Leader still cannot keep or decline on their own.
-- Every word is a made-up placeholder. The fixture is made as postgres; presses run as each user; everything rolls
-- back. Raises on the first failed assertion; ends with "job_paper_levels_on_their_word PASSED". See
-- scripts/pgtest-job-paper-levels-on-their-word.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA jw;
CREATE FUNCTION jw.id(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000004565' || p)::uuid $$;
CREATE FUNCTION jw.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION jw.refused(label text, stmt text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF position(want IN SQLERRM) = 0 THEN RAISE EXCEPTION E'% was refused for another reason.\n--- got ---\n%\n--- want it to hold ---\n%', label, SQLERRM, want; END IF;
    RAISE NOTICE 'ok: % (%)', label, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION '% was allowed', label;
END $$;
CREATE FUNCTION jw.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION jw.as_service() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
END $$;
CREATE FUNCTION jw.signed_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
-- Past row-level security: one answer of one query, as text.
CREATE FUNCTION jw.past(q text) RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE out text;
BEGIN
  EXECUTE q INTO out;
  RETURN coalesce(out, 'null');
END $$;
-- The answer that stands on one set of picks, by id.
CREATE FUNCTION jw.standing(p_picks uuid) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT a.id FROM public.job_paper_level_answers a WHERE a.picks_id = p_picks AND a.undone_at IS NULL
$$;
-- A job's Activity lines an answer wrote, oldest first, by their type.
CREATE FUNCTION jw.activity(p_job uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT coalesce(string_agg(e.event_type, ', ' ORDER BY e.occurred_at, e.id), 'none')
  FROM public.job_activity_events e WHERE e.job_id = p_job AND e.event_type LIKE 'gc_levels_%'
$$;
-- What Needs you reads for the caller, as part waiting/claims/denials.
CREATE FUNCTION jw.needs() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(n ->> 'part', '-') || ' ' || jsonb_array_length(n -> 'waiting') || '/' || jsonb_array_length(n -> 'claims') || '/' || jsonb_array_length(n -> 'denials')
  FROM (SELECT public.job_paper_levels_needs() AS n) x
$$;
GRANT USAGE ON SCHEMA jw TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA jw TO authenticated, anon, service_role;

-- The people. Devon is a dev and Carla the controller: the two who approve, and the two who can be named. Ava assists
-- and Marcus is a Leader: the two who review. Hector helps and Esme estimates. Tara is a dev in training, Olga a dev
-- who left, Twyla a dev's twin, and Tess an assistant in training.
INSERT INTO auth.users (id, email) VALUES
  (jw.id('a1'), 'devon@word.test'), (jw.id('a2'), 'carla@word.test'), (jw.id('a3'), 'ava@word.test'),
  (jw.id('a4'), 'marcus@word.test'), (jw.id('a5'), 'hector@word.test'), (jw.id('a6'), 'tara@word.test'),
  (jw.id('a7'), 'olga@word.test'), (jw.id('a8'), 'twyla@word.test'), (jw.id('a9'), 'esme@word.test'),
  (jw.id('aa'), 'tess@word.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, archived_at, login_attached_at) VALUES
  (jw.id('a1'), 'devon@word.test', 'Devon Dev Jw', 'dev', false, false, NULL, now()),
  (jw.id('a2'), 'carla@word.test', '  Carla Controller Jw ', 'controller', false, false, NULL, now()),
  (jw.id('a3'), 'ava@word.test', 'Ava Assistant Jw', 'assistant', false, false, NULL, now()),
  (jw.id('a4'), 'marcus@word.test', 'Marcus Leader Jw', 'master_technician', false, false, NULL, now()),
  (jw.id('a5'), 'hector@word.test', 'Hector Helper Jw', 'helpers', false, false, NULL, now()),
  (jw.id('a6'), 'tara@word.test', 'Tara Training Jw', 'dev', true, false, NULL, now()),
  (jw.id('a7'), 'olga@word.test', 'Olga Left Jw', 'dev', false, false, now(), now()),
  (jw.id('a8'), 'twyla@word.test', 'Twyla Twin Jw', 'dev', false, true, NULL, now()),
  (jw.id('a9'), 'esme@word.test', 'Esme Estimator Jw', 'estimator', false, false, NULL, now()),
  (jw.id('aa'), 'tess@word.test', 'Tess Training Jw', 'assistant', true, false, NULL, now())
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only,
    is_digital_twin = EXCLUDED.is_digital_twin, archived_at = EXCLUDED.archived_at, login_attached_at = EXCLUDED.login_attached_at;

-- Four made-up GCs, each with one job.
INSERT INTO public.customers (id, name, master_user_id) VALUES
  (jw.id('91'), 'ZZ Test word GC one', jw.id('a1')),
  (jw.id('92'), 'ZZ Test word GC two', jw.id('a1')),
  (jw.id('93'), 'ZZ Test word GC three', jw.id('a1')),
  (jw.id('94'), 'ZZ Test word GC four', jw.id('a1'));
INSERT INTO public.service_types (id, name) VALUES (jw.id('f9'), 'Job Word Bed Work');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, gc_customer_id) VALUES
  (jw.id('e1'), jw.id('a1'), jw.id('f9'), 'ZZ Test word bed job one', 'J961', jw.id('91')),
  (jw.id('e2'), jw.id('a1'), jw.id('f9'), 'ZZ Test word bed job two', 'J962', jw.id('92')),
  (jw.id('e3'), jw.id('a1'), jw.id('f9'), 'ZZ Test word bed job three', 'J963', jw.id('93')),
  (jw.id('e4'), jw.id('a1'), jw.id('f9'), 'ZZ Test word bed job four', 'J964', jw.id('94'));

-- The Contract library: one paper built from settings.
INSERT INTO public.contract_templates (id, name) VALUES (jw.id('c0'), 'Job word bed packet');
INSERT INTO public.contract_template_documents (id, template_id, document_name, revision, published_at, settings_def) VALUES
  (jw.id('c1'), jw.id('c0'), 'Word bed paper (test)', 1, now(), $def${
    "settings": [
      { "key": "photos", "label": "Photos and video", "choices": [
        { "key": "standard", "label": "Standard", "says": "Placeholder: ask first." },
        { "key": "strict", "label": "Strict", "says": "Placeholder: no photos." } ] },
      { "key": "term", "label": "How long", "choices": [
        { "key": "short", "label": "Short", "says": "Placeholder: a short term." },
        { "key": "long", "label": "Long", "says": "Placeholder: a long term." } ] } ],
    "fields": [],
    "levels": [
      { "key": "standard", "label": "Standard", "alignedWith": "Aligned with a placeholder place", "picks": { "photos": "standard", "term": "short" } },
      { "key": "strict", "label": "Strict", "alignedWith": "Aligned with another placeholder place", "picks": { "photos": "strict", "term": "long" } } ]
  }$def$::jsonb);
INSERT INTO public.contract_clauses (id, paper_id, sequence_order, text_en, text_es, scope, slot, when_opts) VALUES
  (jw.id('d1'), jw.id('c1'), 1, 'Fixed placeholder one.', '', ARRAY['all'], NULL, NULL);

-- Devon publishes a walked builder. It goes to the four GCs, each about their job, and each sends picks.
SELECT jw.as_user(jw.id('a1')); SET LOCAL ROLE authenticated;
INSERT INTO public.document_builders (key, kind, draft) VALUES ('zz-word-bed', 'walked', '{"name": "A made-up builder"}');
UPDATE public.document_builders SET published = draft, revision = 1 WHERE key = 'zz-word-bed' AND revision = 0;
UPDATE public.document_builders SET gc_picks = true WHERE key = 'zz-word-bed';
RESET ROLE;
INSERT INTO public.document_builder_sends (id, builder_key, customer_id, contact_name, contact_email, sent_revision, about_job_id) VALUES
  (jw.id('51'), 'zz-word-bed', jw.id('91'), 'Dana Sample', 'dana.sample@example.test', 1, jw.id('e1')),
  (jw.id('52'), 'zz-word-bed', jw.id('92'), 'Riley Sample', 'riley.sample@example.test', 1, jw.id('e2')),
  (jw.id('53'), 'zz-word-bed', jw.id('93'), 'Jordan Sample', 'jordan.sample@example.test', 1, jw.id('e3')),
  (jw.id('54'), 'zz-word-bed', jw.id('94'), 'Casey Sample', 'casey.sample@example.test', 1, jw.id('e4'));
SELECT jw.as_service(); SET LOCAL ROLE service_role;
INSERT INTO public.document_builder_picks (id, send_id, revision, settings, sent_at) VALUES
  (jw.id('b1'), jw.id('51'), 1, '{"off": false, "basis": "standard", "topics": {"photos": "standard", "term": "standard"}}', now() - interval '4 hours'),
  (jw.id('b2'), jw.id('52'), 1, '{"off": false, "basis": "standard", "topics": {"photos": "standard", "term": "standard"}}', now() - interval '3 hours'),
  (jw.id('b3'), jw.id('53'), 1, '{"off": false, "basis": "standard", "topics": {"photos": "standard", "term": "standard"}}', now() - interval '2 hours'),
  (jw.id('b4'), jw.id('54'), 1, '{"off": false, "basis": "standard", "topics": {"photos": "standard", "term": "standard"}}', now() - interval '1 hour');
RESET ROLE;

-- 0 · What the migration leaves.
SELECT jw.same('the word columns', (SELECT string_agg(column_name, ', ' ORDER BY column_name) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'job_paper_level_answers' AND column_name IN ('on_word', 'on_word_of', 'on_word_of_name', 'word_answer', 'word_answered_at', 'denial_seen_at')), 'denial_seen_at, on_word, on_word_of, on_word_of_name, word_answer, word_answered_at');
SELECT jw.same('anon may call none of them', (SELECT count(*)::text FROM information_schema.role_routine_grants WHERE routine_schema = 'public' AND routine_name LIKE 'job_paper_level%' AND grantee IN ('anon', 'PUBLIC')), '0');
SELECT jw.same('nobody signed in calls the writer or the row''s shape', (SELECT count(*)::text FROM information_schema.role_routine_grants WHERE routine_schema = 'public' AND routine_name IN ('job_paper_levels_write', 'job_paper_level_answer_json') AND grantee = 'authenticated'), '0');
SELECT jw.same('the answers'' table is still a dev''s to read', (SELECT (position('is_dev()' IN pg_get_expr(polqual, polrelid)) > 0)::text || ' ' || (position('is_office_staff' IN pg_get_expr(polqual, polrelid)) > 0)::text FROM pg_policy WHERE polrelid = 'public.job_paper_level_answers'::regclass AND polname = 'job_paper_level_answers_select'), 'true false');
SELECT jw.same('a stricter proposal is still the office''s four roles''', (position('is_office_staff' IN pg_get_functiondef('public.job_paper_proposal_decide(uuid,boolean,text)'::regprocedure)) > 0)::text, 'true');

-- 1 · Who reads a GC's levels, and what part each has.
SELECT jw.as_user(jw.id('a1')); SET LOCAL ROLE authenticated;
SELECT jw.same('a dev approves, and reads four that wait', (SELECT (g ->> 'part') || ' ' || jsonb_array_length(g -> 'levels') || ' r' || (g -> 'builder' ->> 'revision') FROM (SELECT public.job_paper_gc_levels('zz-word-bed') AS g) x), 'approve 4 r1');
SELECT jw.same('a dev''s Needs you', jw.needs(), 'approve 4/0/0');
RESET ROLE;
SELECT jw.as_user(jw.id('a2')); SET LOCAL ROLE authenticated;
SELECT jw.same('the controller approves', public.job_paper_gc_levels('zz-word-bed') ->> 'part', 'approve');
RESET ROLE;
SELECT jw.as_user(jw.id('a3')); SET LOCAL ROLE authenticated;
SELECT jw.same('an assistant reviews, and reads the same four', (SELECT (g ->> 'part') || ' ' || jsonb_array_length(g -> 'levels') FROM (SELECT public.job_paper_gc_levels('zz-word-bed') AS g) x), 'review 4');
SELECT jw.same('one job alone', (SELECT jsonb_array_length(public.job_paper_gc_levels('zz-word-bed', jw.id('e2')) -> 'levels')::text), '1');
SELECT jw.same('with the GC''s name and no answer', (SELECT (l -> 'picks' ->> 'customer_name') || ' ' || (l ->> 'answer' IS NULL)::text FROM jsonb_array_elements(public.job_paper_gc_levels('zz-word-bed', jw.id('e2')) -> 'levels') l), 'ZZ Test word GC two true');
SELECT jw.same('an assistant''s Needs you', jw.needs(), 'review 4/0/0');
SELECT jw.same('an assistant still reads neither table by hand', (SELECT count(*)::text FROM public.job_paper_level_answers) || ' ' || (SELECT count(*)::text FROM public.document_builder_picks), '0 0');
SELECT jw.same('who can be named: every dev and controller, none in training, none a twin, none who left', (SELECT string_agg(a ->> 'name', ', ' ORDER BY a ->> 'name') FROM jsonb_array_elements(public.job_paper_levels_approvers()) a WHERE a ->> 'name' LIKE '% Jw'), 'Carla Controller Jw, Devon Dev Jw');
RESET ROLE;
SELECT jw.as_user(jw.id('a4')); SET LOCAL ROLE authenticated;
SELECT jw.same('a Leader reviews', public.job_paper_gc_levels('zz-word-bed') ->> 'part', 'review');
RESET ROLE;
SELECT jw.as_user(jw.id('a1')); SET LOCAL ROLE authenticated;
SELECT jw.same('a dev is never offered their own name', (SELECT string_agg(a ->> 'name', ', ' ORDER BY a ->> 'name') FROM jsonb_array_elements(public.job_paper_levels_approvers()) a WHERE a ->> 'name' LIKE '% Jw'), 'Carla Controller Jw');
RESET ROLE;
SELECT jw.as_user(jw.id('a6')); SET LOCAL ROLE authenticated;
SELECT jw.same('a dev in training reads as a dev does', public.job_paper_gc_levels('zz-word-bed') ->> 'part', 'approve');
RESET ROLE;
SELECT jw.as_user(jw.id('a5')); SET LOCAL ROLE authenticated;
SELECT jw.refused('a helper reads a GC''s levels', $q$SELECT public.job_paper_gc_levels('zz-word-bed')$q$, 'Only the office reads a GC''s levels.');
SELECT jw.refused('a helper reads who approves', $q$SELECT public.job_paper_levels_approvers()$q$, 'Only the office reads who approves');
SELECT jw.refused('a helper reads the record', $q$SELECT public.job_paper_levels_record(ARRAY[jw.id('e1')])$q$, 'Only the office reads the record');
SELECT jw.same('a helper''s Needs you is quiet', jw.needs(), '- 0/0/0');
RESET ROLE;
SELECT jw.as_user(jw.id('a9')); SET LOCAL ROLE authenticated;
SELECT jw.refused('an estimator reads a GC''s levels', $q$SELECT public.job_paper_gc_levels('zz-word-bed')$q$, 'Only the office reads a GC''s levels.');
RESET ROLE;
SELECT jw.as_user(jw.id('a7')); SET LOCAL ROLE authenticated;
SELECT jw.refused('a dev who left reads a GC''s levels', $q$SELECT public.job_paper_gc_levels('zz-word-bed')$q$, 'Only the office reads a GC''s levels.');
RESET ROLE;
SELECT jw.signed_out(); SET LOCAL ROLE authenticated;
SELECT jw.refused('nobody signed in reads a GC''s levels', $q$SELECT public.job_paper_gc_levels('zz-word-bed')$q$, 'Only the office reads a GC''s levels.');
RESET ROLE;
SELECT jw.signed_out(); SET LOCAL ROLE anon;
SELECT jw.refused('anon reads a GC''s levels', $q$SELECT public.job_paper_gc_levels('zz-word-bed')$q$, 'permission denied');
SELECT jw.refused('anon approves on a word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a2'))$q$, 'permission denied');
RESET ROLE;

-- 2 · Step 4's rule survives: an assistant and a Leader cannot keep or decline on their own, and nobody signed in
--     reaches the writer.
SELECT jw.as_user(jw.id('a3')); SET LOCAL ROLE authenticated;
SELECT jw.refused('an assistant keeps on their own', $q$SELECT public.job_paper_levels_decide(jw.id('b1'), true, jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard')$q$, 'Only a dev or the controller answers a GC''s levels.');
SELECT jw.refused('an assistant declines on their own', $q$SELECT public.job_paper_levels_decide(jw.id('b1'), false, NULL, NULL, NULL, 'No.')$q$, 'Only a dev or the controller answers a GC''s levels.');
SELECT jw.refused('an assistant calls the writer', $q$SELECT public.job_paper_levels_write(jw.id('b1'), true, jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', NULL, NULL)$q$, 'permission denied');
RESET ROLE;
SELECT jw.as_user(jw.id('a4')); SET LOCAL ROLE authenticated;
SELECT jw.refused('a Leader keeps on their own', $q$SELECT public.job_paper_levels_decide(jw.id('b1'), true, jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard')$q$, 'Only a dev or the controller answers a GC''s levels.');
RESET ROLE;

-- 3 · Who may not approve on a word, and who may not be named.
SELECT jw.signed_out(); SET LOCAL ROLE authenticated;
SELECT jw.refused('nobody signed in approves on a word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a2'))$q$, 'Sign in to approve');
RESET ROLE;
SELECT jw.as_user(jw.id('a5')); SET LOCAL ROLE authenticated;
SELECT jw.refused('a helper approves on a word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a2'))$q$, 'Only an assistant or a Leader approves a GC''s levels on someone''s word.');
RESET ROLE;
SELECT jw.as_user(jw.id('a9')); SET LOCAL ROLE authenticated;
SELECT jw.refused('an estimator approves on a word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a2'))$q$, 'Only an assistant or a Leader approves a GC''s levels on someone''s word.');
RESET ROLE;
SELECT jw.as_user(jw.id('a1')); SET LOCAL ROLE authenticated;
SELECT jw.refused('a dev approves on a word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a2'))$q$, 'You approve a GC''s levels yourself.');
RESET ROLE;
SELECT jw.as_user(jw.id('a2')); SET LOCAL ROLE authenticated;
SELECT jw.refused('the controller approves on a word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a1'))$q$, 'You approve a GC''s levels yourself.');
RESET ROLE;
SELECT jw.as_user(jw.id('aa')); SET LOCAL ROLE authenticated;
SELECT jw.refused('an assistant in training approves on a word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a2'))$q$, 'Training mode is read-only.');
RESET ROLE;
SELECT jw.as_user(jw.id('a3')); SET LOCAL ROLE authenticated;
SELECT jw.refused('no name', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', NULL)$q$, 'Pick whose word it is.');
SELECT jw.refused('their own word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a3'))$q$, 'You cannot approve on your own word.');
SELECT jw.refused('a Leader''s word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a4'))$q$, 'Only a dev or the controller can be named.');
SELECT jw.refused('a helper''s word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a5'))$q$, 'Only a dev or the controller can be named.');
SELECT jw.refused('nobody''s word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('ff'))$q$, 'Only a dev or the controller can be named.');
SELECT jw.refused('a training account''s word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a6'))$q$, 'A training account cannot be named.');
SELECT jw.refused('a twin''s word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a8'))$q$, 'A digital twin cannot be named.');
SELECT jw.refused('the word of someone who left', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a7'))$q$, 'That person has left.');
SELECT jw.refused('levels that are not whole, on a good word', $q$SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard"}', 'standard', jw.id('a2'))$q$, 'Pick How long.');
RESET ROLE;
SELECT jw.same('nothing was written by any refusal', jw.past($q$SELECT count(*)::text FROM job_paper_level_answers$q$) || ' ' || jw.activity(jw.id('e1')), '0 none');

-- 4 · Ava keeps job one's levels on Carla's word. It takes effect at once. The row says whose word it was and who
--     entered it, never that Carla pressed it, and the job's Activity gets its line.
SELECT jw.as_user(jw.id('a3')); SET LOCAL ROLE authenticated;
SELECT jw.same('an assistant approves on the controller''s word', (SELECT (k ->> 'answer') || ' ' || (k ->> 'on_word') FROM (SELECT public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"strict","term":"short"}', 'standard', jw.id('a2')) AS k) x), 'kept true');
SELECT jw.same('it leaves Ava''s list at once', jw.needs(), 'review 3/0/0');
SELECT jw.same('the review reads whose word and who entered it', (SELECT (l -> 'answer' ->> 'on_word_of_name') || ' / ' || (l -> 'answer' ->> 'decided_by_name') || ' / ' || coalesce(l -> 'answer' ->> 'word_answer', 'not yet') FROM jsonb_array_elements(public.job_paper_gc_levels('zz-word-bed', jw.id('e1')) -> 'levels') l), 'Carla Controller Jw / Ava Assistant Jw / not yet');
RESET ROLE;
SELECT jw.same('the row', jw.past($q$SELECT answer || ' ' || on_word::text || ' word ' || right(on_word_of::text, 2) || ' ' || on_word_of_name || ' entered ' || right(decided_by::text, 2) || ' ' || decided_by_name || ' ' || (settings ->> 'photos') FROM job_paper_level_answers WHERE picks_id = jw.id('b1')$q$), 'kept true word a2 Carla Controller Jw entered a3 Ava Assistant Jw strict');
SELECT jw.same('the Activity line', jw.activity(jw.id('e1')), 'gc_levels_kept_on_word');
SELECT jw.same('and its words name whose word, and Ava as who did it', jw.past($q$SELECT summary || ' by ' || right(actor_user_id::text, 2) FROM job_activity_events WHERE job_id = jw.id('e1') AND event_type = 'gc_levels_kept_on_word'$q$), 'Kept the levels the GC picked for Word bed paper (test), approved on Carla Controller Jw''s word. by a3');
SELECT jw.same('nothing is required of anyone', jw.past($q$SELECT count(*)::text FROM job_required_papers WHERE job_id = jw.id('e1')$q$), '0');

-- 5 · Carla reads it on Needs you. Nobody else answers for her.
SELECT jw.as_user(jw.id('a2')); SET LOCAL ROLE authenticated;
SELECT jw.same('the controller''s Needs you: three wait, one is on her word', jw.needs(), 'approve 3/1/0');
SELECT jw.same('the claim says who entered it', (SELECT (c ->> 'entered_by_name') || ' ' || (c ->> 'job_name') || ' ' || (c ->> 'gc_name') FROM jsonb_array_elements(public.job_paper_levels_needs() -> 'claims') c), 'Ava Assistant Jw ZZ Test word bed job one ZZ Test word GC one');
RESET ROLE;
SELECT jw.as_user(jw.id('a1')); SET LOCAL ROLE authenticated;
SELECT jw.same('a dev has no claim on the controller''s word', jw.needs(), 'approve 3/0/0');
SELECT jw.refused('a dev answers for the controller', format($q$SELECT public.job_paper_levels_word_answer(%L, true)$q$, jw.standing(jw.id('b1'))), 'That approval was not entered on your word.');
RESET ROLE;
SELECT jw.as_user(jw.id('a3')); SET LOCAL ROLE authenticated;
SELECT jw.refused('the one who entered it answers for her', format($q$SELECT public.job_paper_levels_word_answer(%L, true)$q$, jw.standing(jw.id('b1'))), 'That approval was not entered on your word.');
RESET ROLE;
SELECT jw.signed_out(); SET LOCAL ROLE authenticated;
SELECT jw.refused('nobody signed in answers', format($q$SELECT public.job_paper_levels_word_answer(%L, true)$q$, jw.standing(jw.id('b1'))), 'Sign in to answer.');
RESET ROLE;
SELECT jw.as_user(jw.id('a2')); SET LOCAL ROLE authenticated;
SELECT jw.refused('neither answer', format($q$SELECT public.job_paper_levels_word_answer(%L, NULL)$q$, jw.standing(jw.id('b1'))), 'Say that''s right, or that you did not say that.');
SELECT jw.refused('an approval that is not there', $q$SELECT public.job_paper_levels_word_answer(jw.id('ff'), true)$q$, 'That approval is gone.');

-- 6 · Carla says she did not say that. The levels wait again, the row stays on the record, and Ava is told.
SELECT set_config('jw.first', jw.standing(jw.id('b1'))::text, true) IS NOT NULL AS kept;
SELECT jw.same('I did not say that', public.job_paper_levels_word_answer(current_setting('jw.first')::uuid, false) ->> 'word_answer', 'not_said');
SELECT jw.same('the levels wait again, and her claim is gone', jw.needs(), 'approve 4/0/0');
SELECT jw.refused('a second answer', format($q$SELECT public.job_paper_levels_word_answer(%L, true)$q$, current_setting('jw.first')), 'You already answered this one.');
RESET ROLE;
SELECT jw.same('the first answer stays, undone by her', jw.past(format($q$SELECT answer || ' ' || word_answer || ' undone by ' || undone_by_name || ' ' || (undone_at IS NOT NULL)::text FROM job_paper_level_answers WHERE id = %L$q$, current_setting('jw.first'))), 'kept not_said undone by Carla Controller Jw true');
SELECT jw.same('the Activity says so', jw.activity(jw.id('e1')), 'gc_levels_kept_on_word, gc_levels_word_denied');
SELECT jw.as_user(jw.id('a4')); SET LOCAL ROLE authenticated;
SELECT jw.same('a Leader who entered nothing is told nothing', jw.needs(), 'review 4/0/0');
SELECT jw.refused('a Leader marks Ava''s denial read', format($q$SELECT public.job_paper_levels_denial_seen(%L)$q$, current_setting('jw.first')), 'There is nothing of yours to mark as read there.');
RESET ROLE;
SELECT jw.as_user(jw.id('a3')); SET LOCAL ROLE authenticated;
SELECT jw.same('Ava is told', jw.needs(), 'review 4/0/1');
SELECT jw.same('and by whom', (SELECT (d ->> 'named_name') || ' ' || (d ->> 'job_name') FROM jsonb_array_elements(public.job_paper_levels_needs() -> 'denials') d), 'Carla Controller Jw ZZ Test word bed job one');
SELECT set_config('jw.seen', public.job_paper_levels_denial_seen(current_setting('jw.first')::uuid) ->> 'denial_seen_at', true) IS NOT NULL AS seen;
SELECT jw.same('a second press answers the first stamp', public.job_paper_levels_denial_seen(current_setting('jw.first')::uuid) ->> 'denial_seen_at', current_setting('jw.seen'));
SELECT jw.same('and the line leaves', jw.needs(), 'review 4/0/0');
RESET ROLE;

-- 7 · Marcus, a Leader, keeps the same levels on Devon's word, and Devon says that's right.
SELECT jw.as_user(jw.id('a4')); SET LOCAL ROLE authenticated;
SELECT jw.same('a Leader approves on a dev''s word', public.job_paper_levels_keep_on_word(jw.id('b1'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a1')) ->> 'answer', 'kept');
RESET ROLE;
SELECT jw.as_user(jw.id('a1')); SET LOCAL ROLE authenticated;
SELECT jw.same('the dev reads the claim', jw.needs(), 'approve 3/1/0');
SELECT jw.same('that''s right', public.job_paper_levels_word_answer(jw.standing(jw.id('b1')), true) ->> 'word_answer', 'right');
SELECT jw.same('and the line leaves', jw.needs(), 'approve 3/0/0');
RESET ROLE;
SELECT jw.same('the keep stands, with his answer beside it', jw.past($q$SELECT answer || ' ' || word_answer || ' ' || (undone_at IS NULL)::text || ' entered ' || decided_by_name || ' word ' || on_word_of_name FROM job_paper_level_answers WHERE picks_id = jw.id('b1') AND undone_at IS NULL$q$), 'kept right true entered Marcus Leader Jw word Devon Dev Jw');
SELECT jw.same('the whole of job one''s Activity', jw.activity(jw.id('e1')), 'gc_levels_kept_on_word, gc_levels_word_denied, gc_levels_kept_on_word, gc_levels_word_right');
SELECT jw.as_user(jw.id('a3')); SET LOCAL ROLE authenticated;
SELECT jw.same('the record of job one: the keep that stands, and none that was undone', (SELECT string_agg((r ->> 'on_word_of_name') || ' / ' || (r ->> 'decided_by_name') || ' / ' || (r ->> 'word_answer'), '; ') FROM jsonb_array_elements(public.job_paper_levels_record(ARRAY[jw.id('e1')])) r), 'Devon Dev Jw / Marcus Leader Jw / right');
RESET ROLE;

-- 8 · I did not say that is offered until the paper is required on the job. That's right still lands after it.
SELECT jw.as_user(jw.id('a3')); SET LOCAL ROLE authenticated;
SELECT jw.same('Ava keeps job two''s levels on Carla''s word', public.job_paper_levels_keep_on_word(jw.id('b2'), jw.id('c1'), '{"photos":"standard","term":"short"}', 'standard', jw.id('a2')) ->> 'answer', 'kept');
SELECT jw.same('and requires the paper on job two', public.job_papers_require(jw.id('e2'), ARRAY[jw.id('c1')],
  jsonb_build_object(jw.id('c1')::text, '{"settings":{"photos":"standard","term":"short"},"basis":"standard"}'::jsonb))::text, '1');
RESET ROLE;
SELECT jw.as_user(jw.id('a2')); SET LOCAL ROLE authenticated;
SELECT jw.same('the claim is no longer offered once the paper is required', jw.needs(), 'approve 2/0/0');
SELECT jw.refused('I did not say that, after the paper is required', format($q$SELECT public.job_paper_levels_word_answer(%L, false)$q$, jw.standing(jw.id('b2'))), 'The paper is already required on the job.');
SELECT jw.same('that''s right still lands', public.job_paper_levels_word_answer(jw.standing(jw.id('b2')), true) ->> 'word_answer', 'right');
RESET ROLE;
SELECT jw.as_user(jw.id('a1')); SET LOCAL ROLE authenticated;
SELECT jw.same('and the review reads that job two requires its paper', (SELECT (l ->> 'required') FROM jsonb_array_elements(public.job_paper_gc_levels('zz-word-bed', jw.id('e2')) -> 'levels') l), 'true');

-- 9 · A dev's own keep and the controller's own decline are no claim on anybody's word.
SELECT jw.same('a dev keeps on their own', (SELECT (k ->> 'answer') || ' ' || (k ->> 'on_word') FROM (SELECT public.job_paper_levels_decide(jw.id('b3'), true, jw.id('c1'), '{"photos":"standard","term":"long"}', 'standard') AS k) x), 'kept false');
SELECT jw.refused('a word answer on a keep of his own', format($q$SELECT public.job_paper_levels_word_answer(%L, false)$q$, jw.standing(jw.id('b3'))), 'That approval was not entered on your word.');
RESET ROLE;
SELECT jw.as_user(jw.id('a2')); SET LOCAL ROLE authenticated;
SELECT jw.same('the controller declines', public.job_paper_levels_decide(jw.id('b4'), false, NULL, NULL, NULL, 'Too loose.') ->> 'answer', 'declined');
SELECT jw.same('nothing waits', jw.needs(), 'approve 0/0/0');
RESET ROLE;
SELECT jw.same('their own answers on the record', jw.past($q$SELECT string_agg(answer || ' ' || on_word::text || ' ' || on_word_of_name || '.', ' ' ORDER BY job_id) FROM job_paper_level_answers WHERE job_id IN (jw.id('e3'), jw.id('e4'))$q$), 'kept false . declined false .');
SELECT jw.same('and on each job''s Activity', jw.activity(jw.id('e3')) || ' | ' || jw.activity(jw.id('e4')), 'gc_levels_kept | gc_levels_declined');

-- 10 · What the table itself refuses.
SELECT jw.refused('a decline on a word', $q$UPDATE public.job_paper_level_answers SET on_word = true, on_word_of_name = 'Someone' WHERE job_id = jw.id('e4')$q$, 'job_paper_level_answers_word_only_on_a_keep');
SELECT jw.refused('a word with no name', $q$UPDATE public.job_paper_level_answers SET on_word = true WHERE job_id = jw.id('e3')$q$, 'job_paper_level_answers_word_named');
SELECT jw.refused('an answer it does not know', $q$UPDATE public.job_paper_level_answers SET word_answer = 'maybe', word_answered_at = now() WHERE picks_id = jw.id('b2')$q$, 'job_paper_level_answers_word_answer_known');
SELECT jw.refused('a word answer on a keep that was nobody''s word', $q$UPDATE public.job_paper_level_answers SET word_answer = 'right', word_answered_at = now() WHERE job_id = jw.id('e3')$q$, 'job_paper_level_answers_word_answer_known');
SELECT jw.refused('a keep entered on the word of the one who entered it', $q$UPDATE public.job_paper_level_answers SET on_word_of = decided_by WHERE picks_id = jw.id('b2')$q$, 'job_paper_level_answers_word_not_own');

DO $$ BEGIN RAISE NOTICE 'job_paper_levels_on_their_word PASSED'; END $$;
ROLLBACK;
