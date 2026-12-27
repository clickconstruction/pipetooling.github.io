-- The schedule, the bank lines and customers, who is reading worked out once per read (v2.9915, migration
-- *_schedule_bank_customers_reads_once): seven read policies on job_schedule_blocks, mercury_transactions and
-- customers call their role helpers inside a subquery, and the crew's policy on customers asks a set. The probe:
-- the policies read that way and none is left bare; the set answers what the row function answers, customer by
-- customer, for every person here; each person reads the customers, schedule blocks and bank lines they read
-- before and no others; and a read of every row runs a helper as often as a read of one row does, and the row
-- function not at all. Fixtures are written as postgres; reads run under RLS; everything rolls back. Raises on the
-- first failed assertion; ends with "schedule_bank_customers_reads_once PASSED". See
-- scripts/pgtest-schedule-bank-customers-reads-once.sh, which turns track_functions on for the scenario. Never
-- against prod. Every name is made up.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA sbc;
CREATE FUNCTION sbc.id(p text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000009d15' || p)::uuid $$;
CREATE FUNCTION sbc.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION sbc.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
CREATE FUNCTION sbc.signed_out() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
END $$;
-- The scenario's schedule blocks by a short name: whose it is and which job it is on.
CREATE TABLE sbc.block (id uuid PRIMARY KEY, label text NOT NULL);
-- What the caller reads, as one line: the customers by name, the schedule blocks by short name, and how many of
-- the two bank lines.
CREATE FUNCTION sbc.sees() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT string_agg(c.name, ',' ORDER BY c.name) FROM public.customers c WHERE c.id IN (sbc.id('c1'), sbc.id('c2'), sbc.id('c3'))), '-')
    || ' | ' || coalesce((SELECT string_agg(k.label, ',' ORDER BY k.label) FROM public.job_schedule_blocks b JOIN sbc.block k ON k.id = b.id), '-')
    || ' | ' || (SELECT count(*) FROM public.mercury_transactions m WHERE m.id IN (sbc.id('d1'), sbc.id('d2')))::text
$$;
-- The customers the set names, and on how many of the three customers, a customer that does not exist and no
-- customer at all the set and the row function disagree.
CREATE FUNCTION sbc.sets() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT string_agg(n, ',' ORDER BY n) FROM (VALUES ('C1', sbc.id('c1')), ('C2', sbc.id('c2')), ('C3', sbc.id('c3'))) AS t(n, id) WHERE t.id = ANY (public.customers_on_my_schedule())), '-')
    || ' | ' || (SELECT count(*) FROM (VALUES (sbc.id('c1')), (sbc.id('c2')), (sbc.id('c3')), (sbc.id('ee')), (NULL::uuid)) AS c(id)
                 WHERE public.user_has_schedule_block_for_customer(c.id) IS DISTINCT FROM coalesce(c.id = ANY (public.customers_on_my_schedule()), false))::text
$$;
-- How often a function has run in this transaction.
CREATE FUNCTION sbc.calls(p_name text) RETURNS bigint LANGUAGE sql AS $$
  SELECT coalesce((SELECT sum(calls) FROM pg_stat_xact_user_functions WHERE schemaname = 'public' AND funcname = p_name), 0)::bigint
$$;
-- A read's count of calls: the function's calls after the statement less its calls before.
CREATE FUNCTION sbc.calls_during(p_name text, p_sql text) RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE before bigint := sbc.calls(p_name);
BEGIN
  EXECUTE p_sql;
  RETURN sbc.calls(p_name) - before;
END $$;
-- A policy's wording with the once-per-statement calls taken out: what is left names a helper only where it is bare.
CREATE FUNCTION sbc.bare(p_qual text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(coalesce(p_qual, ''), 'SELECT (is_office_staff|is_dev|is_assistant|customers_on_my_schedule)\(\)', '', 'g')
$$;
GRANT USAGE ON SCHEMA sbc TO authenticated, anon, service_role;
GRANT SELECT ON sbc.block TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA sbc TO authenticated, anon, service_role;

-- Dana is the office, Marcus every job's master, Dex a dev and Cora the controller. Pat is a primary and J3's
-- account manager. Hector helps: he is scheduled on J1 today and was on J2 sixty days ago. Otis helps on nothing.
-- Sam is a sub scheduled on J1. Priya estimates. Abe is an archived helper still scheduled on J1.
INSERT INTO auth.users (id, email) VALUES
  (sbc.id('01'), 'dana@sbcreadsonce.test'), (sbc.id('02'), 'marcus@sbcreadsonce.test'), (sbc.id('03'), 'dex@sbcreadsonce.test'),
  (sbc.id('04'), 'hector@sbcreadsonce.test'), (sbc.id('05'), 'otis@sbcreadsonce.test'), (sbc.id('06'), 'sam@sbcreadsonce.test'),
  (sbc.id('07'), 'priya@sbcreadsonce.test'), (sbc.id('08'), 'pat@sbcreadsonce.test'), (sbc.id('09'), 'cora@sbcreadsonce.test'),
  (sbc.id('0a'), 'abe@sbcreadsonce.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin, is_sample, archived_at, login_attached_at) VALUES
  (sbc.id('01'), 'dana@sbcreadsonce.test', 'Dana Office Sbc', 'assistant', false, false, false, NULL, now()),
  (sbc.id('02'), 'marcus@sbcreadsonce.test', 'Marcus Master Sbc', 'master_technician', false, false, false, NULL, now()),
  (sbc.id('03'), 'dex@sbcreadsonce.test', 'Dex Dev Sbc', 'dev', false, false, false, NULL, now()),
  (sbc.id('04'), 'hector@sbcreadsonce.test', 'Hector Helper Sbc', 'helpers', false, false, false, NULL, now()),
  (sbc.id('05'), 'otis@sbcreadsonce.test', 'Otis Other Sbc', 'helpers', false, false, false, NULL, now()),
  (sbc.id('06'), 'sam@sbcreadsonce.test', 'Sam Sub Sbc', 'subcontractor', false, false, false, NULL, now()),
  (sbc.id('07'), 'priya@sbcreadsonce.test', 'Priya Estimator Sbc', 'estimator', false, false, false, NULL, now()),
  (sbc.id('08'), 'pat@sbcreadsonce.test', 'Pat Primary Sbc', 'primary', false, false, false, NULL, now()),
  (sbc.id('09'), 'cora@sbcreadsonce.test', 'Cora Controller Sbc', 'controller', false, false, false, NULL, now()),
  (sbc.id('0a'), 'abe@sbcreadsonce.test', 'Abe Away Sbc', 'helpers', false, false, false, NULL, now())
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only,
    is_digital_twin = EXCLUDED.is_digital_twin, is_sample = EXCLUDED.is_sample, archived_at = EXCLUDED.archived_at,
    login_attached_at = EXCLUDED.login_attached_at;

-- Three customers, a job for each, and a fourth job with no customer.
INSERT INTO public.customers (id, name, master_user_id) VALUES
  (sbc.id('c1'), 'C1', sbc.id('02')), (sbc.id('c2'), 'C2', sbc.id('02')), (sbc.id('c3'), 'C3', sbc.id('02'));
INSERT INTO public.service_types (id, name) VALUES (sbc.id('f9'), 'Schedule Bank Customers Bed Work');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, hcp_number, customer_id, account_manager_user_id, account_manager_relationship) VALUES
  (sbc.id('41'), sbc.id('02'), sbc.id('f9'), 'Cedar Bluff Lofts', 'J1', sbc.id('c1'), NULL, NULL),
  (sbc.id('42'), sbc.id('02'), sbc.id('f9'), 'Marsh water heater', 'J2', sbc.id('c2'), NULL, NULL),
  (sbc.id('43'), sbc.id('02'), sbc.id('f9'), 'Tall Pine rough in', 'J3', sbc.id('c3'), sbc.id('08'), 'primary'),
  (sbc.id('44'), sbc.id('02'), sbc.id('f9'), 'Kiln Street remodel', 'J4', NULL, NULL, NULL);
-- Five blocks, each named by whose it is and its job: Hector on J1 today and on J2 sixty days ago, Sam and Abe on
-- J1 today, and Dana on J3 today. A block puts its person on the job's team, which is how a subcontractor reads
-- his crew's blocks on the same job.
INSERT INTO public.job_schedule_blocks (id, job_id, assignee_user_id, work_date, time_start, time_end) VALUES
  (sbc.id('b1'), sbc.id('41'), sbc.id('04'), (now() AT TIME ZONE 'America/Chicago')::date, '08:00', '12:00'),
  (sbc.id('b2'), sbc.id('42'), sbc.id('04'), (now() AT TIME ZONE 'America/Chicago')::date - 60, '08:00', '12:00'),
  (sbc.id('b3'), sbc.id('41'), sbc.id('06'), (now() AT TIME ZONE 'America/Chicago')::date, '13:00', '15:00'),
  (sbc.id('b4'), sbc.id('41'), sbc.id('0a'), (now() AT TIME ZONE 'America/Chicago')::date, '13:00', '15:00'),
  (sbc.id('b5'), sbc.id('43'), sbc.id('01'), (now() AT TIME ZONE 'America/Chicago')::date, '09:00', '10:00');
INSERT INTO sbc.block (id, label) VALUES
  (sbc.id('b1'), 'Hector-J1'), (sbc.id('b2'), 'Hector-J2'), (sbc.id('b3'), 'Sam-J1'), (sbc.id('b4'), 'Abe-J1'), (sbc.id('b5'), 'Dana-J3');
-- Abe is archived once his block stands.
UPDATE public.users SET archived_at = now() WHERE id = sbc.id('0a');
-- Two bank lines.
INSERT INTO public.mercury_transactions (id, mercury_account_id, mercury_id, amount, created_at, status, kind) VALUES
  (sbc.id('d1'), sbc.id('d7'), sbc.id('d8'), -2100, now() - interval '3 days', 'sent', 'outgoingPayment'),
  (sbc.id('d2'), sbc.id('d7'), sbc.id('d9'), -200, now() - interval '2 days', 'sent', 'outgoingPayment');

-- 0 · The wording.
SELECT sbc.same('the bed counts function calls', current_setting('track_functions'), 'all');
SELECT sbc.same('no read policy the migration names is left with a bare role helper or the crew''s test per row',
  (SELECT coalesce(string_agg(tablename || ': ' || policyname, ' / ' ORDER BY tablename, policyname), 'none') FROM pg_policies
   WHERE schemaname = 'public' AND cmd = 'SELECT' AND tablename IN ('job_schedule_blocks', 'mercury_transactions', 'customers')
     AND sbc.bare(qual) ~ '\m(is_office_staff|is_dev|is_assistant|user_has_schedule_block_for_customer)\('),
  'none');
SELECT sbc.same('six policies call a role helper inside a subquery',
  (SELECT string_agg(tablename || ': ' || policyname, ' / ' ORDER BY tablename, policyname) FROM pg_policies
   WHERE schemaname = 'public' AND cmd = 'SELECT' AND tablename IN ('job_schedule_blocks', 'mercury_transactions', 'customers')
     AND qual ~ 'SELECT (is_office_staff|is_dev|is_assistant)\(\)'),
  'customers: Masters see own customers / customers: Owners see all customers / customers: Users can see their own customers or customers from masters who / job_schedule_blocks: job_schedule_blocks_select / mercury_transactions: mercury_transactions assistant select / mercury_transactions: mercury_transactions dev select');
SELECT sbc.same('the schedule''s policy wraps the office''s test and the dev''s',
  (SELECT (qual ~ 'SELECT is_office_staff\(\)')::text || ' ' || (qual ~ 'SELECT is_dev\(\)')::text FROM pg_policies
   WHERE schemaname = 'public' AND tablename = 'job_schedule_blocks' AND policyname = 'job_schedule_blocks_select'),
  'true true');
SELECT sbc.same('the crew''s policy on customers asks the set',
  (SELECT regexp_replace(qual, '\s+', ' ', 'g') FROM pg_policies WHERE schemaname = 'public' AND tablename = 'customers' AND policyname = 'Field crew see customers on their schedule'),
  '(id = ANY (( SELECT customers_on_my_schedule() AS customers_on_my_schedule)::uuid[]))');
SELECT sbc.same('the seven policies are for the roles they were for',
  (SELECT string_agg(DISTINCT tablename || roles::text, ' ' ORDER BY tablename || roles::text) FROM pg_policies
   WHERE schemaname = 'public' AND cmd = 'SELECT' AND qual ~ 'SELECT (is_office_staff|is_dev|is_assistant|customers_on_my_schedule)\(\)'
     AND tablename IN ('job_schedule_blocks', 'mercury_transactions', 'customers')),
  'customers{public} job_schedule_blocks{public} mercury_transactions{authenticated}');
SELECT sbc.same('the set runs as its owner, as the row function does, is stable, and nobody signed out can run either',
  (SELECT string_agg(proname || ':' || prosecdef::text || ':' || provolatile::text || ':' || has_function_privilege('anon', oid, 'EXECUTE')::text || ':' || has_function_privilege('authenticated', oid, 'EXECUTE')::text, ' ' ORDER BY proname)
   FROM pg_proc WHERE oid IN ('public.customers_on_my_schedule()'::regprocedure, 'public.user_has_schedule_block_for_customer(uuid)'::regprocedure)),
  'customers_on_my_schedule:true:s:false:true user_has_schedule_block_for_customer:true:s:false:true');

-- 1 · Each person reads what they read before: customers, schedule blocks, bank lines. The set names the customers
--     the row function says yes to.
SELECT sbc.as_user(sbc.id('01'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Dana in the office reads every customer, every block and both bank lines', sbc.sees(), 'C1,C2,C3 | Abe-J1,Dana-J3,Hector-J1,Hector-J2,Sam-J1 | 2');
SELECT sbc.same('Dana''s set is the customer of the job she is scheduled on, and no customer disagrees', sbc.sets(), 'C3 | 0');
RESET ROLE;
SELECT sbc.as_user(sbc.id('02'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Marcus the master reads every customer, every block and both bank lines', sbc.sees(), 'C1,C2,C3 | Abe-J1,Dana-J3,Hector-J1,Hector-J2,Sam-J1 | 2');
RESET ROLE;
SELECT sbc.as_user(sbc.id('03'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Dex the dev reads every customer, every block and both bank lines', sbc.sees(), 'C1,C2,C3 | Abe-J1,Dana-J3,Hector-J1,Hector-J2,Sam-J1 | 2');
SELECT sbc.same('Dex is on no schedule', sbc.sets(), '- | 0');
RESET ROLE;
SELECT sbc.as_user(sbc.id('09'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Cora the controller reads every customer, every block and both bank lines', sbc.sees(), 'C1,C2,C3 | Abe-J1,Dana-J3,Hector-J1,Hector-J2,Sam-J1 | 2');
RESET ROLE;
SELECT sbc.as_user(sbc.id('08'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Pat the primary reads every customer, the block on the job he manages, and no bank line', sbc.sees(), 'C1,C2,C3 | Dana-J3 | 0');
RESET ROLE;
SELECT sbc.as_user(sbc.id('04'));
SET LOCAL ROLE authenticated;
-- A helper may not read a row of a job's team, his own included, so the schedule's policy shows him his own blocks
-- and not his crew's. A subcontractor reads his own team row, and so reads his crew's blocks on that job.
SELECT sbc.same('Hector the helper reads the customers of the two jobs he was ever scheduled on, his own two blocks, and no bank line', sbc.sees(), 'C1,C2 | Hector-J1,Hector-J2 | 0');
SELECT sbc.same('Hector''s set is C1 and C2 and no customer disagrees', sbc.sets(), 'C1,C2 | 0');
RESET ROLE;
SELECT sbc.as_user(sbc.id('05'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Otis, a helper on no schedule, reads nothing', sbc.sees(), '- | - | 0');
SELECT sbc.same('Otis''s set is empty', sbc.sets(), '- | 0');
RESET ROLE;
SELECT sbc.as_user(sbc.id('06'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Sam the sub reads the customer of the job he is scheduled on, his crew''s blocks on it, and no bank line', sbc.sees(), 'C1 | Abe-J1,Hector-J1,Sam-J1 | 0');
SELECT sbc.same('Sam''s set is C1 and no customer disagrees', sbc.sets(), 'C1 | 0');
RESET ROLE;
SELECT sbc.as_user(sbc.id('07'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Priya the estimator reads every customer, no block and no bank line', sbc.sees(), 'C1,C2,C3 | - | 0');
SELECT sbc.same('Priya is on no schedule', sbc.sets(), '- | 0');
RESET ROLE;
SELECT sbc.as_user(sbc.id('0a'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Abe, archived, reads nothing though he is still scheduled on J1', sbc.sees(), '- | - | 0');
RESET ROLE;
SELECT sbc.signed_out();
SET LOCAL ROLE authenticated;
SELECT sbc.same('with nobody signed in nothing is read', sbc.sees(), '- | - | 0');
SELECT sbc.same('and the set is empty', sbc.sets(), '- | 0');
RESET ROLE;

-- 2 · Once per statement: a read of every row runs a helper as often as a read of one row does.
SELECT sbc.as_user(sbc.id('01'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Dana: reading five blocks runs is_office_staff as often as reading one',
  (sbc.calls_during('is_office_staff', 'SELECT count(*) FROM public.job_schedule_blocks') = sbc.calls_during('is_office_staff', format('SELECT count(*) FROM public.job_schedule_blocks WHERE id = %L', sbc.id('b1'))))::text, 'true');
SELECT sbc.same('Dana: reading both bank lines runs is_assistant as often as reading one, and is_dev no more than once',
  (sbc.calls_during('is_assistant', 'SELECT count(*) FROM public.mercury_transactions') = sbc.calls_during('is_assistant', format('SELECT count(*) FROM public.mercury_transactions WHERE id = %L', sbc.id('d1'))))::text
    || ' ' || (sbc.calls_during('is_dev', 'SELECT count(*) FROM public.mercury_transactions') <= 1)::text, 'true true');
SELECT sbc.same('Dana: reading three customers runs is_office_staff as often as reading one',
  (sbc.calls_during('is_office_staff', 'SELECT count(*) FROM public.customers') = sbc.calls_during('is_office_staff', format('SELECT count(*) FROM public.customers WHERE id = %L', sbc.id('c1'))))::text, 'true');
-- The office's own policies say yes first, so the crew's set is not asked for at all.
SELECT sbc.same('Dana: reading every customer runs the set at most once and the row function never',
  (sbc.calls_during('customers_on_my_schedule', 'SELECT count(*) FROM public.customers') <= 1)::text || '|' || sbc.calls_during('user_has_schedule_block_for_customer', 'SELECT count(*) FROM public.customers')::text, 'true|0');
RESET ROLE;
SELECT sbc.as_user(sbc.id('04'));
SET LOCAL ROLE authenticated;
SELECT sbc.same('Hector: reading every customer runs the set once and the row function never',
  sbc.calls_during('customers_on_my_schedule', 'SELECT count(*) FROM public.customers')::text || '|' || sbc.calls_during('user_has_schedule_block_for_customer', 'SELECT count(*) FROM public.customers')::text, '1|0');
SELECT sbc.same('Hector: reading both bank lines, of which he may read none, runs is_assistant as often as reading one',
  (sbc.calls_during('is_assistant', 'SELECT count(*) FROM public.mercury_transactions') = sbc.calls_during('is_assistant', format('SELECT count(*) FROM public.mercury_transactions WHERE id = %L', sbc.id('d1'))))::text, 'true');
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'schedule_bank_customers_reads_once PASSED'; END $$;
ROLLBACK;
