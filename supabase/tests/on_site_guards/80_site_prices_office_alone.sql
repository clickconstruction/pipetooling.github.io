-- Materials on site: a site's prices and its multiplier are the office's alone (v2.9127, punch list #461).
-- Here, each through RLS as the person named, every one of them on the job's team and the primary its Account Man,
-- so the job's own gate passes for all and only the money gate decides: a dev prices a part on the site and on a lone job and ties two
-- names; a primary, the client-side login, reads no price, writes none and removes none, and still reads the tie,
-- which is a name and not money; a helper reads no price, as before; an assistant reads the prices and may price
-- a part, reads the multiplier and cannot set or undo it; a controller sets the multiplier with its reason, and a
-- number out of range, an empty reason, both scopes at once and a claimed setter are refused; nobody changes an
-- answer in place; a removed price is read by the office and not by a primary, who still reads a removed tie; the
-- controller's undo leaves the answer before it standing. Fixtures made as postgres; everything runs inside one
-- transaction that rolls back. Raises on the first failed assertion; ends with "on_site_guards PASSED".
-- See scripts/pgtest-on-site-guards.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA osl;
CREATE FUNCTION osl.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION '% — got %, wanted %', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- A statement refused with words that hold `want`. Its own writes go with the refusal (a subtransaction).
CREATE FUNCTION osl.refused(label text, stmt text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF position(want IN SQLERRM) = 0 THEN RAISE EXCEPTION '% was refused for another reason: %', label, SQLERRM; END IF;
    RAISE NOTICE 'ok: %', label;
    RETURN;
  END;
  RAISE EXCEPTION '% was allowed', label;
END $$;
-- Sign in as someone (the claims auth.uid() and auth.role() read).
CREATE FUNCTION osl.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- What the bed reads past RLS (as postgres).
CREATE FUNCTION osl.one(q text) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v text; BEGIN EXECUTE q INTO v; RETURN v; END $$;
GRANT USAGE ON SCHEMA osl TO authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA osl TO authenticated, service_role;

-- Who: a dev, a primary, a helper, an assistant, a controller and a master technician, all on the job's team,
-- and the primary the Account Man of both jobs.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000009127d1', 'dev@ledger.test'),
  ('00000000-0000-0000-0000-0000009127d2', 'primary@ledger.test'),
  ('00000000-0000-0000-0000-0000009127d3', 'helper@ledger.test'),
  ('00000000-0000-0000-0000-0000009127d4', 'assistant@ledger.test'),
  ('00000000-0000-0000-0000-0000009127d5', 'controller@ledger.test'),
  ('00000000-0000-0000-0000-0000009127d6', 'leader@ledger.test');
INSERT INTO public.users (id, email, name, role) VALUES
  ('00000000-0000-0000-0000-0000009127d1', 'dev@ledger.test', 'Ledger Dev', 'dev'),
  ('00000000-0000-0000-0000-0000009127d2', 'primary@ledger.test', 'Ledger Primary', 'primary'),
  ('00000000-0000-0000-0000-0000009127d3', 'helper@ledger.test', 'Ledger Helper', 'helpers'),
  ('00000000-0000-0000-0000-0000009127d4', 'assistant@ledger.test', 'Ledger Assistant', 'assistant'),
  ('00000000-0000-0000-0000-0000009127d5', 'controller@ledger.test', 'Ledger Controller', 'controller'),
  ('00000000-0000-0000-0000-0000009127d6', 'leader@ledger.test', 'Ledger Leader', 'master_technician')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name;

-- Where: one job on a site, and one job on no site.
INSERT INTO public.service_types (id, name, ledger_job_prefix) VALUES ('00000000-0000-0000-0000-0000009127f1', 'Ledger bed work', 'JL');
INSERT INTO public.developments (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-0000009127f2', '00000000-0000-0000-0000-0000009127d1', 'Ledger bed site');
-- A primary reads only the jobs they are the Account Man for (primary_scope_jobs_ledger), so the primary is that
-- on both jobs: the client-side login that can reach the job, which is the one the change is about.
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, account_manager_user_id, account_manager_relationship) VALUES
  ('00000000-0000-0000-0000-0000009127a1', '00000000-0000-0000-0000-0000009127d1', '00000000-0000-0000-0000-0000009127f1', 'Ledger job on the site', '91271', '00000000-0000-0000-0000-0000009127d2', 'primary'),
  ('00000000-0000-0000-0000-0000009127a2', '00000000-0000-0000-0000-0000009127d1', '00000000-0000-0000-0000-0000009127f1', 'Ledger job on no site', '91272', '00000000-0000-0000-0000-0000009127d2', 'primary');
UPDATE public.jobs_ledger SET development_id = '00000000-0000-0000-0000-0000009127f2' WHERE id = '00000000-0000-0000-0000-0000009127a1';
INSERT INTO public.jobs_ledger_team_members (job_id, user_id)
  SELECT j.id, u.id
    FROM (VALUES ('00000000-0000-0000-0000-0000009127a1'::uuid), ('00000000-0000-0000-0000-0000009127a2'::uuid)) AS j(id),
         (VALUES ('00000000-0000-0000-0000-0000009127d2'::uuid), ('00000000-0000-0000-0000-0000009127d3'::uuid),
                 ('00000000-0000-0000-0000-0000009127d4'::uuid), ('00000000-0000-0000-0000-0000009127d5'::uuid),
                 ('00000000-0000-0000-0000-0000009127d6'::uuid)) AS u(id);

-- ---------------------------------------------------------------------------------------------------------------
-- 1. A dev prices a part on the site and on the lone job, and says two names are one part.
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d1');
SET LOCAL ROLE authenticated;
INSERT INTO public.on_site_prices (development_id, row_key, row_name, kind, unit_price) VALUES
  ('00000000-0000-0000-0000-0000009127f2', 'words:2 pvc 90', '2 PVC 90', 'price', 4.5);
INSERT INTO public.on_site_prices (job_id, row_key, row_name, kind, unit_price) VALUES
  ('00000000-0000-0000-0000-0000009127a2', 'words:3 pvc tee', '3 PVC tee', 'price', 7.25);
INSERT INTO public.on_site_part_ties (job_id, a_key, b_key, a_name, b_name, verdict) VALUES
  ('00000000-0000-0000-0000-0000009127a2', 'words:2 pvc 90', 'words:2 inch 90', '2 PVC 90', '2 inch 90', 'same');
SELECT osl.same('a dev reads both prices', (SELECT count(*)::text FROM public.on_site_prices), '2');
SELECT osl.same('a dev reads the money of a site''s materials', public.on_site_can_read_money()::text, 'true');
SELECT osl.same('a dev may set the multiplier', public.on_site_can_set_multiplier()::text, 'true');

-- ---------------------------------------------------------------------------------------------------------------
-- 2. A primary who is the job's Account Man, the client-side login: no price is read, written or removed. A tie is a name.
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d2');
SELECT osl.same('a primary who is the Account Man still passes the job''s own gate', public.on_site_can_read_ties(NULL, '00000000-0000-0000-0000-0000009127a2')::text, 'true');
SELECT osl.same('that primary passes the site''s gate too', public.on_site_can_read_ties('00000000-0000-0000-0000-0000009127f2', NULL)::text, 'true');
SELECT osl.same('a primary does not read the money', public.on_site_can_read_money()::text, 'false');
SELECT osl.same('a primary reads no site price', (SELECT count(*)::text FROM public.on_site_prices), '0');
SELECT osl.same('a primary still reads a tie, which is a name', (SELECT count(*)::text FROM public.on_site_part_ties), '1');
SELECT osl.refused('a primary cannot price a part on the site', $q$INSERT INTO public.on_site_prices (development_id, row_key, row_name, kind, unit_price) VALUES ('00000000-0000-0000-0000-0000009127f2', 'words:4 pvc cap', '4 PVC cap', 'price', 1)$q$, 'row-level security');
SELECT osl.refused('a primary cannot price a part on a lone job', $q$INSERT INTO public.on_site_prices (job_id, row_key, row_name, kind, unit_price) VALUES ('00000000-0000-0000-0000-0000009127a2', 'words:4 pvc cap', '4 PVC cap', 'price', 1)$q$, 'row-level security');
DELETE FROM public.on_site_prices;
SELECT osl.same('a primary''s delete removes no price', osl.one($q$SELECT count(*)::text FROM public.on_site_prices$q$), '2');
SELECT osl.same('a primary reads no multiplier', (SELECT count(*)::text FROM public.on_site_multipliers), '0');
SELECT osl.refused('a primary cannot set a multiplier', $q$INSERT INTO public.on_site_multipliers (development_id, multiplier, why) VALUES ('00000000-0000-0000-0000-0000009127f2', 3, 'a primary''s number')$q$, 'row-level security');

-- A helper on the crew reads no price, as before the change.
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d3');
SELECT osl.same('a helper reads no site price', (SELECT count(*)::text FROM public.on_site_prices), '0');
SELECT osl.same('a helper reads no multiplier', (SELECT count(*)::text FROM public.on_site_multipliers), '0');
SELECT osl.refused('a helper cannot set a multiplier', $q$INSERT INTO public.on_site_multipliers (development_id, multiplier, why) VALUES ('00000000-0000-0000-0000-0000009127f2', 3, 'a helper''s number')$q$, 'row-level security');

-- ---------------------------------------------------------------------------------------------------------------
-- 3. The office reads the money. An assistant and a leader read the multiplier locked.
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d4');
SELECT osl.same('an assistant reads both prices', (SELECT count(*)::text FROM public.on_site_prices), '2');
INSERT INTO public.on_site_prices (development_id, row_key, row_name, kind, unit_price) VALUES
  ('00000000-0000-0000-0000-0000009127f2', 'words:4 pvc cap', '4 PVC cap', 'price', 1.1);
SELECT osl.same('an assistant may price a part', osl.one($q$SELECT count(*)::text || ' · ' || max(right(by_user_id::text, 2)) FROM public.on_site_prices WHERE row_key = 'words:4 pvc cap'$q$), '1 · d4');
SELECT osl.same('an assistant may not set the multiplier', public.on_site_can_set_multiplier()::text, 'false');
SELECT osl.refused('an assistant cannot set a multiplier', $q$INSERT INTO public.on_site_multipliers (development_id, multiplier, why) VALUES ('00000000-0000-0000-0000-0000009127f2', 3, 'an assistant''s number')$q$, 'row-level security');
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d6');
SELECT osl.same('a leader reads the prices', (SELECT count(*)::text FROM public.on_site_prices), '3');
SELECT osl.refused('a leader cannot set a multiplier', $q$INSERT INTO public.on_site_multipliers (development_id, multiplier, why) VALUES ('00000000-0000-0000-0000-0000009127f2', 3, 'a leader''s number')$q$, 'row-level security');

-- ---------------------------------------------------------------------------------------------------------------
-- 4. A controller sets the multiplier, with its reason. What the table itself refuses.
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d5');
INSERT INTO public.on_site_multipliers (development_id, multiplier, why, at) VALUES
  ('00000000-0000-0000-0000-0000009127f2', 2.5, 'freight and handling, by the bed', now() - interval '1 hour');
INSERT INTO public.on_site_multipliers (development_id, multiplier, why) VALUES
  ('00000000-0000-0000-0000-0000009127f2', 3, 'the bid''s allowances, by the bed');
INSERT INTO public.on_site_multipliers (job_id, multiplier, why) VALUES
  ('00000000-0000-0000-0000-0000009127a2', 1.25, 'a lone job, by the bed');
SELECT osl.same('the newest answer of the site is the one read, stamped with who set it', osl.one($q$SELECT multiplier::text || ' · ' || right(by_user_id::text, 2) FROM public.on_site_multipliers WHERE development_id = '00000000-0000-0000-0000-0000009127f2' ORDER BY at DESC LIMIT 1$q$), '3.00 · d5');
SELECT osl.refused('a multiplier of nothing is refused', $q$INSERT INTO public.on_site_multipliers (development_id, multiplier, why) VALUES ('00000000-0000-0000-0000-0000009127f2', 0, 'nothing')$q$, 'on_site_multipliers_range_check');
SELECT osl.refused('a multiplier over twenty is refused', $q$INSERT INTO public.on_site_multipliers (development_id, multiplier, why) VALUES ('00000000-0000-0000-0000-0000009127f2', 20.01, 'too much')$q$, 'on_site_multipliers_range_check');
SELECT osl.refused('a number with no reason is not kept', $q$INSERT INTO public.on_site_multipliers (development_id, multiplier, why) VALUES ('00000000-0000-0000-0000-0000009127f2', 3, '   ')$q$, 'on_site_multipliers_len_check');
SELECT osl.refused('a site and a job at once are refused', $q$INSERT INTO public.on_site_multipliers (development_id, job_id, multiplier, why) VALUES ('00000000-0000-0000-0000-0000009127f2', '00000000-0000-0000-0000-0000009127a2', 3, 'both')$q$, 'on_site_multipliers_scope_check');
SELECT osl.refused('an answer in another person''s name is refused', $q$INSERT INTO public.on_site_multipliers (development_id, multiplier, why, by_user_id) VALUES ('00000000-0000-0000-0000-0000009127f2', 3, 'claimed', '00000000-0000-0000-0000-0000009127d1')$q$, 'row-level security');
SELECT osl.refused('nobody changes an answer in place', $q$UPDATE public.on_site_multipliers SET multiplier = 5$q$, 'permission denied');
SELECT osl.refused('nobody changes a price in place', $q$UPDATE public.on_site_prices SET unit_price = 5$q$, 'permission denied');

-- The office reads it; only a dev or a controller takes it off.
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d4');
SELECT osl.same('an assistant reads the multipliers', (SELECT count(*)::text FROM public.on_site_multipliers), '3');
DELETE FROM public.on_site_multipliers;
SELECT osl.same('an assistant''s delete undoes no answer', osl.one($q$SELECT count(*)::text FROM public.on_site_multipliers$q$), '3');
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d2');
SELECT osl.same('a primary still reads no multiplier', (SELECT count(*)::text FROM public.on_site_multipliers), '0');
DELETE FROM public.on_site_multipliers;
SELECT osl.same('a primary''s delete undoes no answer', osl.one($q$SELECT count(*)::text FROM public.on_site_multipliers$q$), '3');

-- Undo takes the newest answer off, and the one before it stands again.
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d5');
DELETE FROM public.on_site_multipliers
 WHERE id = (SELECT id FROM public.on_site_multipliers WHERE development_id = '00000000-0000-0000-0000-0000009127f2' ORDER BY at DESC LIMIT 1);
SELECT osl.same('after an undo the answer before it stands', osl.one($q$SELECT multiplier::text || ' · ' || why FROM public.on_site_multipliers WHERE development_id = '00000000-0000-0000-0000-0000009127f2' ORDER BY at DESC LIMIT 1$q$), '2.50 · freight and handling, by the bed');

-- ---------------------------------------------------------------------------------------------------------------
-- 5. A removed price is the office's to read. A removed tie is still read by whoever may tie.
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d1');
DELETE FROM public.on_site_prices WHERE job_id = '00000000-0000-0000-0000-0000009127a2';
DELETE FROM public.on_site_part_ties WHERE job_id = '00000000-0000-0000-0000-0000009127a2';
SELECT osl.same('a dev reads the price and the tie taken off', (SELECT string_agg(answer, ',' ORDER BY answer) FROM public.on_site_removed_answers), 'price,tie');
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d4');
SELECT osl.same('an assistant reads both too', (SELECT string_agg(answer, ',' ORDER BY answer) FROM public.on_site_removed_answers), 'price,tie');
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d2');
SELECT osl.same('a primary reads the tie taken off and never the price', (SELECT COALESCE(string_agg(answer, ',' ORDER BY answer), 'none') FROM public.on_site_removed_answers), 'tie');
SELECT osl.as_user('00000000-0000-0000-0000-0000009127d3');
SELECT osl.same('a helper reads neither', (SELECT COALESCE(string_agg(answer, ',' ORDER BY answer), 'none') FROM public.on_site_removed_answers), 'none');
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'on_site_guards PASSED'; END $$;
ROLLBACK;
