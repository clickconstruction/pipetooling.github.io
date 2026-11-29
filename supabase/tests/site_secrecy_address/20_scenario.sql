-- A development's site also takes the jobs at its address (punch list #439, piece 4, migration
-- *_site_secrecy_takes_its_address). A development's addresses are the cleaned keys of its jobs and bids that open on
-- a street number, with the Same place answers followed. Turning secrecy on for the development puts the site's
-- paper on its own jobs and on every job at one of those addresses: one written another way, one in another
-- development, one at the address of a bid. A neighbour, a unit nobody answered, and a job written like a member that
-- has no street number take nothing. A new job made at the address takes the paper by the trigger. A job readdressed
-- away loses it and gets the same row back. A member whose address changes moves what the site reaches. A member that
-- leaves takes its address with it. A bid readdressed, taken out, put back or deleted does the same. One signature
-- opens every job the site reaches. Turning off takes the paper off all of them. An address's own site reaches what
-- it reached. Fixtures are written as postgres; the presses run as each user; everything rolls back. Raises on the
-- first failed assertion; ends with "site_secrecy_address PASSED". See scripts/pgtest-site-secrecy-address.sh.
-- Never against prod. Every person, job, development and address is made up.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA sa;
CREATE FUNCTION sa.id(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000004395' || p)::uuid $$;
CREATE FUNCTION sa.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION sa.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION sa.signed_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
-- What one user is told about one job, as one line: closed to me | shut to me | in the shut set | in the closed set.
CREATE FUNCTION sa.told(p_job uuid) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN public.job_closed_to_me(p_job) THEN 't' ELSE 'f' END
    || CASE WHEN public.job_shut_to_me(p_job) THEN 't' ELSE 'f' END
    || CASE WHEN p_job = ANY (public.jobs_shut_to_me()) THEN 't' ELSE 'f' END
    || CASE WHEN p_job = ANY (public.jobs_closed_to_me()) THEN 't' ELSE 'f' END
$$;
-- The jobs that carry a live row of one site, by their numbers.
CREATE FUNCTION sa.jobs_of(p_site uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(j.hcp_number, ', ' ORDER BY j.hcp_number), 'none')
  FROM public.job_required_papers r JOIN public.jobs_ledger j ON j.id = r.job_id
  WHERE r.site_secrecy_id = p_site AND r.removed_at IS NULL
$$;
GRANT USAGE ON SCHEMA sa TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA sa TO authenticated, anon, service_role;

-- Dana is the office and Marcus the jobs' master. Hector helps: he is on a job in the ranch, on one at its address
-- that is in no development, and on the one at the address of the ranch's bid.
INSERT INTO auth.users (id, email) VALUES
  (sa.id('01'), 'dana@sitesecrecyaddress.test'), (sa.id('02'), 'marcus@sitesecrecyaddress.test'), (sa.id('04'), 'hector@sitesecrecyaddress.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, is_sample, archived_at, login_attached_at) VALUES
  (sa.id('01'), 'dana@sitesecrecyaddress.test', 'Dana Office Ssa', 'assistant', false, false, false, NULL, now()),
  (sa.id('02'), 'marcus@sitesecrecyaddress.test', 'Marcus Master Ssa', 'master_technician', false, false, false, NULL, now()),
  (sa.id('04'), 'hector@sitesecrecyaddress.test', 'Hector Helper Ssa', 'helpers', false, false, false, NULL, now())
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only,
    is_digital_twin = EXCLUDED.is_digital_twin, is_sample = EXCLUDED.is_sample, archived_at = EXCLUDED.archived_at,
    login_attached_at = EXCLUDED.login_attached_at;
INSERT INTO public.people (id, master_user_id, kind, name, account_user_id) VALUES
  (sa.id('21'), sa.id('02'), 'assistant', 'Dana Office Ssa', sa.id('01')),
  (sa.id('22'), sa.id('02'), 'master_technician', 'Marcus Master Ssa', sa.id('02')),
  (sa.id('24'), sa.id('02'), 'helper', 'Hector Helper Ssa', sa.id('04'));

INSERT INTO public.developments (id, name, master_user_id) VALUES
  (sa.id('d1'), 'ZZ Test Address Ranch', sa.id('02')),
  (sa.id('d2'), 'ZZ Test Other Place', sa.id('02')),
  (sa.id('d3'), 'ZZ Test Empty Place', sa.id('02'));
INSERT INTO public.service_types (id, name) VALUES (sa.id('f9'), 'Site Secrecy Address Bed Work');
-- T101, T102 and T140 are in the ranch. T140 is written with no street number. T110 is T101's address written
-- another way, in no development. T111 is at that address too, in another development. T120 is the neighbour. T130
-- is at the address of the ranch's one bid. T141 is written as T140 is, outside the ranch. T150 is a unit at T101's
-- address, which is another key until someone answers Same place. T900 is nowhere near any of it.
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, job_address, development_id) VALUES
  (sa.id('41'), sa.id('02'), sa.id('f9'), 'ZZ Test Ranch Barn', 'T101', '118 Old Quarry Trl, Sampleton, TX', sa.id('d1')),
  (sa.id('42'), sa.id('02'), sa.id('f9'), 'ZZ Test Ranch House', 'T102', '120 Old Quarry Trl, Sampleton, TX', sa.id('d1')),
  (sa.id('43'), sa.id('02'), sa.id('f9'), 'ZZ Test Barn Service Call', 'T110', '118 OLD QUARRY TRAIL  Sampleton TX 78701', NULL),
  (sa.id('44'), sa.id('02'), sa.id('f9'), 'ZZ Test Barn Other Place', 'T111', '118 Old Quarry Trl, Sampleton, TX', sa.id('d2')),
  (sa.id('45'), sa.id('02'), sa.id('f9'), 'ZZ Test Neighbour', 'T120', '119 Old Quarry Trl, Sampleton, TX', NULL),
  (sa.id('46'), sa.id('02'), sa.id('f9'), 'ZZ Test Court Job', 'T130', '300 Example Ct, Springfield', NULL),
  (sa.id('47'), sa.id('02'), sa.id('f9'), 'ZZ Test Ranch No Number', 'T140', 'Old Quarry Ranch', sa.id('d1')),
  (sa.id('48'), sa.id('02'), sa.id('f9'), 'ZZ Test No Number Outside', 'T141', 'Old Quarry Ranch', NULL),
  (sa.id('49'), sa.id('02'), sa.id('f9'), 'ZZ Test Barn Unit', 'T150', '118 Old Quarry Trl Unit B, Sampleton, TX', NULL),
  (sa.id('4a'), sa.id('02'), sa.id('f9'), 'ZZ Test Elsewhere', 'T900', '9 Elsewhere Ln', NULL);
INSERT INTO public.bids (id, created_by, service_type_id, project_name, address, development_id) VALUES
  (sa.id('b1'), sa.id('02'), sa.id('f9'), 'ZZ Test Ranch Court Bid', '300 Example Ct, Springfield', sa.id('d1'));
INSERT INTO public.jobs_ledger_team_members (job_id, user_id) VALUES
  (sa.id('41'), sa.id('04')), (sa.id('43'), sa.id('04')), (sa.id('46'), sa.id('04'))
  ON CONFLICT DO NOTHING;

INSERT INTO public.contract_templates (id, name) VALUES (sa.id('60'), 'Site secrecy address bed packet');
INSERT INTO public.contract_template_documents (id, template_id, document_name, book_body_html, book_body_format) VALUES
  (sa.id('61'), sa.id('60'), 'Site secrecy paper', '<p>Say nothing of this place.</p>', 'html');

-- 1 · What was made: an internal function granted to nobody, a trigger on bids, and the jobs' trigger as it was.
SELECT sa.same('the development''s keys are granted to nobody signed in',
  concat_ws(' ', has_function_privilege('authenticated', 'public.site_secrecy_development_keys(uuid)', 'EXECUTE')::text, has_function_privilege('anon', 'public.site_secrecy_development_keys(uuid)', 'EXECUTE')::text, has_function_privilege('authenticated', 'public.site_secrecy_sync(uuid, uuid)', 'EXECUTE')::text, has_function_privilege('authenticated', 'public.site_secrecy_on_bid_change()', 'EXECUTE')::text),
  'false false false false');
SELECT sa.same('the office still asks what a press would reach, and nobody signed out does',
  concat_ws(' ', has_function_privilege('authenticated', 'public.site_secrecy_preview(uuid, text)', 'EXECUTE')::text, has_function_privilege('anon', 'public.site_secrecy_preview(uuid, text)', 'EXECUTE')::text),
  'true false');
SELECT sa.same('bids has the one new trigger',
  (SELECT count(*)::text FROM pg_trigger t WHERE t.tgrelid = 'public.bids'::regclass AND t.tgname = 'site_secrecy_bid_sync' AND NOT t.tgisinternal), '1');
SELECT sa.same('it fires on an insert, a delete, and a change of the address or the development',
  (SELECT (position('AFTER INSERT OR DELETE OR UPDATE OF address, development_id' IN pg_get_triggerdef(t.oid)) > 0)::text FROM pg_trigger t WHERE t.tgrelid = 'public.bids'::regclass AND t.tgname = 'site_secrecy_bid_sync'), 'true');
SELECT sa.same('the jobs'' trigger is as it was made',
  (SELECT (position('AFTER INSERT OR UPDATE OF job_address, development_id' IN pg_get_triggerdef(t.oid)) > 0)::text FROM pg_trigger t WHERE t.tgrelid = 'public.jobs_ledger'::regclass AND t.tgname = 'site_secrecy_job_sync'), 'true');

-- 2 · A development's addresses: its jobs' and its bid's, by their cleaned keys. The member with no street number
--     lends none.
SELECT sa.same('the ranch''s addresses are its two numbered jobs'' and its bid''s',
  (SELECT string_agg(k, ' | ' ORDER BY k) FROM unnest(public.site_secrecy_development_keys(sa.id('d1'))) AS k),
  '118 old quarry trail sampleton tx | 120 old quarry trail sampleton tx | 300 example court springfield');
SELECT sa.same('a development with nothing in it has none', cardinality(public.site_secrecy_development_keys(sa.id('d3')))::text, '0');
SELECT sa.same('and no development has none', cardinality(public.site_secrecy_development_keys(NULL))::text, '0');

-- 3 · What a press would reach, before it. Three jobs in the ranch and three at its addresses outside it.
SELECT sa.as_user(sa.id('01'));
SET LOCAL ROLE authenticated;
SELECT sa.same('the ranch reaches six jobs, three of them outside the development',
  (SELECT concat_ws(' ', p->>'jobs', p->>'outside_jobs') FROM (SELECT public.site_secrecy_preview(sa.id('d1'), NULL) AS p) x), '6 3');
SELECT sa.same('an address''s own site counts as it did, and says nothing of a development',
  (SELECT concat_ws(' ', p->>'jobs', coalesce(p->>'outside_jobs', 'no word')) FROM (SELECT public.site_secrecy_preview(NULL, '9 Elsewhere Ln') AS p) x), '1 no word');
SELECT sa.same('a development with nothing in it reaches nothing',
  (SELECT concat_ws(' ', p->>'jobs', p->>'outside_jobs') FROM (SELECT public.site_secrecy_preview(sa.id('d3'), NULL) AS p) x), '0 0');
RESET ROLE;
SELECT sa.same('it asks the office and Hector, who is on a job in the ranch and on two at its addresses',
  ((public.site_secrecy_preview(sa.id('d1'), NULL)->>'people')::int - (
    SELECT count(*) FROM public.users u
    WHERE u.role::text IN ('dev', 'master_technician', 'assistant', 'controller') AND u.archived_at IS NULL AND u.login_attached_at IS NOT NULL
      AND NOT u.is_digital_twin AND NOT u.is_sample AND NOT u.is_walk_tester))::text,
  '1');
SELECT sa.same('looking wrote nothing', (SELECT count(*)::text FROM public.site_secrecy) || ' ' || (SELECT count(*)::text FROM public.job_required_papers WHERE job_id IN (sa.id('41'), sa.id('43'), sa.id('44'), sa.id('46'))), '0 0');

-- 4 · Dana turns secrecy on for the ranch. Its three jobs take the paper, and so do the three at its addresses.
SELECT sa.same('turning it on puts the paper on six jobs',
  (SELECT concat_ws(' ', r->>'added', r->>'jobs') FROM (SELECT public.site_secrecy_turn_on(sa.id('d1'), NULL, sa.id('61')) AS r) x), '6 6');
CREATE TEMP TABLE sa_site AS SELECT s.id FROM public.site_secrecy s WHERE s.development_id = sa.id('d1');
SELECT sa.same('the ranch''s jobs, the other spelling, the one in another development and the one at the bid''s address',
  sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T130, T140');
SELECT sa.same('the neighbour, the unit nobody answered, the job written like the member with no number, and the far one take nothing',
  (SELECT count(*)::text FROM public.job_required_papers r WHERE r.job_id IN (sa.id('45'), sa.id('48'), sa.id('49'), sa.id('4a'))), '0');
SELECT sa.same('pressed again, it is left on and nothing is added',
  (SELECT concat_ws(' ', r->>'added', r->>'jobs') FROM (SELECT public.site_secrecy_turn_on(sa.id('d1'), NULL, sa.id('61')) AS r) x), '0 6');

-- 5 · A person who has not signed is shut out of the jobs at the address too, and one signature opens them all.
SELECT sa.as_user(sa.id('04'));
SELECT sa.same('Hector is shut out of the job in the ranch, the one written another way and the one at the bid''s address',
  concat_ws(' ', sa.told(sa.id('41')), sa.told(sa.id('43')), sa.told(sa.id('46'))), 'tttt tttt tttt');
SELECT sa.same('and not of the neighbour', sa.told(sa.id('45')), 'ffff');
-- Hector's own press, from the job that is in no development.
CREATE TEMP TABLE sa_copy AS SELECT public.job_paper_start((SELECT (m->'papers'->0->>'id')::uuid FROM (SELECT public.job_papers_mine(sa.id('43')) AS m) x)) AS id;
SELECT sa.same('he starts his copy from the job outside the development', ((SELECT id FROM sa_copy) IS NOT NULL)::text, 'true');
UPDATE public.person_contract_documents SET status = 'signed', signed_at = public.app_today() WHERE id = (SELECT id FROM sa_copy);
SELECT sa.as_user(sa.id('04'));
SELECT sa.same('signed once, he opens every job the site reaches',
  concat_ws(' ', sa.told(sa.id('41')), sa.told(sa.id('42')), sa.told(sa.id('43')), sa.told(sa.id('44')), sa.told(sa.id('46'))), 'ffff ffff ffff ffff ffff');
SELECT sa.same('he holds one copy', (SELECT count(*)::text FROM public.person_contract_documents d WHERE d.person_id = sa.id('24')), '1');
SELECT sa.as_user(sa.id('01'));
SELECT sa.same('Dana owes the paper on the job outside the development and keeps her reads', sa.told(sa.id('43')), 'tfft');
SELECT sa.signed_out();

-- 6 · A new job made at one of the ranch's addresses, with no development picked, takes the paper by the trigger.
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, job_address, development_id) VALUES
  (sa.id('4b'), sa.id('02'), sa.id('f9'), 'ZZ Test House Service Call', 'T160', '120 Old Quarry Trail, Sampleton TX', NULL);
SELECT sa.same('a job made at the address takes the paper', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T130, T140, T160');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, job_address, development_id) VALUES
  (sa.id('4d'), sa.id('02'), sa.id('f9'), 'ZZ Test Far Field', 'T901', '7 Far Field Rd', NULL);
SELECT sa.same('a job made anywhere else takes nothing', (SELECT count(*)::text FROM public.job_required_papers r WHERE r.job_id = sa.id('4d')), '0');

-- 7 · A job outside the development that is readdressed away loses its row, and gets the same row back.
CREATE TEMP TABLE sa_row AS SELECT r.id FROM public.job_required_papers r WHERE r.job_id = sa.id('43') AND r.site_secrecy_id = (SELECT id FROM sa_site) AND r.removed_at IS NULL;
UPDATE public.jobs_ledger SET job_address = '500 Other Rd, Sampleton, TX' WHERE id = sa.id('43');
SELECT sa.same('readdressed away, its row is off', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T111, T130, T140, T160');
UPDATE public.jobs_ledger SET job_name = 'ZZ Test Barn Service Call renamed' WHERE id = sa.id('43');
SELECT sa.same('a change that is not its address or its development touches nothing', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T111, T130, T140, T160');
UPDATE public.jobs_ledger SET job_address = '118 Old Quarry Trl, Sampleton, TX' WHERE id = sa.id('43');
SELECT sa.same('readdressed back: the same row is on again, not a new one',
  sa.jobs_of((SELECT id FROM sa_site)) || ' | ' || (SELECT (r.removed_at IS NULL)::text FROM public.job_required_papers r JOIN sa_row x ON x.id = r.id) || ' | ' || (SELECT count(*)::text FROM public.job_required_papers r WHERE r.job_id = sa.id('43')),
  'T101, T102, T110, T111, T130, T140, T160 | true | 1');

-- 8 · A job in the ranch that is readdressed moves what the site reaches: the old address is let go, the new one taken.
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, job_address, development_id) VALUES
  (sa.id('4c'), sa.id('02'), sa.id('f9'), 'ZZ Test New House Service Call', 'T161', '140 Old Quarry Trl, Sampleton, TX', NULL);
SELECT sa.same('a job at an address the ranch does not have yet takes nothing', (SELECT count(*)::text FROM public.job_required_papers r WHERE r.job_id = sa.id('4c')), '0');
UPDATE public.jobs_ledger SET job_address = '140 Old Quarry Trl, Sampleton, TX' WHERE id = sa.id('42');
SELECT sa.same('the ranch''s job moved to 140: the job at 120 is let go and the job at 140 is taken',
  sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T130, T140, T161');

-- 9 · A job that leaves the ranch takes its address with it, and brings it back.
UPDATE public.jobs_ledger SET development_id = NULL WHERE id = sa.id('41');
SELECT sa.same('the barn left the ranch: no job at its address is reached any more', sa.jobs_of((SELECT id FROM sa_site)), 'T102, T130, T140, T161');
UPDATE public.jobs_ledger SET development_id = sa.id('d1') WHERE id = sa.id('41');
SELECT sa.same('the barn is back, and so are the jobs at its address', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T130, T140, T161');
SELECT sa.as_user(sa.id('04'));
SELECT sa.same('Hector''s one signature still opens them', concat_ws(' ', sa.told(sa.id('41')), sa.told(sa.id('43')), sa.told(sa.id('4c'))), 'ffff ffff ffff');
SELECT sa.signed_out();

-- 10 · The ranch's bid lends its address, and takes it away.
UPDATE public.bids SET address = '301 Example Ct, Springfield' WHERE id = sa.id('b1');
SELECT sa.same('the bid readdressed: the job at its old address is let go', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T140, T161');
UPDATE public.bids SET address = '300 Example Ct, Springfield' WHERE id = sa.id('b1');
SELECT sa.same('and taken again when it comes back', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T130, T140, T161');
UPDATE public.bids SET development_id = NULL WHERE id = sa.id('b1');
SELECT sa.same('the bid taken out of the ranch: let go', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T140, T161');
UPDATE public.bids SET development_id = sa.id('d1') WHERE id = sa.id('b1');
SELECT sa.same('put back: taken', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T130, T140, T161');
UPDATE public.bids SET project_name = 'ZZ Test Ranch Court Bid renamed' WHERE id = sa.id('b1');
SELECT sa.same('a change of a bid that is not its address or its development touches nothing', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T130, T140, T161');
DELETE FROM public.bids WHERE id = sa.id('b1');
SELECT sa.same('the bid deleted: let go', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T140, T161');

-- 11 · A Same place answer joins a unit's spelling to the ranch's address, and Undo takes it off again.
INSERT INTO public.address_place_answers (key_a, key_b, same) VALUES ('118 old quarry trail sampleton tx', '118 old quarry trail unit b sampleton tx', true);
SELECT sa.same('answered Same place, the unit is at the site', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T140, T150, T161');
DELETE FROM public.address_place_answers WHERE key_a = '118 old quarry trail sampleton tx' AND key_b = '118 old quarry trail unit b sampleton tx';
SELECT sa.same('the answer undone, it is not', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T140, T161');

-- 12 · A member with no street number never spread the paper to a job written the same way.
SELECT sa.same('the job written like the ranch''s unnumbered member never took a row, live or taken off',
  (SELECT count(*)::text FROM public.job_required_papers r WHERE r.job_id = sa.id('48')), '0');

-- 13 · Turning it off takes the paper off every job the site reached. On again, the same site comes back.
SELECT sa.as_user(sa.id('01'));
SELECT public.site_secrecy_turn_off((SELECT id FROM sa_site));
SELECT sa.same('turned off: no job carries the ranch''s paper', sa.jobs_of((SELECT id FROM sa_site)), 'none');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, job_address, development_id) VALUES
  (sa.id('4e'), sa.id('02'), sa.id('f9'), 'ZZ Test Barn Later Call', 'T170', '118 Old Quarry Trl, Sampleton, TX', NULL);
SELECT sa.same('a job made at the address while it is off takes nothing', (SELECT count(*)::text FROM public.job_required_papers r WHERE r.job_id = sa.id('4e')), '0');
SELECT sa.same('on again: the same site, with the job made while it was off among its seven',
  (SELECT ((r->>'id')::uuid = (SELECT id FROM sa_site))::text || ' ' || (r->>'jobs') FROM (SELECT public.site_secrecy_turn_on(sa.id('d1'), NULL, sa.id('61')) AS r) x), 'true 7');
SELECT sa.same('the jobs it reaches', sa.jobs_of((SELECT id FROM sa_site)), 'T101, T102, T110, T111, T140, T161, T170');
SELECT sa.as_user(sa.id('04'));
SELECT sa.same('Hector, who signed before, opens the job at the address he never saw', sa.told(sa.id('4e')), 'ffff');
SELECT sa.signed_out();

-- 14 · An address's own site reaches what it reached: its key, and nothing by a development.
SELECT sa.as_user(sa.id('01'));
SELECT sa.same('turning it on for an address reaches the job at it',
  (SELECT concat_ws(' ', r->>'added', r->>'jobs') FROM (SELECT public.site_secrecy_turn_on(NULL, '9 Elsewhere Ln', sa.id('61')) AS r) x), '1 1');
SELECT sa.same('and no job of the ranch', sa.jobs_of((SELECT s.id FROM public.site_secrecy s WHERE s.address_key IS NOT NULL AND s.turned_off_at IS NULL)), 'T900');
SELECT sa.signed_out();

-- 15 · What a plain read of jobs costs. The fence asks jobs_shut_to_me once a statement, as it did, and the read
--      never works out an address key: a key is worked out when a site is turned on, when a job, a bid or an answer
--      changes, and never when a job is read.
CREATE FUNCTION sa.plan_of(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_line text; v_out text := '';
BEGIN
  FOR v_line IN EXECUTE 'EXPLAIN (VERBOSE, COSTS OFF) ' || p_sql LOOP v_out := v_out || v_line || E'\n'; END LOOP;
  RETURN v_out;
END $$;
CREATE TABLE sa.plan (plan text);
GRANT EXECUTE ON FUNCTION sa.plan_of(text) TO authenticated;
GRANT INSERT ON sa.plan TO authenticated;
SELECT sa.as_user(sa.id('04'));
SET LOCAL ROLE authenticated;
INSERT INTO sa.plan SELECT sa.plan_of('SELECT id FROM public.jobs_ledger');
RESET ROLE;
SELECT sa.signed_out();
SELECT sa.same('a helper''s read of jobs asks the fence''s set once, in an InitPlan, and never calls address_key',
  concat_ws(' ', (position('InitPlan' IN (SELECT plan FROM sa.plan)) > 0)::text, (position('jobs_shut_to_me' IN (SELECT plan FROM sa.plan)) > 0)::text, (position('address_key' IN (SELECT plan FROM sa.plan)) > 0)::text),
  'true true false');

DO $$ BEGIN RAISE NOTICE 'site_secrecy_address PASSED'; END $$;
ROLLBACK;
