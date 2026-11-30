-- The office answers a GC's first levels for a job (punch list #456 step 4, migration *_job_paper_level_answers). A GC's
-- picks keep the job they were made for on their own row, whatever later happens to the send. A dev or the controller
-- keeps the levels or declines them, and nobody else answers: nobody signed in, an assistant, a Leader, a helper, a dev
-- in training, a dev who left and a twin are each refused in words. Only a dev reads the answers, and nobody writes one
-- by hand. Picks that name no job, picks overtaken by newer ones, a paper not built from settings, levels that are not
-- whole and a paper that is off are refused. A keep is cleaned to the paper's own list and requires nothing of anyone.
-- A job that already requires the paper takes no keep. An answer that was undone lets the picks be answered again, and
-- the first stays on the record.
-- Every word is a made-up placeholder. The fixture is made as postgres; presses run as each user; everything rolls
-- back. Raises on the first failed assertion; ends with "job_paper_level_answers PASSED". See
-- scripts/pgtest-job-paper-level-answers.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA jla;
CREATE FUNCTION jla.id(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000004564' || p)::uuid $$;
CREATE FUNCTION jla.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION jla.refused(label text, stmt text, want text) RETURNS void LANGUAGE plpgsql AS $$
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
CREATE FUNCTION jla.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION jla.as_service() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
END $$;
CREATE FUNCTION jla.signed_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
-- Past row-level security: one answer of one query, as text.
CREATE FUNCTION jla.past(q text) RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE out text;
BEGIN
  EXECUTE q INTO out;
  RETURN coalesce(out, 'null');
END $$;
-- Every answer to one set of picks, oldest first, as answer/standing.
CREATE FUNCTION jla.answers(p_picks uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT coalesce(string_agg(a.answer || CASE WHEN a.undone_at IS NULL THEN ' stands' ELSE ' undone' END, ', ' ORDER BY a.decided_at, a.id), 'none')
  FROM public.job_paper_level_answers a WHERE a.picks_id = p_picks
$$;
GRANT USAGE ON SCHEMA jla TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA jla TO authenticated, anon, service_role;

-- The people. Devon is a dev and Carla the controller: the two who answer. Ava assists, Marcus is a Leader, Hector helps.
-- Tara is a dev in training, Olga a dev who left, and Twyla a dev's twin.
INSERT INTO auth.users (id, email) VALUES
  (jla.id('a1'), 'devon@levels.test'), (jla.id('a2'), 'carla@levels.test'), (jla.id('a3'), 'ava@levels.test'),
  (jla.id('a4'), 'marcus@levels.test'), (jla.id('a5'), 'hector@levels.test'), (jla.id('a6'), 'tara@levels.test'),
  (jla.id('a7'), 'olga@levels.test'), (jla.id('a8'), 'twyla@levels.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, archived_at, login_attached_at) VALUES
  (jla.id('a1'), 'devon@levels.test', 'Devon Dev Jla', 'dev', false, false, NULL, now()),
  (jla.id('a2'), 'carla@levels.test', '  Carla Controller Jla ', 'controller', false, false, NULL, now()),
  (jla.id('a3'), 'ava@levels.test', 'Ava Assistant Jla', 'assistant', false, false, NULL, now()),
  (jla.id('a4'), 'marcus@levels.test', 'Marcus Leader Jla', 'master_technician', false, false, NULL, now()),
  (jla.id('a5'), 'hector@levels.test', 'Hector Helper Jla', 'helpers', false, false, NULL, now()),
  (jla.id('a6'), 'tara@levels.test', 'Tara Training Jla', 'dev', true, false, NULL, now()),
  (jla.id('a7'), 'olga@levels.test', 'Olga Left Jla', 'dev', false, false, now(), now()),
  (jla.id('a8'), 'twyla@levels.test', 'Twyla Twin Jla', 'dev', false, true, NULL, now())
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only,
    is_digital_twin = EXCLUDED.is_digital_twin, archived_at = EXCLUDED.archived_at, login_attached_at = EXCLUDED.login_attached_at;

-- Four made-up GCs, each with one job, and a fifth job the first GC also holds.
INSERT INTO public.customers (id, name, master_user_id) VALUES
  (jla.id('91'), 'ZZ Test levels GC one', jla.id('a1')),
  (jla.id('92'), 'ZZ Test levels GC two', jla.id('a1')),
  (jla.id('93'), 'ZZ Test levels GC three', jla.id('a1')),
  (jla.id('94'), 'ZZ Test levels GC four', jla.id('a1'));
INSERT INTO public.service_types (id, name) VALUES (jla.id('f9'), 'Job Levels Bed Work');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, gc_customer_id) VALUES
  (jla.id('e1'), jla.id('a1'), jla.id('f9'), 'ZZ Test levels bed job one', 'J951', jla.id('91')),
  (jla.id('e2'), jla.id('a1'), jla.id('f9'), 'ZZ Test levels bed job two', 'J952', jla.id('92')),
  (jla.id('e3'), jla.id('a1'), jla.id('f9'), 'ZZ Test levels bed job three', 'J953', jla.id('93')),
  (jla.id('e4'), jla.id('a1'), jla.id('f9'), 'ZZ Test levels bed job four', 'J954', jla.id('94')),
  (jla.id('e5'), jla.id('a1'), jla.id('f9'), 'ZZ Test levels bed job five', 'J955', jla.id('91'));

-- The Contract library: a paper built from settings, and site rules in prose.
INSERT INTO public.contract_templates (id, name) VALUES (jla.id('c0'), 'Job levels bed packet');
INSERT INTO public.contract_template_documents (id, template_id, document_name, revision, published_at, settings_def) VALUES
  (jla.id('c1'), jla.id('c0'), 'Levels bed paper (test)', 1, now(), $def${
    "settings": [
      { "key": "photos", "label": "Photos and video", "choices": [
        { "key": "off", "label": "Off", "says": "Placeholder: no photo rule.", "out": true },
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
INSERT INTO public.contract_template_documents (id, template_id, document_name, book_body_html, book_body_format) VALUES
  (jla.id('c2'), jla.id('c0'), 'Levels bed site rules (test)', '<p>Placeholder rules.</p>', 'html');
INSERT INTO public.contract_clauses (id, paper_id, sequence_order, text_en, text_es, scope, slot, when_opts) VALUES
  (jla.id('d1'), jla.id('c1'), 1, 'Fixed placeholder one.', '', ARRAY['all'], NULL, NULL);

-- 0 · What the migration leaves.
SELECT jla.same('the picks keep a job of their own', (SELECT data_type || ' ' || is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'document_builder_picks' AND column_name = 'about_job_id'), 'uuid YES');
SELECT jla.same('a signed-in caller may read the answers and nothing else', (SELECT string_agg(privilege_type, ', ' ORDER BY privilege_type) FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'job_paper_level_answers' AND grantee = 'authenticated'), 'SELECT');
SELECT jla.same('anon holds nothing on the table', (SELECT count(*)::text FROM information_schema.role_table_grants WHERE table_schema = 'public' AND table_name = 'job_paper_level_answers' AND grantee = 'anon'), '0');
SELECT jla.same('anon may not answer', (SELECT count(*)::text FROM information_schema.role_routine_grants WHERE routine_schema = 'public' AND routine_name = 'job_paper_levels_decide' AND grantee IN ('anon', 'PUBLIC')), '0');
SELECT jla.same('nobody signed in calls the stamp by hand', (SELECT count(*)::text FROM information_schema.role_routine_grants WHERE routine_schema = 'public' AND routine_name = 'document_builder_picks_keep_job' AND grantee IN ('anon', 'PUBLIC', 'authenticated')), '0');
SELECT jla.same('row security is on', (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'public.job_paper_level_answers'::regclass), 'true');

-- 1 · Devon publishes a walked builder that lets a GC send picks. It goes to four GCs: three about one job each, and
--     one about all their jobs.
SELECT jla.as_user(jla.id('a1')); SET LOCAL ROLE authenticated;
INSERT INTO public.document_builders (key, kind, draft) VALUES ('zz-levels-bed', 'walked', '{"name": "A made-up builder"}');
UPDATE public.document_builders SET published = draft, revision = 1 WHERE key = 'zz-levels-bed' AND revision = 0;
UPDATE public.document_builders SET gc_picks = true WHERE key = 'zz-levels-bed';
RESET ROLE;
INSERT INTO public.document_builder_sends (id, builder_key, customer_id, contact_name, contact_email, sent_revision, about_job_id) VALUES
  (jla.id('51'), 'zz-levels-bed', jla.id('91'), 'Dana Sample', 'dana.sample@example.test', 1, jla.id('e1')),
  (jla.id('52'), 'zz-levels-bed', jla.id('92'), 'Riley Sample', 'riley.sample@example.test', 1, NULL),
  (jla.id('53'), 'zz-levels-bed', jla.id('93'), 'Jordan Sample', 'jordan.sample@example.test', 1, jla.id('e3')),
  (jla.id('54'), 'zz-levels-bed', jla.id('94'), 'Casey Sample', 'casey.sample@example.test', 1, jla.id('e4'));

-- 2 · The portal's function writes their picks with the service role. Each row keeps its send's job, whatever the
--     writer passes. The first GC sends twice for job one.
SELECT jla.as_service(); SET LOCAL ROLE service_role;
INSERT INTO public.document_builder_picks (id, send_id, revision, settings, sent_at) VALUES
  (jla.id('b1'), jla.id('51'), 1, '{"off": false, "basis": "standard", "topics": {"photos": "standard", "term": "standard"}}', now() - interval '2 hours'),
  (jla.id('b2'), jla.id('51'), 1, '{"off": false, "basis": "strict", "topics": {"photos": "strict", "term": "standard"}}', now() - interval '1 hour'),
  (jla.id('b3'), jla.id('52'), 1, '{"off": false, "basis": "standard", "topics": {"photos": "standard", "term": "standard"}}', now() - interval '1 hour'),
  (jla.id('b4'), jla.id('53'), 1, '{"off": true, "basis": "standard", "topics": {}}', now() - interval '1 hour'),
  (jla.id('b5'), jla.id('54'), 1, '{"off": false, "basis": "standard", "topics": {"photos": "standard", "term": "standard"}}', now() - interval '1 hour');
-- A writer cannot put picks on a job their send is not about.
INSERT INTO public.document_builder_picks (id, send_id, revision, settings, sent_at, about_job_id) VALUES
  (jla.id('b6'), jla.id('52'), 1, '{"off": false, "basis": "standard", "topics": {}}', now() - interval '3 hours', jla.id('e1'));
RESET ROLE;
SELECT jla.same('picks keep the job their send was about', jla.past($q$SELECT string_agg(coalesce(right(about_job_id::text, 2), '--'), ' ' ORDER BY id) FROM document_builder_picks$q$), 'e1 e1 -- e3 e4 --');

-- 3 · The office asks the first GC about another job, and the send's row is re-pointed, as the send function does it.
--     The picks they sent for job one stay with job one.
UPDATE public.document_builder_sends SET about_job_id = jla.id('e5') WHERE id = jla.id('51');
SELECT jla.same('the send now says job five', jla.past($q$SELECT right(about_job_id::text, 2) FROM document_builder_sends WHERE id = jla.id('51')$q$), 'e5');
SELECT jla.same('and the picks still say job one', jla.past($q$SELECT string_agg(right(about_job_id::text, 2), ' ' ORDER BY id) FROM document_builder_picks WHERE send_id = jla.id('51')$q$), 'e1 e1');

-- 4 · Who may not answer. Each is refused in words, and nothing is written.
SELECT jla.signed_out(); SET LOCAL ROLE anon;
SELECT jla.refused('anon reads the answers', $q$SELECT count(*) FROM public.job_paper_level_answers$q$, 'permission denied');
SELECT jla.refused('anon answers', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), false)$q$, 'permission denied');
RESET ROLE;
SELECT jla.signed_out(); SET LOCAL ROLE authenticated;
SELECT jla.refused('nobody signed in answers', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), false)$q$, 'Sign in to answer a GC''s levels.');
RESET ROLE;
SELECT jla.as_user(jla.id('a3')); SET LOCAL ROLE authenticated;
SELECT jla.refused('an assistant keeps', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), true, jla.id('c1'), '{"photos":"strict","term":"short"}', 'strict')$q$, 'Only a dev or the controller answers a GC''s levels.');
SELECT jla.refused('an assistant declines', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), false, NULL, NULL, NULL, 'No.')$q$, 'Only a dev or the controller answers a GC''s levels.');
SELECT jla.same('an assistant reads no answer and no picks', (SELECT count(*)::text FROM public.job_paper_level_answers) || ' ' || (SELECT count(*)::text FROM public.document_builder_picks), '0 0');
RESET ROLE;
SELECT jla.as_user(jla.id('a4')); SET LOCAL ROLE authenticated;
SELECT jla.refused('a Leader keeps', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), true, jla.id('c1'), '{"photos":"strict","term":"short"}', 'strict')$q$, 'Only a dev or the controller answers a GC''s levels.');
SELECT jla.refused('a Leader declines', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), false)$q$, 'Only a dev or the controller answers a GC''s levels.');
RESET ROLE;
SELECT jla.as_user(jla.id('a5')); SET LOCAL ROLE authenticated;
SELECT jla.refused('a helper answers', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), false)$q$, 'Only a dev or the controller answers a GC''s levels.');
RESET ROLE;
SELECT jla.as_user(jla.id('a6')); SET LOCAL ROLE authenticated;
SELECT jla.refused('a dev in training answers', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), false)$q$, 'Training mode is read-only.');
RESET ROLE;
SELECT jla.as_user(jla.id('a7')); SET LOCAL ROLE authenticated;
SELECT jla.refused('a dev who left answers', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), false)$q$, 'This account is archived.');
RESET ROLE;
SELECT jla.as_user(jla.id('a8')); SET LOCAL ROLE authenticated;
SELECT jla.refused('a twin answers', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), false)$q$, 'A digital twin cannot answer a GC''s levels.');
RESET ROLE;
SELECT jla.same('nothing was written by any refusal', jla.past($q$SELECT count(*)::text FROM job_paper_level_answers$q$), '0');

-- 5 · What Devon is refused, in words: picks that are gone, picks that name no job, picks overtaken by newer ones, a
--     paper that is not there, a paper in prose, levels that are not whole, a choice the list does not have, a paper
--     the GC switched off, and no answer at all. And he writes no answer by hand.
SELECT jla.as_user(jla.id('a1')); SET LOCAL ROLE authenticated;
SELECT jla.refused('picks that are gone', $q$SELECT public.job_paper_levels_decide(jla.id('ff'), false)$q$, 'Those picks are gone.');
SELECT jla.refused('picks that name no job', $q$SELECT public.job_paper_levels_decide(jla.id('b3'), false)$q$, 'Those picks name no job. They wait on none.');
SELECT jla.refused('picks a writer aimed at another job', $q$SELECT public.job_paper_levels_decide(jla.id('b6'), false)$q$, 'Those picks name no job. They wait on none.');
SELECT jla.refused('picks overtaken by newer ones', $q$SELECT public.job_paper_levels_decide(jla.id('b1'), false)$q$, 'The GC sent newer picks for this job. Answer those.');
SELECT jla.refused('neither keep nor decline', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), NULL)$q$, 'Keep the levels or decline them.');
SELECT jla.refused('a keep with no paper', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), true)$q$, 'That paper is not in the Contract library.');
SELECT jla.refused('a keep on a paper in prose', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), true, jla.id('c2'), '{"photos":"strict","term":"short"}')$q$, 'That paper is not built from settings. It takes no levels.');
SELECT jla.refused('a keep with no levels', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), true, jla.id('c1'))$q$, 'Pick Photos and video.');
SELECT jla.refused('a keep with a topic unset', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), true, jla.id('c1'), '{"photos":"strict"}')$q$, 'Pick How long.');
SELECT jla.refused('a keep with a choice the list does not have', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), true, jla.id('c1'), '{"photos":"gov","term":"short"}')$q$, 'Pick Photos and video.');
SELECT jla.refused('a keep of a paper the GC switched off', $q$SELECT public.job_paper_levels_decide(jla.id('b4'), true, jla.id('c1'), '{"photos":"strict","term":"short"}')$q$, 'There are no levels to keep.');
SELECT jla.refused('a dev writes an answer by hand', $q$INSERT INTO public.job_paper_level_answers (picks_id, job_id, answer) VALUES (jla.id('b2'), jla.id('e1'), 'declined')$q$, 'permission denied');
SELECT jla.refused('a dev changes an answer by hand', $q$UPDATE public.job_paper_level_answers SET answer = 'declined'$q$, 'permission denied');
SELECT jla.refused('a dev deletes an answer by hand', $q$DELETE FROM public.job_paper_level_answers$q$, 'permission denied');
RESET ROLE;
SELECT jla.same('still nothing written', jla.past($q$SELECT count(*)::text FROM job_paper_level_answers$q$), '0');

-- 6 · Carla, the controller, keeps the newest picks for job one, with one level moved from what the GC picked. The
--     levels are cleaned to the paper's own list, her name is kept trimmed, and nothing is required of anyone.
SELECT jla.as_user(jla.id('a2')); SET LOCAL ROLE authenticated;
SELECT jla.same('the controller keeps the levels', public.job_paper_levels_decide(jla.id('b2'), true, jla.id('c1'), '{"photos":"strict","term":"long","drones":"none"}', 'strict') ->> 'answer', 'kept');
SELECT jla.same('the controller reads no answer yet', (SELECT count(*)::text FROM public.job_paper_level_answers), '0');
RESET ROLE;
SELECT jla.same('the kept row', jla.past($q$SELECT answer || ' ' || settings::text || ' ' || basis || ' r' || book_revision || ' job ' || right(job_id::text, 2) || ' by ' || decided_by_name || ' ' || (undone_at IS NULL)::text FROM job_paper_level_answers WHERE picks_id = jla.id('b2')$q$), 'kept {"term": "long", "photos": "strict"} strict r1 job e1 by Carla Controller Jla true');
SELECT jla.same('a keep requires nothing of anyone', jla.past($q$SELECT count(*)::text FROM job_required_papers WHERE job_id = jla.id('e1')$q$), '0');
SELECT jla.same('and the picks are as the GC sent them', jla.past($q$SELECT settings -> 'topics' ->> 'term' FROM document_builder_picks WHERE id = jla.id('b2')$q$), 'standard');

-- 7 · An answer stands: a second one is refused, whoever asks, and the table holds one standing answer a set of picks.
SELECT jla.as_user(jla.id('a1')); SET LOCAL ROLE authenticated;
SELECT jla.refused('a second answer', $q$SELECT public.job_paper_levels_decide(jla.id('b2'), false)$q$, 'Those levels are already answered.');
SELECT jla.same('a dev reads the answer', (SELECT count(*)::text FROM public.job_paper_level_answers), '1');
RESET ROLE;
SELECT jla.refused('two standing answers by hand', $q$INSERT INTO public.job_paper_level_answers (picks_id, job_id, answer) VALUES (jla.id('b2'), jla.id('e1'), 'declined')$q$, 'job_paper_level_answers_one_standing');
SELECT jla.refused('a keep with no levels by hand', $q$INSERT INTO public.job_paper_level_answers (picks_id, job_id, answer) VALUES (jla.id('b5'), jla.id('e4'), 'kept')$q$, 'job_paper_level_answers_keep_has_levels');
SELECT jla.refused('an answer that is neither', $q$INSERT INTO public.job_paper_level_answers (picks_id, job_id, answer) VALUES (jla.id('b5'), jla.id('e4'), 'maybe')$q$, 'job_paper_level_answers_answer_known');

-- 8 · Devon declines the paper the GC switched off, with why. The why is trimmed, and an empty one is kept as none.
SELECT jla.as_user(jla.id('a1')); SET LOCAL ROLE authenticated;
SELECT jla.same('a dev declines', public.job_paper_levels_decide(jla.id('b4'), false, NULL, NULL, NULL, '  This job needs the paper.  ') ->> 'answer', 'declined');
RESET ROLE;
SELECT jla.same('the declined row', jla.past($q$SELECT answer || ' ' || decline_why || ' ' || (settings IS NULL)::text || ' job ' || right(job_id::text, 2) || ' by ' || decided_by_name FROM job_paper_level_answers WHERE picks_id = jla.id('b4')$q$), 'declined This job needs the paper. true job e3 by Devon Dev Jla');

-- 9 · A job that already requires the paper takes no keep: its settings change on the job. A decline still lands.
SELECT jla.as_user(jla.id('a3')); SET LOCAL ROLE authenticated;
SELECT jla.same('Ava requires the paper on job four', public.job_papers_require(jla.id('e4'), ARRAY[jla.id('c1')],
  jsonb_build_object(jla.id('c1')::text, '{"settings":{"photos":"standard","term":"short"},"basis":"standard"}'::jsonb))::text, '1');
RESET ROLE;
SELECT jla.as_user(jla.id('a1')); SET LOCAL ROLE authenticated;
SELECT jla.refused('a keep on a job that already requires the paper', $q$SELECT public.job_paper_levels_decide(jla.id('b5'), true, jla.id('c1'), '{"photos":"standard","term":"short"}', 'standard')$q$, 'This job already requires that paper. Change its settings on the job.');
SELECT jla.same('a decline still lands, with no why', public.job_paper_levels_decide(jla.id('b5'), false, NULL, NULL, NULL, '   ') ->> 'answer', 'declined');
RESET ROLE;
SELECT jla.same('an empty why is kept as none', jla.past($q$SELECT (decline_why IS NULL)::text FROM job_paper_level_answers WHERE picks_id = jla.id('b5')$q$), 'true');

-- 10 · An answer that was undone lets the picks be answered again, and the first stays on the record. Nothing undoes
--      one yet; step 5 does, so the rule is held here first.
UPDATE public.job_paper_level_answers SET undone_at = now(), undone_by = jla.id('a2'), undone_by_name = 'Carla Controller Jla' WHERE picks_id = jla.id('b2');
SELECT jla.as_user(jla.id('a1')); SET LOCAL ROLE authenticated;
SELECT jla.same('the picks are answered again', public.job_paper_levels_decide(jla.id('b2'), false, NULL, NULL, NULL, 'Changed our mind.') ->> 'answer', 'declined');
RESET ROLE;
SELECT jla.same('both answers are on the record', jla.answers(jla.id('b2')), 'kept undone, declined stands');

-- 11 · The answers hang off the picks, and the picks off the send: a send that goes takes both with it.
DELETE FROM public.document_builder_sends WHERE id = jla.id('51');
SELECT jla.same('the answers went with the picks', jla.past($q$SELECT count(*)::text FROM job_paper_level_answers WHERE job_id = jla.id('e1')$q$), '0');
SELECT jla.same('the other answers stand', jla.past($q$SELECT count(*)::text FROM job_paper_level_answers$q$), '2');

DO $$ BEGIN RAISE NOTICE 'job_paper_level_answers PASSED'; END $$;
ROLLBACK;
