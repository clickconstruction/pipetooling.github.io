-- Jobs, who may read one worked out once per read (v2.9912, migration *_job_reads_once): the eight read policies on
-- jobs_ledger and its five child tables call their role helpers inside a subquery, and the crew's two tests on the
-- job's row ask a set. The probe: the policies read that way and none is left bare; the two set functions answer
-- what the two row functions answer, job by job, for every person here; each person reads the rows they read before
-- and no others, a job shut for a paper included; and a read of every job runs the office's test as often as a read
-- of one job does, and the crew's row tests not at all. Fixtures are written as postgres; reads run under RLS;
-- everything rolls back. Raises on the first failed assertion; ends with "job_reads_once PASSED". See
-- scripts/pgtest-job-reads-once.sh, which turns track_functions on for the scenario. Never against prod. Every name
-- is made up.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA jr;
CREATE FUNCTION jr.id(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000009d12' || p)::uuid $$;
CREATE FUNCTION jr.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION jr.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION jr.signed_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
-- The six jobs of this scenario.
CREATE FUNCTION jr.jobs() RETURNS uuid[] LANGUAGE sql IMMUTABLE AS $$ SELECT ARRAY[jr.id('41'), jr.id('42'), jr.id('43'), jr.id('44'), jr.id('45'), jr.id('46')] $$;
-- What the caller reads, as one line: the jobs by number, then how many bills, payments, fixtures, materials and
-- team rows of those jobs.
CREATE FUNCTION jr.sees() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT string_agg(j.hcp_number, ',' ORDER BY j.hcp_number) FROM public.jobs_ledger j WHERE j.id = ANY (jr.jobs())), '-')
    || ' | ' || (SELECT count(*) FROM public.jobs_ledger_invoices x WHERE x.job_id = ANY (jr.jobs()))::text
    || ' ' || (SELECT count(*) FROM public.jobs_ledger_payments x WHERE x.job_id = ANY (jr.jobs()))::text
    || ' ' || (SELECT count(*) FROM public.jobs_ledger_fixtures x WHERE x.job_id = ANY (jr.jobs()))::text
    || ' ' || (SELECT count(*) FROM public.jobs_ledger_materials x WHERE x.job_id = ANY (jr.jobs()))::text
    || ' ' || (SELECT count(*) FROM public.jobs_ledger_team_members x WHERE x.job_id = ANY (jr.jobs()))::text
$$;
-- The jobs each set function names, by number, and how many of the six jobs a set and its row function disagree on.
CREATE FUNCTION jr.sets() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT string_agg(n, ',' ORDER BY n) FROM (VALUES ('J1', jr.id('41')), ('J2', jr.id('42')), ('J3', jr.id('43')), ('J4', jr.id('44')), ('J5', jr.id('45')), ('J6', jr.id('46'))) AS t(n, id) WHERE t.id = ANY (public.helper_on_jobs())), '-')
    || ' | ' || coalesce((SELECT string_agg(n, ',' ORDER BY n) FROM (VALUES ('J1', jr.id('41')), ('J2', jr.id('42')), ('J3', jr.id('43')), ('J4', jr.id('44')), ('J5', jr.id('45')), ('J6', jr.id('46'))) AS t(n, id) WHERE t.id = ANY (public.subcontractor_readable_jobs())), '-')
    || ' | ' || (SELECT count(*) FROM unnest(jr.jobs()) AS j(id)
                 WHERE public.helper_on_job(j.id) IS DISTINCT FROM (j.id = ANY (public.helper_on_jobs()))
                    OR public.subcontractor_can_read_jobs_ledger_row(j.id) IS DISTINCT FROM (j.id = ANY (public.subcontractor_readable_jobs())))::text
$$;
-- How often a function has run in this transaction.
CREATE FUNCTION jr.calls(p_name text) RETURNS bigint LANGUAGE sql AS $$
  SELECT coalesce((SELECT sum(calls) FROM pg_stat_xact_user_functions WHERE schemaname = 'public' AND funcname = p_name), 0)::bigint
$$;
-- A read's count of calls: the function's calls after the statement less its calls before.
CREATE FUNCTION jr.calls_during(p_name text, p_sql text) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE before bigint := jr.calls(p_name);
BEGIN
  EXECUTE p_sql;
  RETURN jr.calls(p_name) - before;
END $$;
-- A policy's wording with the once-per-statement calls taken out: what is left names a helper only where it is bare.
CREATE FUNCTION jr.bare(p_qual text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(coalesce(p_qual, ''), 'SELECT (is_office_staff|is_dev|is_assistant|is_master_or_dev|helper_on_jobs|subcontractor_readable_jobs)\(\)', '', 'g')
$$;
GRANT USAGE ON SCHEMA jr TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA jr TO authenticated, anon, service_role;

-- Dana is the office, Marcus every job's master, Dex a dev and Cora the controller. Pat is a primary and J1's
-- account manager. Hector helps: he is on J1's team, scheduled on J2 today and on J3 sixty days ago, and on J6's
-- team. Otis helps on nothing. Sam is a sub on J1's team, scheduled on J3 sixty days ago. Priya estimates and once
-- clocked in on J4. Abe is an archived helper still on J1's team.
INSERT INTO auth.users (id, email) VALUES
  (jr.id('01'), 'dana@jobreadsonce.test'), (jr.id('02'), 'marcus@jobreadsonce.test'), (jr.id('03'), 'dex@jobreadsonce.test'),
  (jr.id('04'), 'hector@jobreadsonce.test'), (jr.id('05'), 'otis@jobreadsonce.test'), (jr.id('06'), 'sam@jobreadsonce.test'),
  (jr.id('07'), 'priya@jobreadsonce.test'), (jr.id('08'), 'pat@jobreadsonce.test'), (jr.id('09'), 'cora@jobreadsonce.test'),
  (jr.id('0a'), 'abe@jobreadsonce.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, is_sample, archived_at, login_attached_at) VALUES
  (jr.id('01'), 'dana@jobreadsonce.test', 'Dana Office Jro', 'assistant', false, false, false, NULL, now()),
  (jr.id('02'), 'marcus@jobreadsonce.test', 'Marcus Master Jro', 'master_technician', false, false, false, NULL, now()),
  (jr.id('03'), 'dex@jobreadsonce.test', 'Dex Dev Jro', 'dev', false, false, false, NULL, now()),
  (jr.id('04'), 'hector@jobreadsonce.test', 'Hector Helper Jro', 'helpers', false, false, false, NULL, now()),
  (jr.id('05'), 'otis@jobreadsonce.test', 'Otis Other Jro', 'helpers', false, false, false, NULL, now()),
  (jr.id('06'), 'sam@jobreadsonce.test', 'Sam Sub Jro', 'subcontractor', false, false, false, NULL, now()),
  (jr.id('07'), 'priya@jobreadsonce.test', 'Priya Estimator Jro', 'estimator', false, false, false, NULL, now()),
  (jr.id('08'), 'pat@jobreadsonce.test', 'Pat Primary Jro', 'primary', false, false, false, NULL, now()),
  (jr.id('09'), 'cora@jobreadsonce.test', 'Cora Controller Jro', 'controller', false, false, false, NULL, now()),
  (jr.id('0a'), 'abe@jobreadsonce.test', 'Abe Away Jro', 'helpers', false, false, false, now(), now())
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only,
    is_digital_twin = EXCLUDED.is_digital_twin, is_sample = EXCLUDED.is_sample, archived_at = EXCLUDED.archived_at,
    login_attached_at = EXCLUDED.login_attached_at;
INSERT INTO public.people (id, master_user_id, kind, name, account_user_id) VALUES
  (jr.id('21'), jr.id('02'), 'assistant', 'Dana Office Jro', jr.id('01')),
  (jr.id('22'), jr.id('02'), 'master_technician', 'Marcus Master Jro', jr.id('02')),
  (jr.id('24'), jr.id('02'), 'helper', 'Hector Helper Jro', jr.id('04')),
  (jr.id('25'), jr.id('02'), 'helper', 'Otis Other Jro', jr.id('05')),
  (jr.id('26'), jr.id('02'), 'sub', 'Sam Sub Jro', jr.id('06')),
  (jr.id('27'), jr.id('02'), 'estimator', 'Priya Estimator Jro', jr.id('07')),
  (jr.id('28'), jr.id('02'), 'primary', 'Pat Primary Jro', jr.id('08'));

INSERT INTO public.service_types (id, name) VALUES (jr.id('f9'), 'Job Reads Once Bed Work');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, account_manager_user_id, account_manager_relationship) VALUES
  (jr.id('41'), jr.id('02'), jr.id('f9'), 'Cedar Bluff Lofts', 'J1', jr.id('08'), 'primary'),
  (jr.id('42'), jr.id('02'), jr.id('f9'), 'Marsh water heater', 'J2', NULL, NULL),
  (jr.id('43'), jr.id('02'), jr.id('f9'), 'Tall Pine rough in', 'J3', NULL, NULL),
  (jr.id('44'), jr.id('02'), jr.id('f9'), 'Kiln Street remodel', 'J4', NULL, NULL),
  (jr.id('45'), jr.id('02'), jr.id('f9'), 'Ridgeway top out', 'J5', NULL, NULL),
  (jr.id('46'), jr.id('02'), jr.id('f9'), 'Gatehouse trim', 'J6', NULL, NULL);
INSERT INTO public.jobs_ledger_team_members (job_id, user_id) VALUES
  (jr.id('41'), jr.id('04')), (jr.id('41'), jr.id('06')), (jr.id('41'), jr.id('0a')), (jr.id('46'), jr.id('04'))
  ON CONFLICT DO NOTHING;
INSERT INTO public.job_schedule_blocks (job_id, assignee_user_id, work_date, time_start, time_end) VALUES
  (jr.id('42'), jr.id('04'), (now() AT TIME ZONE 'America/Chicago')::date, '08:00', '12:00'),
  (jr.id('43'), jr.id('04'), (now() AT TIME ZONE 'America/Chicago')::date - 60, '08:00', '12:00'),
  (jr.id('43'), jr.id('06'), (now() AT TIME ZONE 'America/Chicago')::date - 60, '13:00', '15:00');
-- A schedule block puts its person on the job's team. These three are taken back off, so the schedule alone is
-- what reaches J2 and J3.
DELETE FROM public.jobs_ledger_team_members WHERE job_id IN (jr.id('42'), jr.id('43'));
INSERT INTO public.clock_sessions (user_id, job_ledger_id, clocked_in_at, work_date, notes, revoked_at) VALUES
  (jr.id('07'), jr.id('44'), now() - interval '7 days', (now() AT TIME ZONE 'America/Chicago')::date - 7, '', NULL);
-- One bill, payment, fixture and material on J1 and on J5.
INSERT INTO public.jobs_ledger_invoices (job_id, amount) VALUES (jr.id('41'), 100), (jr.id('45'), 200);
INSERT INTO public.jobs_ledger_payments (job_id, amount) VALUES (jr.id('41'), 50), (jr.id('45'), 60);
INSERT INTO public.jobs_ledger_fixtures (job_id, name) VALUES (jr.id('41'), 'Rough In'), (jr.id('45'), 'Top Out');
INSERT INTO public.jobs_ledger_materials (job_id) VALUES (jr.id('41')), (jr.id('45'));

INSERT INTO public.contract_templates (id, name) VALUES (jr.id('60'), 'Job reads once bed packet');
INSERT INTO public.contract_template_documents (id, template_id, document_name, book_body_html, book_body_format) VALUES
  (jr.id('62'), jr.id('60'), 'Site rules', '<p>No photos past the gate.</p>', 'html');

-- 0 · The wording: every read policy on the six tables calls its role helpers once per statement.
SELECT jr.same('the bed counts function calls', current_setting('track_functions'), 'all');
SELECT jr.same('no read policy on the six tables is left with a bare role helper or a crew test per row',
  (SELECT coalesce(string_agg(tablename || ': ' || policyname, ' / ' ORDER BY tablename, policyname), 'none') FROM pg_policies
   WHERE schemaname = 'public' AND cmd = 'SELECT'
     AND tablename IN ('jobs_ledger', 'jobs_ledger_invoices', 'jobs_ledger_payments', 'jobs_ledger_fixtures', 'jobs_ledger_materials', 'jobs_ledger_team_members')
     AND jr.bare(qual) ~ '(is_office_staff|is_dev|is_assistant|is_master_or_dev|helper_on_job|subcontractor_can_read_jobs_ledger_row)\('),
  'none');
SELECT jr.same('six policies call the office''s test and the dev''s inside a subquery',
  (SELECT string_agg(tablename::text, ', ' ORDER BY tablename) FROM pg_policies
   WHERE schemaname = 'public' AND cmd = 'SELECT' AND policyname LIKE 'Devs, masters, assistants, primary can read jobs ledger%'
     AND qual ~ 'SELECT is_office_staff\(\)' AND qual ~ 'SELECT is_dev\(\)'),
  'jobs_ledger, jobs_ledger_fixtures, jobs_ledger_invoices, jobs_ledger_materials, jobs_ledger_payments, jobs_ledger_team_members');
SELECT jr.same('the crew''s two policies on the job''s row ask a set',
  (SELECT string_agg(policyname || ': ' || (qual ~ 'id = ANY')::text, ' / ' ORDER BY policyname) FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'jobs_ledger' AND cmd = 'SELECT' AND qual ~ 'SELECT (helper_on_jobs|subcontractor_readable_jobs)\(\)'),
  'Crew can read jobs ledger for team or schedule: true / Subcontractors can read jobs ledger for team or schedule: true');
SELECT jr.same('the crew''s policy is still for signed-in users and the others for everyone',
  (SELECT string_agg(roles::text, ' ' ORDER BY policyname) FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'jobs_ledger' AND cmd = 'SELECT' AND permissive = 'PERMISSIVE'
     AND policyname IN ('Crew can read jobs ledger for team or schedule', 'Devs, masters, assistants, primary can read jobs ledger', 'Subcontractors can read jobs ledger for team or schedule')),
  '{authenticated} {public} {public}');
SELECT jr.same('the two set functions run as their owner, are stable, and nobody signed out can run them',
  (SELECT string_agg(proname || ':' || prosecdef::text || ':' || provolatile::text || ':' || has_function_privilege('anon', oid, 'EXECUTE')::text || ':' || has_function_privilege('authenticated', oid, 'EXECUTE')::text, ' ' ORDER BY proname)
   FROM pg_proc WHERE oid IN ('public.helper_on_jobs()'::regprocedure, 'public.subcontractor_readable_jobs()'::regprocedure)),
  'helper_on_jobs:true:s:false:true subcontractor_readable_jobs:true:s:false:true');

-- 1 · Dana requires a paper on J6. Hector, on its team, owes it, so J6 is shut to him.
SELECT jr.as_user(jr.id('01'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Dana requires the site rules on J6', public.job_papers_require(jr.id('46'), ARRAY[jr.id('62')])::text, '1');
RESET ROLE;

-- 2 · Each person reads what they read before: the jobs, then bills, payments, fixtures, materials and team rows.
--     The sets name the same jobs as the row functions.
SELECT jr.as_user(jr.id('01'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Dana in the office reads every job and everything on them', jr.sees(), 'J1,J2,J3,J4,J5,J6 | 2 2 2 2 4');
SELECT jr.same('Dana is on no crew', jr.sets(), '- | - | 0');
RESET ROLE;
SELECT jr.as_user(jr.id('02'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Marcus the master reads every job and everything on them', jr.sees(), 'J1,J2,J3,J4,J5,J6 | 2 2 2 2 4');
RESET ROLE;
SELECT jr.as_user(jr.id('03'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Dex the dev reads every job and everything on them', jr.sees(), 'J1,J2,J3,J4,J5,J6 | 2 2 2 2 4');
RESET ROLE;
SELECT jr.as_user(jr.id('09'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Cora the controller reads every job and everything on them', jr.sees(), 'J1,J2,J3,J4,J5,J6 | 2 2 2 2 4');
RESET ROLE;
SELECT jr.as_user(jr.id('08'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Pat the primary reads J1, the job he manages, and what is on it', jr.sees(), 'J1 | 1 1 1 1 3');
RESET ROLE;
SELECT jr.as_user(jr.id('04'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Hector the helper reads his team''s job, this week''s job and a job he was once scheduled on, never the shut one, and no money', jr.sees(), 'J1,J2,J3 | 0 0 0 0 0');
SELECT jr.same('Hector''s sets: on J1 and J2 now, J3 as well by the older rule, J6 shut, and no job disagrees', jr.sets(), 'J1,J2 | J1,J2,J3 | 0');
SELECT jr.same('J6 is shut to Hector', public.job_shut_to_me(jr.id('46'))::text, 'true');
RESET ROLE;
SELECT jr.as_user(jr.id('05'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Otis, a helper on no job, reads nothing', jr.sees(), '- | 0 0 0 0 0');
SELECT jr.same('Otis''s sets are empty', jr.sets(), '- | - | 0');
RESET ROLE;
SELECT jr.as_user(jr.id('06'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Sam the sub reads his team''s job, a job he was once scheduled on, and his own team row', jr.sees(), 'J1,J3 | 0 0 0 0 1');
SELECT jr.same('Sam''s sets: on J1 now, J3 as well by the older rule, and no job disagrees', jr.sets(), 'J1 | J1,J3 | 0');
RESET ROLE;
SELECT jr.as_user(jr.id('07'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Priya the estimator reads the one job she clocked in on', jr.sees(), 'J4 | 0 0 0 0 0');
SELECT jr.same('Priya''s sets are empty', jr.sets(), '- | - | 0');
RESET ROLE;
SELECT jr.as_user(jr.id('0a'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Abe, archived, reads nothing though he is still on J1''s team', jr.sees(), '- | 0 0 0 0 0');
RESET ROLE;
SELECT jr.signed_out();
SET LOCAL ROLE authenticated;
SELECT jr.same('with nobody signed in nothing is read', jr.sees(), '- | 0 0 0 0 0');
SELECT jr.same('and the sets are empty', jr.sets(), '- | - | 0');
RESET ROLE;

-- 3 · Once per statement: a read of every job runs the office's test as often as a read of one job, and the
--     crew's row tests not at all.
SELECT jr.as_user(jr.id('01'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Dana: reading six jobs runs is_office_staff as often as reading one',
  (jr.calls_during('is_office_staff', 'SELECT count(*) FROM public.jobs_ledger') = jr.calls_during('is_office_staff', format('SELECT count(*) FROM public.jobs_ledger WHERE id = %L', jr.id('41'))))::text, 'true');
SELECT jr.same('Dana: and is_dev no more than once', (jr.calls_during('is_dev', 'SELECT count(*) FROM public.jobs_ledger') <= 1)::text, 'true');
SELECT jr.same('Dana: reading every job runs neither of the crew''s row tests',
  jr.calls_during('helper_on_job', 'SELECT count(*) FROM public.jobs_ledger')::text || '|' || jr.calls_during('subcontractor_can_read_jobs_ledger_row', 'SELECT count(*) FROM public.jobs_ledger')::text, '0|0');
SELECT jr.same('Dana: reading every team row runs is_office_staff as often as reading one job''s',
  (jr.calls_during('is_office_staff', 'SELECT count(*) FROM public.jobs_ledger_team_members') = jr.calls_during('is_office_staff', format('SELECT count(*) FROM public.jobs_ledger_team_members WHERE job_id = %L', jr.id('46'))))::text, 'true');
SELECT jr.same('Dana: reading both bills runs is_office_staff as often as reading one',
  (jr.calls_during('is_office_staff', 'SELECT count(*) FROM public.jobs_ledger_invoices') = jr.calls_during('is_office_staff', format('SELECT count(*) FROM public.jobs_ledger_invoices WHERE job_id = %L', jr.id('41'))))::text, 'true');
RESET ROLE;
SELECT jr.as_user(jr.id('04'));
SET LOCAL ROLE authenticated;
SELECT jr.same('Hector: reading every job runs each set once and neither row test',
  jr.calls_during('helper_on_jobs', 'SELECT count(*) FROM public.jobs_ledger')::text || '|' || jr.calls_during('subcontractor_readable_jobs', 'SELECT count(*) FROM public.jobs_ledger')::text
    || '|' || jr.calls_during('helper_on_job', 'SELECT count(*) FROM public.jobs_ledger')::text || '|' || jr.calls_during('subcontractor_can_read_jobs_ledger_row', 'SELECT count(*) FROM public.jobs_ledger')::text, '1|1|0|0');
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'job_reads_once PASSED'; END $$;
ROLLBACK;
