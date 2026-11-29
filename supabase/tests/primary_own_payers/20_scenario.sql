-- A primary reads who pays when for the payers of their own jobs alone (v2.8859, punch list #400, the rule over
-- payers; migration *_primary_own_payers). Luis is a primary who account-manages J1. Pat is a primary on nothing.
-- Rosa is an assistant, Cal a controller, Mo a master, Hal a helper. Three made-up payers: Dana Whitfield (A), a
-- homeowner; Larkfield Construction (B), a GC; Orchard Homes (C), a builder nobody of Luis's.
--   J1  Luis's      customer A, GC B, billed to the GC
--   J2  the office  customer A
--   J3  the office  customer C, GC B, billed to the GC
--   J4  the office  customer C
-- So Luis's own payers are A and B, and the jobs he reads who pays when on are J1, J2 and J3. J4 and payer C are not
-- his. Everything rolls back. Raises on the first failed assertion; ends with "primary_own_payers PASSED". See
-- scripts/pgtest-primary-own-payers.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000000400a01', 'luis@ownpayers.test'),
  ('00000000-0000-0000-0000-000000400a02', 'pat@ownpayers.test'),
  ('00000000-0000-0000-0000-000000400a03', 'rosa@ownpayers.test'),
  ('00000000-0000-0000-0000-000000400a04', 'cal@ownpayers.test'),
  ('00000000-0000-0000-0000-000000400a05', 'mo@ownpayers.test'),
  ('00000000-0000-0000-0000-000000400a06', 'hal@ownpayers.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-000000400a01', 'luis@ownpayers.test', 'Payers Luis', 'primary', false, false),
  ('00000000-0000-0000-0000-000000400a02', 'pat@ownpayers.test', 'Payers Pat', 'primary', false, false),
  ('00000000-0000-0000-0000-000000400a03', 'rosa@ownpayers.test', 'Payers Rosa', 'assistant', false, false),
  ('00000000-0000-0000-0000-000000400a04', 'cal@ownpayers.test', 'Payers Cal', 'controller', false, false),
  ('00000000-0000-0000-0000-000000400a05', 'mo@ownpayers.test', 'Payers Mo', 'master_technician', false, false),
  ('00000000-0000-0000-0000-000000400a06', 'hal@ownpayers.test', 'Payers Hal', 'helpers', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000000400b01', 'Own Payers Plumbing');
INSERT INTO public.customers (id, master_user_id, name, customer_type) VALUES
  ('00000000-0000-0000-0000-000000400c0a', '00000000-0000-0000-0000-000000400a05', 'Dana Whitfield', 'residential'),
  ('00000000-0000-0000-0000-000000400c0b', '00000000-0000-0000-0000-000000400a05', 'Larkfield Construction', 'commercial'),
  ('00000000-0000-0000-0000-000000400c0c', '00000000-0000-0000-0000-000000400a05', 'Orchard Homes', 'commercial');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, gc_customer_id, bill_to_party, revenue, payments_made, status, account_manager_user_id, account_manager_relationship) VALUES
  ('00000000-0000-0000-0000-000000400f01', '00000000-0000-0000-0000-000000400a05', '00000000-0000-0000-0000-000000400b01', '7101', 'Linda Lou vanity', 'Dana Whitfield', '00000000-0000-0000-0000-000000400c0a', '00000000-0000-0000-0000-000000400c0b', 'gc', 500, 0, 'billed', '00000000-0000-0000-0000-000000400a01', 'primary'),
  ('00000000-0000-0000-0000-000000400f02', '00000000-0000-0000-0000-000000400a05', '00000000-0000-0000-0000-000000400b01', '7102', 'Water heater removal', 'Dana Whitfield', '00000000-0000-0000-0000-000000400c0a', NULL, 'customer', 900, 0, 'billed', NULL, NULL),
  ('00000000-0000-0000-0000-000000400f03', '00000000-0000-0000-0000-000000400a05', '00000000-0000-0000-0000-000000400b01', '7103', 'Clinic rough-in', 'Orchard Homes', '00000000-0000-0000-0000-000000400c0c', '00000000-0000-0000-0000-000000400c0b', 'gc', 4000, 0, 'billed', NULL, NULL),
  ('00000000-0000-0000-0000-000000400f04', '00000000-0000-0000-0000-000000400a05', '00000000-0000-0000-0000-000000400b01', '7104', 'Lot 12 top-out', 'Orchard Homes', '00000000-0000-0000-0000-000000400c0c', NULL, 'customer', 2500, 0, 'billed', NULL, NULL);

-- One bill a job, billed twenty days ago and paid today, so each is one pay speed sample for its payer:
-- J1 and J3 for B (billed to the GC), J2 for A, J4 for C.
INSERT INTO public.jobs_ledger_invoices (id, job_id, sequence_order, status, amount, billed_at) VALUES
  ('00000000-0000-0000-0000-000000400d01', '00000000-0000-0000-0000-000000400f01', 1, 'billed', 500, now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000400d02', '00000000-0000-0000-0000-000000400f02', 1, 'billed', 311.11, now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000400d03', '00000000-0000-0000-0000-000000400f03', 1, 'billed', 4000, now() - interval '20 days'),
  ('00000000-0000-0000-0000-000000400d04', '00000000-0000-0000-0000-000000400f04', 1, 'billed', 422.22, now() - interval '20 days');
INSERT INTO public.jobs_ledger_payments (id, job_id, invoice_id, amount, paid_on, sequence_order) VALUES
  ('00000000-0000-0000-0000-000000400e01', '00000000-0000-0000-0000-000000400f01', '00000000-0000-0000-0000-000000400d01', 500, current_date, 0),
  ('00000000-0000-0000-0000-000000400e02', '00000000-0000-0000-0000-000000400f02', '00000000-0000-0000-0000-000000400d02', 311.11, current_date, 0),
  ('00000000-0000-0000-0000-000000400e03', '00000000-0000-0000-0000-000000400f03', '00000000-0000-0000-0000-000000400d03', 4000, current_date, 0),
  ('00000000-0000-0000-0000-000000400e04', '00000000-0000-0000-0000-000000400f04', '00000000-0000-0000-0000-000000400d04', 422.22, current_date, 0);

-- A promise and a promised date on every job, each filed under the job's payer.
INSERT INTO public.job_payment_promises (job_id, customer_id, promised_date) VALUES
  ('00000000-0000-0000-0000-000000400f01', '00000000-0000-0000-0000-000000400c0b', current_date + 3),
  ('00000000-0000-0000-0000-000000400f02', '00000000-0000-0000-0000-000000400c0a', current_date + 4),
  ('00000000-0000-0000-0000-000000400f03', '00000000-0000-0000-0000-000000400c0b', current_date + 5),
  ('00000000-0000-0000-0000-000000400f04', '00000000-0000-0000-0000-000000400c0c', current_date + 6);
INSERT INTO public.job_promised_pay_dates (job_id, promised_date) VALUES
  ('00000000-0000-0000-0000-000000400f01', current_date + 3),
  ('00000000-0000-0000-0000-000000400f02', current_date + 4),
  ('00000000-0000-0000-0000-000000400f03', current_date + 5),
  ('00000000-0000-0000-0000-000000400f04', current_date + 6)
  ON CONFLICT (job_id) DO UPDATE SET promised_date = EXCLUDED.promised_date;

-- Two checks the bank sent back, left on no job: each finds its job by its amount, J2's bill and J4's bill.
INSERT INTO public.mercury_transactions (id, mercury_account_id, mercury_id, amount, created_at, status, kind) VALUES
  ('00000000-0000-0000-0000-000000400901', '00000000-0000-0000-0000-00000040090a', '00000000-0000-0000-0000-000000400911', 311.11, now(), 'sent', 'checkDeposit'),
  ('00000000-0000-0000-0000-000000400902', '00000000-0000-0000-0000-00000040090a', '00000000-0000-0000-0000-000000400912', 422.22, now(), 'sent', 'checkDeposit');
INSERT INTO public.mercury_transaction_ar_returned (mercury_transaction_id, returned, source, opened_at) VALUES
  ('00000000-0000-0000-0000-000000400901', true, 'bank', now()),
  ('00000000-0000-0000-0000-000000400902', true, 'bank', now())
  ON CONFLICT (mercury_transaction_id) DO UPDATE SET returned = true, source = 'bank', opened_at = now();

-- A pay calendar for payer A and for payer C, and on J2's bill and J4's bill the day the payer accepted it and a
-- due day of its own.
INSERT INTO public.payer_pay_calendars (payer_customer_id, pay_day) VALUES
  ('00000000-0000-0000-0000-000000400c0a', 10),
  ('00000000-0000-0000-0000-000000400c0c', 15);
INSERT INTO public.invoice_payer_acceptances (invoice_id, accepted_on) VALUES
  ('00000000-0000-0000-0000-000000400d02', DATE '2026-12-02'),
  ('00000000-0000-0000-0000-000000400d04', DATE '2026-12-03');
INSERT INTO public.invoice_due_days (invoice_id, due_on) VALUES
  ('00000000-0000-0000-0000-000000400d02', DATE '2027-02-15'),
  ('00000000-0000-0000-0000-000000400d04', DATE '2027-03-01');

CREATE SCHEMA pop;
CREATE FUNCTION pop.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION pop.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- A made-up id as the bed's own name for it: a job is J1 to J4, a payer A, B or C; anything else is left out.
CREATE FUNCTION pop.job(p uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p::text LIKE '00000000-0000-0000-0000-000000400f0_' THEN 'J' || right(p::text, 1) END
$$;
CREATE FUNCTION pop.payer(p uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p::text LIKE '00000000-0000-0000-0000-000000400c0_' THEN upper(right(p::text, 1)) END
$$;
-- The bed's own names out of a list of ids or of a jsonb object's keys, in order: "J1,J2" or "none".
CREATE FUNCTION pop.jobs(p uuid[]) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT string_agg(DISTINCT pop.job(x), ',' ORDER BY pop.job(x)) FROM unnest(p) x WHERE pop.job(x) IS NOT NULL), 'none')
$$;
CREATE FUNCTION pop.payers(p uuid[]) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT string_agg(DISTINCT pop.payer(x), ',' ORDER BY pop.payer(x)) FROM unnest(p) x WHERE pop.payer(x) IS NOT NULL), 'none')
$$;
CREATE FUNCTION pop.keys(p jsonb) RETURNS uuid[] LANGUAGE sql AS $$
  SELECT coalesce(array_agg(k::uuid), '{}') FROM jsonb_object_keys(coalesce(p, '{}'::jsonb)) k
$$;
-- The rule itself, as the caller.
CREATE FUNCTION pop.rule() RETURNS text LANGUAGE sql AS $$
  SELECT 'payers ' || pop.payers(ARRAY(SELECT po FROM public.primary_own_payer_ids() po))
      || ' · jobs ' || pop.jobs(ARRAY(SELECT pj FROM public.primary_payer_job_ids() pj))
      || ' · A ' || public.primary_reads_payer('00000000-0000-0000-0000-000000400c0a')::text
      || ' · C ' || public.primary_reads_payer('00000000-0000-0000-0000-000000400c0c')::text
      || ' · J2 bill ' || public.primary_reads_invoice_payer('00000000-0000-0000-0000-000000400d02')::text
      || ' · J4 bill ' || public.primary_reads_invoice_payer('00000000-0000-0000-0000-000000400d04')::text
$$;
-- The pay speeds, as the caller: whether the company's median is there, and the bed's payers in each keyed map.
CREATE FUNCTION pop.speeds() RETURNS text LANGUAGE plpgsql AS $$
DECLARE v jsonb := public.get_billed_customer_pay_speeds();
BEGIN
  IF v IS NULL THEN RETURN 'null'; END IF;
  RETURN 'company ' || CASE WHEN jsonb_typeof(v->'company') = 'object' THEN 'yes' ELSE 'no' END
      || ' · customers ' || pop.payers(pop.keys(v->'customers'))
      || ' · types ' || pop.payers(pop.keys(v->'customerTypes'))
      || ' · receipts ' || pop.payers(pop.keys(v->'receipts'))
      || ' · quality ' || CASE WHEN jsonb_typeof(v->'quality') = 'object' THEN 'yes' ELSE 'no' END;
END $$;
-- The four reads that list by job, as the caller: "null" when a read answers nothing at all.
CREATE FUNCTION pop.by_job() RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  d jsonb := public.list_job_promised_pay_dates();
  p jsonb := public.list_job_payment_promises();
  r jsonb := public.list_payment_promise_records();
  c text;
BEGIN
  BEGIN
    SELECT pop.jobs(coalesce(array_agg(x.job_id), '{}')) INTO c FROM public.list_ar_returned_check_payers(30) x;
  EXCEPTION WHEN OTHERS THEN
    c := CASE WHEN SQLERRM ~* 'not authorized' THEN 'shut' ELSE SQLERRM END;
  END;
  RETURN 'dates ' || CASE WHEN d IS NULL THEN 'null' ELSE pop.jobs(pop.keys(d)) END
      || ' · promises ' || CASE WHEN p IS NULL THEN 'null' ELSE pop.jobs(ARRAY(SELECT (e->>'jobId')::uuid FROM jsonb_array_elements(p) e)) END
      || ' · records ' || CASE WHEN r IS NULL THEN 'null' ELSE pop.jobs(ARRAY(SELECT (e->>'jobId')::uuid FROM jsonb_array_elements(r) e)) END
      || ' · returned checks ' || c;
END $$;
-- The three tables, as the caller, under their read policies.
CREATE FUNCTION pop.tables() RETURNS text LANGUAGE sql AS $$
  SELECT 'calendars ' || pop.payers(ARRAY(SELECT payer_customer_id FROM public.payer_pay_calendars))
      || ' · accepted ' || coalesce((SELECT string_agg(right(invoice_id::text, 2), ',' ORDER BY invoice_id) FROM public.invoice_payer_acceptances WHERE invoice_id::text LIKE '00000000-0000-0000-0000-000000400d0_'), 'none')
      || ' · due days ' || coalesce((SELECT string_agg(right(invoice_id::text, 2), ',' ORDER BY invoice_id) FROM public.invoice_due_days WHERE invoice_id::text LIKE '00000000-0000-0000-0000-000000400d0_'), 'none')
$$;
-- One job's own read of its promises, which keeps to the job's people.
CREATE FUNCTION pop.promise_on(p_job uuid) RETURNS text LANGUAGE sql AS $$
  SELECT CASE WHEN public.list_job_payment_promises_for(p_job) IS NULL THEN 'null' ELSE 'read' END
$$;
GRANT USAGE ON SCHEMA pop TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA pop TO anon, authenticated, service_role;

-- ---------- The file as it leaves the database ----------

SELECT pop.same('the six bodies are this file''s', (
  SELECT string_agg(p.proname || ' ' || md5(p.prosrc), E'\n' ORDER BY p.proname) FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.proname IN ('can_read_payment_promises', 'list_job_payment_promises', 'list_payment_promise_records', 'get_billed_customer_pay_speeds', 'list_job_promised_pay_dates', 'list_ar_returned_check_payers')
), E'can_read_payment_promises 0389aea8d4786c41bd69275d0aa3c9f1\nget_billed_customer_pay_speeds 55f5cc700c00065c5594abc404065168\nlist_ar_returned_check_payers c205aa052b9aff9e560b82ce2e51efe3\nlist_job_payment_promises cd5013cf244956d417d0b658a04d76fa\nlist_job_promised_pay_dates d29c0719fed8cb68c339d01052479bc7\nlist_payment_promise_records 5c85a2dbea02d60d935c5bea586b3173');
SELECT pop.same('the four helpers are definers that anon cannot call', (
  SELECT string_agg(p.proname || ' ' || p.prosecdef::text || ' ' || has_function_privilege('anon', p.oid, 'EXECUTE')::text || ' ' || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text, ', ' ORDER BY p.proname)
    FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('primary_own_payer_ids', 'primary_payer_job_ids', 'primary_reads_payer', 'primary_reads_invoice_payer')
), 'primary_own_payer_ids true false true, primary_payer_job_ids true false true, primary_reads_invoice_payer true false true, primary_reads_payer true false true');
SELECT pop.same('the three read policies ask the gate and the rule', (
  SELECT string_agg(tablename || ': ' || (qual LIKE '%can_read_payment_promises()%')::text || ' ' || (qual LIKE '%primary_reads_%')::text, ', ' ORDER BY tablename) FROM pg_policies
   WHERE schemaname = 'public' AND policyname LIKE '%_select_billed_money' AND tablename IN ('payer_pay_calendars', 'invoice_payer_acceptances', 'invoice_due_days')
), 'invoice_due_days: true true, invoice_payer_acceptances: true true, payer_pay_calendars: true true');

SET LOCAL ROLE authenticated;

-- ---------- Luis, a primary with one job: payers A and B, jobs J1, J2 and J3 ----------

SELECT pop.as_user('00000000-0000-0000-0000-000000400a01');
SELECT pop.same('Luis is not named by the whole-company gate', public.can_read_payment_promises()::text, 'false');
SELECT pop.same('Luis''s rule', pop.rule(), 'payers A,B · jobs J1,J2,J3 · A true · C false · J2 bill true · J4 bill false');
SELECT pop.same('Luis reads the pay speeds of his own payers, and the company''s median', pop.speeds(), 'company yes · customers A,B · types A,B · receipts A,B · quality yes');
SELECT pop.same('Luis reads who pays when on his payers'' jobs', pop.by_job(), 'dates J1,J2,J3 · promises J1,J2,J3 · records J1,J2,J3 · returned checks J2');
SELECT pop.same('Luis reads the calendar, the accepted day and the due day of his payers', pop.tables(), 'calendars A · accepted 02 · due days 02');
-- The per-job read was not widened: it keeps to the job's people, so J2 is read through the lists and not here.
SELECT pop.same('Luis reads the promises of his own job by the per-job read', pop.promise_on('00000000-0000-0000-0000-000000400f01'), 'read');
SELECT pop.same('and not another job''s, though its payer is his', pop.promise_on('00000000-0000-0000-0000-000000400f02'), 'null');

-- ---------- Pat, a primary on nothing ----------

SELECT pop.as_user('00000000-0000-0000-0000-000000400a02');
SELECT pop.same('Pat is not named by the whole-company gate', public.can_read_payment_promises()::text, 'false');
SELECT pop.same('Pat''s rule', pop.rule(), 'payers none · jobs none · A false · C false · J2 bill false · J4 bill false');
SELECT pop.same('Pat reads no payer''s pay speed, and the company''s median', pop.speeds(), 'company yes · customers none · types none · receipts none · quality yes');
SELECT pop.same('Pat reads who pays when on no job', pop.by_job(), 'dates none · promises none · records none · returned checks none');
SELECT pop.same('Pat reads none of the three tables', pop.tables(), 'calendars none · accepted none · due days none');
SELECT pop.same('Pat reads no job''s promises by the per-job read', pop.promise_on('00000000-0000-0000-0000-000000400f01'), 'null');

-- ---------- The office reads as before ----------

SELECT pop.as_user('00000000-0000-0000-0000-000000400a03');
SELECT pop.same('Rosa is named by the gate', public.can_read_payment_promises()::text, 'true');
SELECT pop.same('the rule answers Rosa nothing: it is a primary''s', pop.rule(), 'payers none · jobs none · A false · C false · J2 bill false · J4 bill false');
SELECT pop.same('Rosa reads every payer''s pay speed', pop.speeds(), 'company yes · customers A,B,C · types A,B,C · receipts A,B,C · quality yes');
SELECT pop.same('Rosa reads who pays when on every job', pop.by_job(), 'dates J1,J2,J3,J4 · promises J1,J2,J3,J4 · records J1,J2,J3,J4 · returned checks J2,J4');
SELECT pop.same('Rosa reads the three tables whole', pop.tables(), 'calendars A,C · accepted 02,04 · due days 02,04');
SELECT pop.as_user('00000000-0000-0000-0000-000000400a04');
SELECT pop.same('Cal is named by the gate', public.can_read_payment_promises()::text, 'true');
SELECT pop.same('Cal reads every payer''s pay speed', pop.speeds(), 'company yes · customers A,B,C · types A,B,C · receipts A,B,C · quality yes');
SELECT pop.same('Cal reads who pays when on every job', pop.by_job(), 'dates J1,J2,J3,J4 · promises J1,J2,J3,J4 · records J1,J2,J3,J4 · returned checks J2,J4');
SELECT pop.same('Cal reads the three tables whole', pop.tables(), 'calendars A,C · accepted 02,04 · due days 02,04');
SELECT pop.as_user('00000000-0000-0000-0000-000000400a05');
SELECT pop.same('Mo is named by the gate', public.can_read_payment_promises()::text, 'true');
SELECT pop.same('Mo reads every payer''s pay speed', pop.speeds(), 'company yes · customers A,B,C · types A,B,C · receipts A,B,C · quality yes');
SELECT pop.same('Mo reads who pays when on every job', pop.by_job(), 'dates J1,J2,J3,J4 · promises J1,J2,J3,J4 · records J1,J2,J3,J4 · returned checks J2,J4');
SELECT pop.same('Mo reads the three tables whole', pop.tables(), 'calendars A,C · accepted 02,04 · due days 02,04');

-- ---------- A helper reads none of it, as before ----------

SELECT pop.as_user('00000000-0000-0000-0000-000000400a06');
SELECT pop.same('Hal is not named by the gate', public.can_read_payment_promises()::text, 'false');
SELECT pop.same('Hal reads no pay speed', pop.speeds(), 'null');
SELECT pop.same('Hal reads no list', pop.by_job(), 'dates null · promises null · records null · returned checks shut');
SELECT pop.same('Hal reads none of the three tables', pop.tables(), 'calendars none · accepted none · due days none');
RESET ROLE;

-- ---------- Luis's job changes hands: the rule follows the job ----------

SAVEPOINT hands;
-- The change is the bed's own, made as postgres with the master's name on it for any trigger that asks who.
SELECT pop.as_user('00000000-0000-0000-0000-000000400a05');
UPDATE public.jobs_ledger SET account_manager_user_id = '00000000-0000-0000-0000-000000400a02' WHERE id = '00000000-0000-0000-0000-000000400f01';
SET LOCAL ROLE authenticated;
SELECT pop.as_user('00000000-0000-0000-0000-000000400a01');
SELECT pop.same('with J1 handed on, Luis reads who pays when on no job', pop.by_job(), 'dates none · promises none · records none · returned checks none');
SELECT pop.as_user('00000000-0000-0000-0000-000000400a02');
SELECT pop.same('and Pat reads Luis''s old payers', pop.by_job(), 'dates J1,J2,J3 · promises J1,J2,J3 · records J1,J2,J3 · returned checks J2');
RESET ROLE;
ROLLBACK TO SAVEPOINT hands;

-- ---------- The mutant: the role back in the whole-company gate ----------

-- What this file closes. With the gate as it stood, a primary on nothing reads every job's promises and every
-- payer's calendar, since each reader takes the gate's yes for the whole company.
SAVEPOINT mutant;
CREATE OR REPLACE FUNCTION public.can_read_payment_promises()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.is_dev()
      OR public.is_assistant()
      OR EXISTS (
           SELECT 1 FROM public.users u
           WHERE u.id = (SELECT auth.uid()) AND u.role IN ('master_technician', 'controller', 'primary')
         );
$function$;
SET LOCAL ROLE authenticated;
SELECT pop.as_user('00000000-0000-0000-0000-000000400a02');
SELECT pop.same('the mutant: Pat reads every job''s promises and records', (
  SELECT 'promises ' || pop.jobs(ARRAY(SELECT (e->>'jobId')::uuid FROM jsonb_array_elements(public.list_job_payment_promises()) e))
      || ' · records ' || pop.jobs(ARRAY(SELECT (e->>'jobId')::uuid FROM jsonb_array_elements(public.list_payment_promise_records()) e))
), 'promises J1,J2,J3,J4 · records J1,J2,J3,J4');
SELECT pop.same('the mutant: Pat reads the three tables whole', pop.tables(), 'calendars A,C · accepted 02,04 · due days 02,04');
RESET ROLE;
ROLLBACK TO SAVEPOINT mutant;

DO $$ BEGIN RAISE NOTICE 'primary_own_payers PASSED'; END $$;
ROLLBACK;
