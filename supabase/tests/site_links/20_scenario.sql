-- Punch list #439, the link: site_links, site_link_make and site_link_open (migration *_site_links). Made-up names
-- only. One transaction that rolls back. It raises on its first failed assertion and ends with "site_links PASSED".
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000004390a0', 'dee@links.test'),
  ('00000000-0000-0000-0000-0000004390a1', 'pat@links.test'),
  ('00000000-0000-0000-0000-0000004390a2', 'rae@links.test'),
  ('00000000-0000-0000-0000-0000004390a3', 'sam@links.test'),
  ('00000000-0000-0000-0000-0000004390a4', 'tia@links.test'),
  ('00000000-0000-0000-0000-0000004390a5', 'bot@links.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, archived_at) VALUES
  ('00000000-0000-0000-0000-0000004390a0', 'dee@links.test', 'Dee Dev', 'dev', false, false, NULL),
  ('00000000-0000-0000-0000-0000004390a1', 'pat@links.test', 'Pat Office', 'assistant', false, false, NULL),
  ('00000000-0000-0000-0000-0000004390a2', 'rae@links.test', 'Rae Estimator', 'estimator', false, false, NULL),
  ('00000000-0000-0000-0000-0000004390a3', 'sam@links.test', 'Sam Crew', 'helpers', false, false, NULL),
  ('00000000-0000-0000-0000-0000004390a4', 'tia@links.test', 'Tia Trainee', 'assistant', true, false, NULL),
  ('00000000-0000-0000-0000-0000004390a5', 'bot@links.test', 'Twin Estimator', 'estimator', false, true, NULL)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.developments (id, name, master_user_id) VALUES
  ('00000000-0000-0000-0000-0000004390d1', 'Old Quarry Ranch', '00000000-0000-0000-0000-0000004390a0');

CREATE SCHEMA sl;
GRANT USAGE ON SCHEMA sl TO authenticated, anon, service_role;
CREATE TABLE sl.kept (k text PRIMARY KEY, v text);
GRANT ALL ON sl.kept TO authenticated;
CREATE FUNCTION sl.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION sl.sign_in(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA sl TO authenticated, anon, service_role;

SELECT sl.same('nobody reads or writes the table directly, and the two doors are for a signed-in person alone',
  has_table_privilege('authenticated', 'public.site_links', 'SELECT')::text || has_table_privilege('authenticated', 'public.site_links', 'INSERT')::text
  || has_table_privilege('anon', 'public.site_links', 'SELECT')::text
  || has_function_privilege('authenticated', 'public.site_link_make(text, text, uuid)', 'EXECUTE')::text
  || has_function_privilege('authenticated', 'public.site_link_open(text)', 'EXECUTE')::text
  || has_function_privilege('anon', 'public.site_link_make(text, text, uuid)', 'EXECUTE')::text
  || has_function_privilege('anon', 'public.site_link_open(text)', 'EXECUTE')::text
  || has_function_privilege('authenticated', 'public.site_link_new_id()', 'EXECUTE')::text
  || has_function_privilege('authenticated', 'public.site_link_caller_has_tab()', 'EXECUTE')::text,
  'falsefalsefalsetruetruefalsefalsefalsefalse');
SELECT sl.same('the fences reached the table',
  (SELECT (count(*) > 0)::text FROM pg_policies WHERE schemaname = 'public' AND tablename = 'site_links' AND permissive = 'RESTRICTIVE'), 'true');
SELECT sl.same('an id is twelve letters and digits, and two are not the same',
  (SELECT (a ~ '^[a-z2-9]{12}$')::text || (a <> b)::text FROM (SELECT public.site_link_new_id() AS a, public.site_link_new_id() AS b) x), 'truetrue');

-- The office makes a site's link. A second press, and another person's, read the same id.
SELECT sl.sign_in('00000000-0000-0000-0000-0000004390a1');
SET LOCAL ROLE authenticated;
INSERT INTO sl.kept VALUES ('id', public.site_link_make('118 Old Quarry Trl, Sampleton, TX', '118 old quarry trail sampleton tx', '00000000-0000-0000-0000-0000004390d1'));
SELECT sl.same('the office makes a link, and its id has the shape', (SELECT (v ~ '^[a-z2-9]{12}$')::text FROM sl.kept WHERE k = 'id'), 'true');
SELECT sl.same('a second press reads the same id',
  (public.site_link_make('118 OLD QUARRY TRAIL', '118 old quarry trail sampleton tx', NULL) = (SELECT v FROM sl.kept WHERE k = 'id'))::text, 'true');
DO $$ BEGIN
  PERFORM public.site_link_make('  ', '118 old quarry trail sampleton tx', NULL);
  RAISE EXCEPTION 'a link was made with no address';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok: a link needs the site''s address';
END $$;
DO $$ BEGIN
  PERFORM 1 FROM public.site_links;
  RAISE EXCEPTION 'the office read the table directly';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: the table is read through its two doors alone';
END $$;
SELECT sl.same('the office is told when an id names no site', public.site_link_open('zzzzzzzzzzzz')::text, '{"state": "none"}');
SELECT sl.same('the link opens the site for the office, as Find by site picks it',
  (SELECT concat_ws(' | ', r->>'state', r->>'address', r->'keys', r->'development'->>'name', r->>'secret') FROM (SELECT public.site_link_open((SELECT v FROM sl.kept WHERE k = 'id')) AS r) x),
  'open | 118 Old Quarry Trl, Sampleton, TX | ["118 old quarry trail sampleton tx"] | Old Quarry Ranch | false');

SELECT sl.sign_in('00000000-0000-0000-0000-0000004390a2');
SELECT sl.same('an estimator reads the same id and opens the same site',
  (public.site_link_make('118 Old Quarry Trl', '118 old quarry trail sampleton tx', NULL) = (SELECT v FROM sl.kept WHERE k = 'id'))::text
  || ' ' || (public.site_link_open((SELECT v FROM sl.kept WHERE k = 'id'))->>'state'), 'true open');

-- A login without the tab: the same words for every id, real or not, and no link made.
SELECT sl.sign_in('00000000-0000-0000-0000-0000004390a3');
SELECT sl.same('a login without the tab reads the same answer for a real id and for none',
  public.site_link_open((SELECT v FROM sl.kept WHERE k = 'id'))::text || ' ' || public.site_link_open('zzzzzzzzzzzz')::text,
  '{"state": "not_yours"} {"state": "not_yours"}');
DO $$ BEGIN
  PERFORM public.site_link_make('9 Kiln St', '9 kiln street sampleton tx', NULL);
  RAISE EXCEPTION 'a login without the tab made a link';
EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok: a login without the tab makes no link';
END $$;
SELECT sl.sign_in('00000000-0000-0000-0000-0000004390a5');
SELECT sl.same('a digital twin is a login without the tab', public.site_link_open((SELECT v FROM sl.kept WHERE k = 'id'))::text, '{"state": "not_yours"}');

-- A person in training copies a link that exists and makes none.
SELECT sl.sign_in('00000000-0000-0000-0000-0000004390a4');
SELECT sl.same('a person in training reads a link that exists',
  (public.site_link_make('118 Old Quarry Trl', '118 old quarry trail sampleton tx', NULL) = (SELECT v FROM sl.kept WHERE k = 'id'))::text, 'true');
DO $$ BEGIN
  PERFORM public.site_link_make('9 Kiln St', '9 kiln street sampleton tx', NULL);
  RAISE EXCEPTION 'a person in training made a link';
EXCEPTION WHEN OTHERS THEN
  IF SQLERRM = 'a person in training made a link' THEN RAISE; END IF;
  RAISE NOTICE 'ok: a person in training makes no link';
END $$;
RESET ROLE;
-- The bed's own writes from here are made with a dev signed in: the statement trigger reads the signed-in person, not the role.
SELECT sl.sign_in('00000000-0000-0000-0000-0000004390a0');
SELECT sl.same('one site, one row, in the name of who first made it',
  (SELECT string_agg(address_key || ':' || address || ':' || made_by::text, ' ') FROM public.site_links),
  '118 old quarry trail sampleton tx:118 Old Quarry Trl, Sampleton, TX:00000000-0000-0000-0000-0000004390a1');

-- Two spellings answered Same place are one site.
INSERT INTO public.address_place_answers (key_a, key_b, same) VALUES ('118 old quarry trail sampleton tx', '118 old quarry trail unit b sampleton tx', true);
SELECT sl.sign_in('00000000-0000-0000-0000-0000004390a2');
SET LOCAL ROLE authenticated;
SELECT sl.same('the link opens every spelling that is one place',
  (SELECT string_agg(k, ' + ' ORDER BY k) FROM jsonb_array_elements_text(public.site_link_open((SELECT v FROM sl.kept WHERE k = 'id'))->'keys') AS k),
  '118 old quarry trail sampleton tx + 118 old quarry trail unit b sampleton tx');
RESET ROLE;

-- Secrecy on the site's development: a reader with the tab who holds no signed copy is shown nothing of the site.
INSERT INTO public.site_secrecy (id, development_id, paper_name) VALUES ('00000000-0000-0000-0000-0000004390e1', '00000000-0000-0000-0000-0000004390d1', 'Site secrecy paper');
SET LOCAL ROLE authenticated;
SELECT sl.same('a reader who owes a secret site''s paper is shown nothing of it', public.site_link_open((SELECT v FROM sl.kept WHERE k = 'id'))::text, '{"state": "owes_paper"}');
SELECT sl.sign_in('00000000-0000-0000-0000-0000004390a3');
SELECT sl.same('a secret site is not told apart for a login without the tab', public.site_link_open((SELECT v FROM sl.kept WHERE k = 'id'))::text, '{"state": "not_yours"}');
RESET ROLE;
SELECT sl.sign_in('00000000-0000-0000-0000-0000004390a0');
UPDATE public.site_secrecy SET turned_off_at = now() WHERE id = '00000000-0000-0000-0000-0000004390e1';
SELECT sl.sign_in('00000000-0000-0000-0000-0000004390a2');
SET LOCAL ROLE authenticated;
SELECT sl.same('with secrecy turned off the link opens again', public.site_link_open((SELECT v FROM sl.kept WHERE k = 'id'))->>'state', 'open');
RESET ROLE;

-- Secrecy on another spelling of the same place holds the link too.
INSERT INTO public.site_secrecy (id, address_key, address, paper_name) VALUES ('00000000-0000-0000-0000-0000004390e2', '118 old quarry trail unit b sampleton tx', '118 Old Quarry Trl Unit B, Sampleton, TX', 'Site secrecy paper');
SET LOCAL ROLE authenticated;
SELECT sl.same('secrecy on a spelling that is the same place holds the link', public.site_link_open((SELECT v FROM sl.kept WHERE k = 'id'))::text, '{"state": "owes_paper"}');
RESET ROLE;

-- A development that is removed leaves the link, with no development on it.
DELETE FROM public.site_secrecy;
DELETE FROM public.developments WHERE id = '00000000-0000-0000-0000-0000004390d1';
SELECT sl.same('a link outlives its development', (SELECT (development_id IS NULL)::text FROM public.site_links), 'true');

DO $$ BEGIN RAISE NOTICE 'site_links PASSED'; END $$;
ROLLBACK;
