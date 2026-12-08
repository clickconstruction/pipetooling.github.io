-- A Specific Work line remembers its change order (punch list #491 PR 8, migration *_change_order_lines). Rosa, the
-- assistant, puts a signed change order of two lines on a job that already holds one line. Each new line carries the
-- change order, the old line carries none, and the job's price moves by the net. A second press adds nothing. A
-- change order with no lines, put on a second job, moves that job's price by its total and makes no line. (A job
-- takes one estimate or change order today, estimates_job_ledger_id_unique, so the second goes on a job of its
-- own.) When a change order is deleted its lines stay on the job and forget it. Everything rolls back. Raises on the first failed assertion; ends with
-- "change_order_lines PASSED". See scripts/pgtest-change-order-lines.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000c0a03', 'rosa@colines.test'),
  ('00000000-0000-0000-0000-0000000c0a07', 'mo@colines.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-0000000c0a03', 'rosa@colines.test', 'Lines Rosa', 'assistant', false, false),
  ('00000000-0000-0000-0000-0000000c0a07', 'mo@colines.test', 'Lines Mo', 'master_technician', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-0000000c0b01', 'Change Order Lines Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-0000000c0c01', '00000000-0000-0000-0000-0000000c0a07', 'Dana Whitfield');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, bill_to_party, revenue, payments_made, status) VALUES
  ('00000000-0000-0000-0000-0000000c0f01', '00000000-0000-0000-0000-0000000c0a07', '00000000-0000-0000-0000-0000000c0b01', '4201', 'Cedar Hollow Bldg C', 'Dana Whitfield', '00000000-0000-0000-0000-0000000c0c01', 'customer', 1000, 0, 'working'),
  ('00000000-0000-0000-0000-0000000c0f02', '00000000-0000-0000-0000-0000000c0a07', '00000000-0000-0000-0000-0000000c0b01', '4202', 'Cedar Hollow Bldg D', 'Dana Whitfield', '00000000-0000-0000-0000-0000000c0c01', 'customer', 500, 0, 'working');
-- The line the job already held.
INSERT INTO public.jobs_ledger_fixtures (id, job_id, name, count, line_unit_price, sequence_order) VALUES
  ('00000000-0000-0000-0000-0000000c0d01', '00000000-0000-0000-0000-0000000c0f01', 'Rough-in', 1, 1000, 0);
-- Three signed change orders with no job yet: the first has lines, the second has none, the third is deleted later.
INSERT INTO public.estimates (id, master_user_id, created_by, status, doc_kind, total_cents) VALUES
  ('00000000-0000-0000-0000-0000000c0e01', '00000000-0000-0000-0000-0000000c0a07', '00000000-0000-0000-0000-0000000c0a07', 'customer_accepted', 'change_order', 245000),
  ('00000000-0000-0000-0000-0000000c0e02', '00000000-0000-0000-0000-0000000c0a07', '00000000-0000-0000-0000-0000000c0a07', 'customer_accepted', 'change_order', 12500),
  ('00000000-0000-0000-0000-0000000c0e03', '00000000-0000-0000-0000-0000000c0a07', '00000000-0000-0000-0000-0000000c0a07', 'customer_accepted', 'change_order', 30000);

CREATE SCHEMA col;
CREATE FUNCTION col.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION col.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- The apply's answer in a few words: the last two characters of the job it answers, or "raised: <its exception>".
CREATE FUNCTION col.apply(p_estimate uuid, p_job uuid, p_lines jsonb) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v uuid;
BEGIN
  BEGIN
    v := public.apply_estimate_to_job(p_estimate, p_job, p_lines);
  EXCEPTION WHEN OTHERS THEN
    RETURN 'raised: ' || left(SQLERRM, 60);
  END;
  RETURN 'job ' || right(v::text, 2);
END $$;
-- A job's lines in order: name, extended price, and the last two characters of the change order each remembers.
CREATE FUNCTION col.lines(p_job uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT coalesce(string_agg(f.name || ' ' || round(f.count * coalesce(f.line_unit_price, 0), 2)::text || ' ' || coalesce(right(f.source_estimate_id::text, 2), 'none'), ' · ' ORDER BY f.sequence_order, f.name), 'no lines')
  FROM public.jobs_ledger_fixtures f WHERE f.job_id = p_job
$$;
CREATE FUNCTION col.revenue(p_job uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT revenue::text FROM public.jobs_ledger WHERE id = p_job
$$;
CREATE FUNCTION col.estimate_job(p_id uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT coalesce((SELECT j.hcp_number FROM public.estimates e JOIN public.jobs_ledger j ON j.id = e.job_ledger_id WHERE e.id = p_id), 'no job')
$$;
GRANT USAGE ON SCHEMA col TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA col TO anon, authenticated, service_role;

SET LOCAL ROLE authenticated;

-- 1 · Before anything: the job's one line remembers no change order.
SELECT col.as_user('00000000-0000-0000-0000-0000000c0a03');
SELECT col.same('the job starts with one line and no source', col.lines('00000000-0000-0000-0000-0000000c0f01'), 'Rough-in 1000.00 none');

-- 2 · Rosa puts the first change order on the job: an added line and a credit.
SELECT col.same('Rosa puts change order 1 on the job', col.apply('00000000-0000-0000-0000-0000000c0e01', '00000000-0000-0000-0000-0000000c0f01',
  '[{"name":"Reroute the main","count":1,"line_unit_price":2840,"sequence_order":0},{"name":"Credit: delete the stub-out","count":1,"line_unit_price":-390,"sequence_order":1}]'::jsonb), 'job 01');
SELECT col.same('each new line carries change order 1, the old line none', col.lines('00000000-0000-0000-0000-0000000c0f01'),
  'Rough-in 1000.00 none · Reroute the main 2840.00 01 · Credit: delete the stub-out -390.00 01');
SELECT col.same('the job price moved by the net', col.revenue('00000000-0000-0000-0000-0000000c0f01'), '3450.00');
SELECT col.same('change order 1 names the job', col.estimate_job('00000000-0000-0000-0000-0000000c0e01'), '4201');

-- 3 · A second press answers the same job and adds nothing.
SELECT col.same('a second press answers the same job', col.apply('00000000-0000-0000-0000-0000000c0e01', '00000000-0000-0000-0000-0000000c0f01',
  '[{"name":"Reroute the main","count":1,"line_unit_price":2840,"sequence_order":0}]'::jsonb), 'job 01');
SELECT col.same('and adds no line', col.lines('00000000-0000-0000-0000-0000000c0f01'),
  'Rough-in 1000.00 none · Reroute the main 2840.00 01 · Credit: delete the stub-out -390.00 01');
SELECT col.same('and moves no price', col.revenue('00000000-0000-0000-0000-0000000c0f01'), '3450.00');

-- 4 · A change order with no lines, on a second job, moves that job's price by its total and makes no line.
SELECT col.same('Rosa puts change order 2 on the second job', col.apply('00000000-0000-0000-0000-0000000c0e02', '00000000-0000-0000-0000-0000000c0f02', '[]'::jsonb), 'job 02');
SELECT col.same('it made no line', col.lines('00000000-0000-0000-0000-0000000c0f02'), 'no lines');
SELECT col.same('and moved the price by its total', col.revenue('00000000-0000-0000-0000-0000000c0f02'), '625.00');
SELECT col.same('the first job is as it was', col.revenue('00000000-0000-0000-0000-0000000c0f01'), '3450.00');

-- 5 · A deleted change order leaves its line on the job, and the line forgets it.
RESET ROLE;
INSERT INTO public.jobs_ledger_fixtures (id, job_id, name, count, line_unit_price, sequence_order, source_estimate_id) VALUES
  ('00000000-0000-0000-0000-0000000c0d09', '00000000-0000-0000-0000-0000000c0f01', 'Added hose bibb', 1, 300, 9, '00000000-0000-0000-0000-0000000c0e03');
SELECT col.same('the line carries change order 3', col.lines('00000000-0000-0000-0000-0000000c0f01'),
  'Rough-in 1000.00 none · Reroute the main 2840.00 01 · Credit: delete the stub-out -390.00 01 · Added hose bibb 300.00 03');
DELETE FROM public.estimates WHERE id = '00000000-0000-0000-0000-0000000c0e03';
SELECT col.same('the line stays and forgets it', col.lines('00000000-0000-0000-0000-0000000c0f01'),
  'Rough-in 1000.00 none · Reroute the main 2840.00 01 · Credit: delete the stub-out -390.00 01 · Added hose bibb 300.00 none');

DO $$ BEGIN RAISE NOTICE 'change_order_lines PASSED'; END $$;
ROLLBACK;
