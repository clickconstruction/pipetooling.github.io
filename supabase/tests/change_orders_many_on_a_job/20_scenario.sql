-- A job takes more than one change order (punch list #491, call K1, migration *_change_orders_many_on_a_job). The
-- baseline's unique index held a job to one estimates row. Held here: the old index is gone and the two new ones
-- are in; two change orders go on one job; a job made from an estimate takes its first change order and its
-- second through apply_estimate_to_job, the press; a job still takes one estimate that is not a change order;
-- and the combine carries a source job's change orders to the kept job, the ones on it and the ones written for
-- it, and unlinks only an estimate, when the kept job has one of its own. Fixtures are written as postgres; the
-- press runs as an assistant and each combine as the dev, under RLS. Everything rolls back. Raises on the first
-- failed assertion; ends with "change_orders_many_on_a_job PASSED". See
-- scripts/pgtest-change-orders-many-on-a-job.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- Dee is the dev who combines. Rosa is the assistant who presses Put on job. Mo is the master the rows belong to.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000000491a01', 'dee@manyco.test'),
  ('00000000-0000-0000-0000-000000491a03', 'rosa@manyco.test'),
  ('00000000-0000-0000-0000-000000491a07', 'mo@manyco.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-000000491a01', 'dee@manyco.test', 'Many Dee', 'dev', false, false),
  ('00000000-0000-0000-0000-000000491a03', 'rosa@manyco.test', 'Many Rosa', 'assistant', false, false),
  ('00000000-0000-0000-0000-000000491a07', 'mo@manyco.test', 'Many Mo', 'master_technician', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000000491b01', 'Many Change Orders Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-000000491c01', '00000000-0000-0000-0000-000000491a07', 'Harlow Test Homes');

-- J1 holds nothing yet. J2 was made from an estimate. S1 into T1 and S2 into T2 are the two combines.
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, bill_to_party, revenue, payments_made, status) VALUES
  ('00000000-0000-0000-0000-000000491f01', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491b01', '4911', 'Many bed J1', 'Harlow Test Homes', '00000000-0000-0000-0000-000000491c01', 'customer', 1000, 0, 'working'),
  ('00000000-0000-0000-0000-000000491f02', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491b01', '4912', 'Many bed J2', 'Harlow Test Homes', '00000000-0000-0000-0000-000000491c01', 'customer', 1000, 0, 'working'),
  ('00000000-0000-0000-0000-000000491f11', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491b01', '4921', 'Many bed S1', 'Harlow Test Homes', '00000000-0000-0000-0000-000000491c01', 'customer', 1000, 0, 'working'),
  ('00000000-0000-0000-0000-000000491f21', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491b01', '4931', 'Many bed T1', 'Harlow Test Homes', '00000000-0000-0000-0000-000000491c01', 'customer', 1000, 0, 'working'),
  ('00000000-0000-0000-0000-000000491f12', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491b01', '4922', 'Many bed S2', 'Harlow Test Homes', '00000000-0000-0000-0000-000000491c01', 'customer', 1000, 0, 'working'),
  ('00000000-0000-0000-0000-000000491f22', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491b01', '4932', 'Many bed T2', 'Harlow Test Homes', '00000000-0000-0000-0000-000000491c01', 'customer', 1000, 0, 'working');

INSERT INTO public.estimates (id, master_user_id, created_by, status, doc_kind, change_order_fields, total_cents, job_ledger_id, contract_job_id) VALUES
  -- Three signed change orders with no job yet, for J1.
  ('00000000-0000-0000-0000-000000491e01', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'change_order', '{}'::jsonb, 10000, NULL, NULL),
  ('00000000-0000-0000-0000-000000491e02', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'change_order', '{}'::jsonb, 15000, NULL, NULL),
  ('00000000-0000-0000-0000-000000491e03', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'change_order', '{}'::jsonb, 20000, NULL, NULL),
  -- J2's own estimate, and two signed change orders for the press.
  ('00000000-0000-0000-0000-000000491e04', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'estimate', NULL, 50000, '00000000-0000-0000-0000-000000491f02', NULL),
  ('00000000-0000-0000-0000-000000491e05', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'change_order', '{}'::jsonb, 12500, NULL, NULL),
  ('00000000-0000-0000-0000-000000491e06', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'change_order', '{}'::jsonb, 30000, NULL, NULL),
  -- Two estimates that are not change orders, on no job.
  ('00000000-0000-0000-0000-000000491e07', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'draft', 'estimate', NULL, 40000, NULL, NULL),
  ('00000000-0000-0000-0000-000000491e08', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'draft', 'estimate', NULL, 45000, NULL, NULL),
  -- S1: its estimate, a change order on it, and one written for it that is not on it yet. T1: its estimate and a change order.
  ('00000000-0000-0000-0000-000000491e11', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'estimate', NULL, 60000, '00000000-0000-0000-0000-000000491f11', NULL),
  ('00000000-0000-0000-0000-000000491e12', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'change_order', '{}'::jsonb, 7000, '00000000-0000-0000-0000-000000491f11', NULL),
  ('00000000-0000-0000-0000-000000491e13', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'change_order', '{}'::jsonb, 8000, NULL, '00000000-0000-0000-0000-000000491f11'),
  ('00000000-0000-0000-0000-000000491e21', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'estimate', NULL, 65000, '00000000-0000-0000-0000-000000491f21', NULL),
  ('00000000-0000-0000-0000-000000491e22', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'change_order', '{}'::jsonb, 9000, '00000000-0000-0000-0000-000000491f21', NULL),
  -- S2: its estimate and a change order. T2 holds a change order and no estimate.
  ('00000000-0000-0000-0000-000000491e31', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'estimate', NULL, 70000, '00000000-0000-0000-0000-000000491f12', NULL),
  ('00000000-0000-0000-0000-000000491e32', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'change_order', '{}'::jsonb, 5000, '00000000-0000-0000-0000-000000491f12', NULL),
  ('00000000-0000-0000-0000-000000491e41', '00000000-0000-0000-0000-000000491a07', '00000000-0000-0000-0000-000000491a07', 'customer_accepted', 'change_order', '{}'::jsonb, 6000, '00000000-0000-0000-0000-000000491f22', NULL);

CREATE SCHEMA mco;
CREATE FUNCTION mco.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION mco.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- A row put on a job by hand: "on <the job's last two>", or the index that refused it.
CREATE FUNCTION mco.put(p_estimate uuid, p_job uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_index text;
BEGIN
  BEGIN
    UPDATE public.estimates SET job_ledger_id = p_job WHERE id = p_estimate;
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS v_index = CONSTRAINT_NAME;
    RETURN 'refused: ' || v_index;
  END;
  RETURN 'on ' || right(p_job::text, 2);
END $$;
-- The press's answer: the last two characters of the job it answers, or "raised: <its exception>".
CREATE FUNCTION mco.apply(p_estimate uuid, p_job uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v uuid;
BEGIN
  BEGIN
    v := public.apply_estimate_to_job(p_estimate, p_job, '[]'::jsonb);
  EXCEPTION WHEN OTHERS THEN
    RETURN 'raised: ' || left(SQLERRM, 80);
  END;
  RETURN 'job ' || right(v::text, 2);
END $$;
-- One combine as the caller: "ok · estimate unlinked true", or the refusal's own words.
CREATE FUNCTION mco.combine(p_from uuid, p_to uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v jsonb := public.migrate_job_ledger_costs_and_delete(p_from, p_to);
BEGIN
  IF coalesce((v->>'ok')::boolean, false) IS NOT TRUE THEN RETURN 'refused: ' || coalesce(v->>'error', v::text); END IF;
  RETURN 'ok · estimate unlinked ' || coalesce(v->>'estimate_unlinked', 'no word');
END $$;
-- Where each row is: its last two, the job it is on and the job it names, "--" for none.
CREATE FUNCTION mco.where_is(VARIADIC p_ids uuid[]) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT string_agg(right(e.id::text, 2) || ':' || coalesce(right(e.job_ledger_id::text, 2), '--') || '/' || coalesce(right(e.contract_job_id::text, 2), '--'), ' ' ORDER BY e.id)
  FROM public.estimates e WHERE e.id = ANY(p_ids)
$$;
CREATE FUNCTION mco.job_there(p_job uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT CASE WHEN EXISTS (SELECT 1 FROM public.jobs_ledger j WHERE j.id = p_job) THEN 'there' ELSE 'gone' END
$$;
GRANT USAGE ON SCHEMA mco TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA mco TO anon, authenticated, service_role;

-- ---------- 1. The file as it leaves the database ----------

SELECT mco.same('the old index is gone and the two new ones are in, one of them unique', (
  SELECT string_agg(i.indexname || ':' || (i.indexdef LIKE 'CREATE UNIQUE INDEX%')::text, ' ' ORDER BY i.indexname) FROM pg_indexes i
   WHERE i.schemaname = 'public' AND i.tablename = 'estimates'
     AND i.indexname IN ('estimates_job_ledger_id_unique', 'estimates_job_one_estimate', 'idx_estimates_job_ledger_id')
), 'estimates_job_one_estimate:true idx_estimates_job_ledger_id:false');
SELECT mco.same('the combine includes job issue history', (
  SELECT md5(p.prosrc) FROM pg_proc p WHERE p.oid = 'public.migrate_job_ledger_costs_and_delete(uuid, uuid, boolean)'::regprocedure
), '677f537716867908f1ec4c4c4a3794b9');

-- ---------- 2. Two change orders on one job ----------

SELECT mco.same('a first change order goes on J1', mco.put('00000000-0000-0000-0000-000000491e01', '00000000-0000-0000-0000-000000491f01'), 'on 01');
SELECT mco.same('a second change order goes on J1', mco.put('00000000-0000-0000-0000-000000491e02', '00000000-0000-0000-0000-000000491f01'), 'on 01');
SELECT mco.same('both are on J1 and both name it', mco.where_is('00000000-0000-0000-0000-000000491e01', '00000000-0000-0000-0000-000000491e02'), '01:01/01 02:01/01');

-- ---------- 3. The press, as the assistant ----------

SELECT mco.as_user('00000000-0000-0000-0000-000000491a03');
SET LOCAL ROLE authenticated;
SELECT mco.same('Put on job takes a third change order on J1', mco.apply('00000000-0000-0000-0000-000000491e03', '00000000-0000-0000-0000-000000491f01'), 'job 01');
SELECT mco.same('a job made from an estimate takes its first change order', mco.apply('00000000-0000-0000-0000-000000491e05', '00000000-0000-0000-0000-000000491f02'), 'job 02');
SELECT mco.same('and its second', mco.apply('00000000-0000-0000-0000-000000491e06', '00000000-0000-0000-0000-000000491f02'), 'job 02');
SELECT mco.same('a second press on the same change order answers the same job', mco.apply('00000000-0000-0000-0000-000000491e06', '00000000-0000-0000-0000-000000491f02'), 'job 02');
RESET ROLE;
SELECT mco.same('J2 holds its estimate and both change orders', mco.where_is('00000000-0000-0000-0000-000000491e04', '00000000-0000-0000-0000-000000491e05', '00000000-0000-0000-0000-000000491e06'), '04:02/-- 05:02/02 06:02/02');
SELECT mco.same('J1 holds three', mco.where_is('00000000-0000-0000-0000-000000491e01', '00000000-0000-0000-0000-000000491e02', '00000000-0000-0000-0000-000000491e03'), '01:01/01 02:01/01 03:01/01');

-- ---------- 4. A job still takes one estimate that is not a change order ----------

SELECT mco.same('a second estimate on J2 is refused by the new index', mco.put('00000000-0000-0000-0000-000000491e07', '00000000-0000-0000-0000-000000491f02'), 'refused: estimates_job_one_estimate');
SELECT mco.same('J1 holds change orders alone, so it takes an estimate', mco.put('00000000-0000-0000-0000-000000491e07', '00000000-0000-0000-0000-000000491f01'), 'on 01');
SELECT mco.same('and then no second one', mco.put('00000000-0000-0000-0000-000000491e08', '00000000-0000-0000-0000-000000491f01'), 'refused: estimates_job_one_estimate');
SELECT mco.same('the refused estimate is on no job', mco.where_is('00000000-0000-0000-0000-000000491e08'), '08:--/--');

-- ---------- 5. A combine where both jobs hold an estimate ----------

SELECT mco.as_user('00000000-0000-0000-0000-000000491a01');
SET LOCAL ROLE authenticated;
SELECT mco.same('S1 into T1', mco.combine('00000000-0000-0000-0000-000000491f11', '00000000-0000-0000-0000-000000491f21'), 'ok · estimate unlinked true');
RESET ROLE;
SELECT mco.same('S1 is gone', mco.job_there('00000000-0000-0000-0000-000000491f11'), 'gone');
SELECT mco.same('S1''s estimate dropped its job, its change order on the job moved to T1, and the one written for S1 names T1',
  mco.where_is('00000000-0000-0000-0000-000000491e11', '00000000-0000-0000-0000-000000491e12', '00000000-0000-0000-0000-000000491e13'), '11:--/-- 12:21/21 13:--/21');
SELECT mco.same('T1 keeps its own estimate and change order', mco.where_is('00000000-0000-0000-0000-000000491e21', '00000000-0000-0000-0000-000000491e22'), '21:21/-- 22:21/21');

-- ---------- 6. A combine onto a job that holds a change order and no estimate ----------

SELECT mco.as_user('00000000-0000-0000-0000-000000491a01');
SET LOCAL ROLE authenticated;
SELECT mco.same('S2 into T2', mco.combine('00000000-0000-0000-0000-000000491f12', '00000000-0000-0000-0000-000000491f22'), 'ok · estimate unlinked false');
RESET ROLE;
SELECT mco.same('S2 is gone', mco.job_there('00000000-0000-0000-0000-000000491f12'), 'gone');
SELECT mco.same('S2''s estimate and its change order both moved to T2, beside T2''s own change order',
  mco.where_is('00000000-0000-0000-0000-000000491e31', '00000000-0000-0000-0000-000000491e32', '00000000-0000-0000-0000-000000491e41'), '31:22/-- 32:22/22 41:22/22');

DO $$ BEGIN RAISE NOTICE 'change_orders_many_on_a_job PASSED'; END $$;
ROLLBACK;
