-- Permits, Builders: a person's word that two names on permits are one company (v2.9498, punch list #465, step 6,
-- migration *_builder_name_answers). The probe: an estimator says two names are one, takes it back and says two are
-- not one, each in their own name; no row is written in another's name, changed or deleted; a name is never folded
-- into itself and an answer is one of three; a helper reads and writes nothing; a person in training writes nothing;
-- anon is refused; and the four fences reached the table. Fixtures are written as postgres; the tries run under RLS;
-- everything rolls back. Raises on the first failed assertion; ends with "builder_name_answers PASSED".
-- See scripts/pgtest-builder-name-answers.sh. Never against prod. Every name is made up.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000009498a1', 'eve@names.test'),
  ('00000000-0000-0000-0000-0000009498a2', 'hal@names.test'),
  ('00000000-0000-0000-0000-0000009498a3', 'tia@names.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, archived_at) VALUES
  ('00000000-0000-0000-0000-0000009498a1', 'eve@names.test', 'Eve Estimator', 'estimator', false, false, NULL),
  ('00000000-0000-0000-0000-0000009498a2', 'hal@names.test', 'Hal Helper', 'helpers', false, false, NULL),
  ('00000000-0000-0000-0000-0000009498a3', 'tia@names.test', 'Tia Trainee', 'estimator', true, false, NULL)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only;

CREATE SCHEMA bn;
GRANT USAGE ON SCHEMA bn TO authenticated, anon, service_role;
CREATE FUNCTION bn.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION bn.sign_in(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA bn TO authenticated, anon, service_role;

-- 1. The table is fenced the way every Permits table is.
SELECT bn.same('the rule sits in a subquery on both policies, and the insert holds the writer to their own name',
  (SELECT string_agg(polname || ':' || (COALESCE(pg_get_expr(polqual, polrelid), '') || COALESCE(pg_get_expr(polwithcheck, polrelid), '') ~ 'SELECT user_can_research_permits\(\)')::text
                     || ':' || (COALESCE(pg_get_expr(polwithcheck, polrelid), '') ~ 'answered_by = auth.uid\(\)')::text, ' ' ORDER BY polname)
   FROM pg_policy WHERE polrelid = 'public.builder_name_answers'::regclass AND polpermissive),
  'builder_name_answers_insert:true:true builder_name_answers_select:true:false');
SELECT bn.same('the fences reached the table',
  (SELECT (count(*) > 0)::text FROM pg_policies WHERE schemaname = 'public' AND tablename = 'builder_name_answers' AND permissive = 'RESTRICTIVE'), 'true');
SELECT bn.same('a signed-in person may read and insert, and nothing more',
  has_table_privilege('authenticated', 'public.builder_name_answers', 'SELECT')::text || has_table_privilege('authenticated', 'public.builder_name_answers', 'INSERT')::text
  || has_table_privilege('authenticated', 'public.builder_name_answers', 'UPDATE')::text || has_table_privilege('authenticated', 'public.builder_name_answers', 'DELETE')::text
  || has_table_privilege('anon', 'public.builder_name_answers', 'SELECT')::text,
  'truetruefalsefalsefalse');

-- 2. An estimator says two names are one, takes it back, and says two others are not one.
SELECT bn.sign_in('00000000-0000-0000-0000-0000009498a1');
SET LOCAL ROLE authenticated;
INSERT INTO public.builder_name_answers (builder_key, other_key, answer, name, other_name, answered_by, answered_at) VALUES
  ('brooklinebuild', 'brooklinebuilders', 'same', 'Brookline Build', 'Brookline Builders', '00000000-0000-0000-0000-0000009498a1', now() - interval '3 minutes'),
  ('brooklinebuilders', 'brooklinebuild', 'taken_back', 'Brookline Builders', 'Brookline Build', '00000000-0000-0000-0000-0000009498a1', now() - interval '2 minutes'),
  ('brooklinebuild', 'brooklanehomes', 'not_same', 'Brookline Build', 'Brooklane Homes', '00000000-0000-0000-0000-0000009498a1', now() - interval '1 minute');
SELECT bn.same('an estimator writes and reads the answers, the newest of a pair either way round last',
  (SELECT string_agg(LEAST(builder_key, other_key) || '+' || GREATEST(builder_key, other_key) || '=' || answer, ' ' ORDER BY answered_at) FROM public.builder_name_answers),
  'brooklinebuild+brooklinebuilders=same brooklinebuild+brooklinebuilders=taken_back brooklanehomes+brooklinebuild=not_same');
DO $$ BEGIN
  INSERT INTO public.builder_name_answers (builder_key, other_key, answer, answered_by) VALUES ('brooklinebuild', 'brooklinebuilders', 'same', '00000000-0000-0000-0000-0000009498a2');
  RAISE EXCEPTION 'an estimator answered in another person''s name';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: an answer in another name is refused';
END $$;
DO $$ BEGIN
  INSERT INTO public.builder_name_answers (builder_key, other_key, answer, answered_by) VALUES ('brooklinebuild', 'brooklinebuild', 'same', '00000000-0000-0000-0000-0000009498a1');
  RAISE EXCEPTION 'a name was folded into itself';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok: a name is never folded into itself';
END $$;
DO $$ BEGIN
  INSERT INTO public.builder_name_answers (builder_key, other_key, answer, answered_by) VALUES ('brooklinebuild', 'brooklinebuilders', 'maybe', '00000000-0000-0000-0000-0000009498a1');
  RAISE EXCEPTION 'an answer outside the three was kept';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok: an answer is one of three';
END $$;
DO $$ BEGIN
  INSERT INTO public.builder_name_answers (builder_key, other_key, answer, answered_by) VALUES ('brooklinebuild', '  ', 'same', '00000000-0000-0000-0000-0000009498a1');
  RAISE EXCEPTION 'a blank name was kept';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok: a blank name is refused';
END $$;
DO $$ BEGIN
  UPDATE public.builder_name_answers SET answer = 'same' WHERE answer = 'not_same';
  RAISE EXCEPTION 'an estimator changed an answer';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: an answer is never changed';
END $$;
DO $$ BEGIN
  DELETE FROM public.builder_name_answers;
  RAISE EXCEPTION 'an estimator deleted an answer';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: an answer is never deleted';
END $$;
RESET ROLE;

-- 3. A helper reads and writes nothing.
SELECT bn.sign_in('00000000-0000-0000-0000-0000009498a2');
SET LOCAL ROLE authenticated;
SELECT bn.same('a helper reads no answer', (SELECT count(*)::text FROM public.builder_name_answers), '0');
DO $$ BEGIN
  INSERT INTO public.builder_name_answers (builder_key, other_key, answer, answered_by) VALUES ('brooklinebuild', 'brooklinebuilders', 'same', '00000000-0000-0000-0000-0000009498a2');
  RAISE EXCEPTION 'a helper answered';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: a helper answers nothing';
END $$;
RESET ROLE;

-- 4. A person in training reads the answers and writes none. The fence refuses it one way or the other, by its
-- policy or by its statement trigger, so any refusal passes and a row that lands fails.
SELECT bn.sign_in('00000000-0000-0000-0000-0000009498a3');
SET LOCAL ROLE authenticated;
SELECT bn.same('a person in training reads the answers', (SELECT count(*)::text FROM public.builder_name_answers), '3');
DO $$
DECLARE landed boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.builder_name_answers (builder_key, other_key, answer, answered_by) VALUES ('brooklinebuild', 'brooklinebuilders', 'same', '00000000-0000-0000-0000-0000009498a3');
    landed := true;
  EXCEPTION WHEN OTHERS THEN landed := false;
  END;
  IF landed THEN RAISE EXCEPTION 'a person in training answered'; END IF;
  RAISE NOTICE 'ok: a person in training answers nothing';
END $$;
RESET ROLE;

-- 5. Anon is refused outright.
SET LOCAL ROLE anon;
DO $$ BEGIN
  PERFORM count(*) FROM public.builder_name_answers;
  RAISE EXCEPTION 'anon read the answers';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: anon reads no answer';
END $$;
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'builder_name_answers PASSED'; END $$;
ROLLBACK;
