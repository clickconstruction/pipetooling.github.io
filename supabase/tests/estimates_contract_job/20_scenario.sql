-- estimates.contract_job_id (punch list #491, PR 7): the one typed column that names a change order's job, and
-- the trigger estimates_fill_contract_job that fills it. Held here: each of the three ways a change order used
-- to name its job fills the column, a job the change order is on wins over everything, a value somebody set is
-- kept, a bid with two jobs or none leaves it empty, a marker that is not a job never raises, another kind of
-- estimate is never touched, and a signed change order can still be put on a job.
-- Everything rolls back. Raises on the first failed assertion; ends with "estimates_contract_job PASSED".
-- See scripts/pgtest-estimates-contract-job.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

INSERT INTO auth.users (id, email) VALUES ('00000000-0000-0000-0000-0000000c7a01', 'mo@contractjob.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-0000000c7a01', 'mo@contractjob.test', 'Contract Mo', 'master_technician', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-0000000c7b01', 'Contract Job Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES ('00000000-0000-0000-0000-0000000c7c01', '00000000-0000-0000-0000-0000000c7a01', 'Ridgeway Test Builders');

-- B1 has one job, B2 has two, B3 has none.
INSERT INTO public.bids (id, created_by, estimator_id, service_type_id, project_name, customer_id) VALUES
  ('00000000-0000-0000-0000-0000000c7d01', '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7b01', 'Cedar Test Bldg A', '00000000-0000-0000-0000-0000000c7c01'),
  ('00000000-0000-0000-0000-0000000c7d02', '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7b01', 'Cedar Test Bldg B', '00000000-0000-0000-0000-0000000c7c01'),
  ('00000000-0000-0000-0000-0000000c7d03', '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7b01', 'Cedar Test Bldg C', '00000000-0000-0000-0000-0000000c7c01');
-- J1 came from B1. J2 and J3 came from B2. J4 came from no bid.
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, customer_id, bill_to_party, revenue, payments_made, status, bid_id) VALUES
  ('00000000-0000-0000-0000-0000000c7f01', '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7b01', '7101', 'Bldg A plumbing', 'Ridgeway Test Builders', '00000000-0000-0000-0000-0000000c7c01', 'customer', 1000, 0, 'working', '00000000-0000-0000-0000-0000000c7d01'),
  ('00000000-0000-0000-0000-0000000c7f02', '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7b01', '7102', 'Bldg B rough', 'Ridgeway Test Builders', '00000000-0000-0000-0000-0000000c7c01', 'customer', 1000, 0, 'working', '00000000-0000-0000-0000-0000000c7d02'),
  ('00000000-0000-0000-0000-0000000c7f03', '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7b01', '7103', 'Bldg B trim', 'Ridgeway Test Builders', '00000000-0000-0000-0000-0000000c7c01', 'customer', 1000, 0, 'working', '00000000-0000-0000-0000-0000000c7d02'),
  ('00000000-0000-0000-0000-0000000c7f04', '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7b01', '7104', 'Service call', 'Ridgeway Test Builders', '00000000-0000-0000-0000-0000000c7c01', 'customer', 1000, 0, 'working', NULL);

CREATE SCHEMA ccj;
CREATE FUNCTION ccj.same(label text, got uuid, want uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION '% differs. got %, want %', label, coalesce(got::text, 'NULL'), coalesce(want::text, 'NULL'); END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- One estimates row, as its writers make it, and the job the column then names.
CREATE FUNCTION ccj.written(p_id uuid, p_kind text, p_bid uuid, p_marker jsonb, p_set uuid DEFAULT NULL, p_status text DEFAULT 'draft') RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v uuid;
BEGIN
  INSERT INTO public.estimates (id, master_user_id, created_by, status, doc_kind, change_order_fields, bid_id, field_write_up, contract_job_id)
  VALUES (p_id, '00000000-0000-0000-0000-0000000c7a01', '00000000-0000-0000-0000-0000000c7a01', p_status::public.estimate_status, p_kind,
          CASE WHEN p_kind = 'change_order' THEN '{}'::jsonb ELSE NULL END, p_bid, p_marker, p_set)
  RETURNING contract_job_id INTO v;
  RETURN v;
END $$;
CREATE FUNCTION ccj.job_of(p_id uuid) RETURNS uuid LANGUAGE sql AS $$ SELECT contract_job_id FROM public.estimates WHERE id = p_id $$;
CREATE FUNCTION ccj.marker(p_job text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('started_at', '2026-12-08T15:00:00Z', 'job', jsonb_build_object('id', p_job, 'hcp', '', 'name', 'A test job', 'address', '', 'customer_id', NULL))
$$;

-- 1 · Written, each way.
SELECT ccj.same('a change order on a bid with one job is that job''s',
  ccj.written('00000000-0000-0000-0000-0000000c7e01', 'change_order', '00000000-0000-0000-0000-0000000c7d01', NULL), '00000000-0000-0000-0000-0000000c7f01');
SELECT ccj.same('a bid with two jobs leaves it empty',
  ccj.written('00000000-0000-0000-0000-0000000c7e02', 'change_order', '00000000-0000-0000-0000-0000000c7d02', NULL), NULL);
SELECT ccj.same('a bid with no job leaves it empty',
  ccj.written('00000000-0000-0000-0000-0000000c7e03', 'change_order', '00000000-0000-0000-0000-0000000c7d03', NULL), NULL);
SELECT ccj.same('the field wizard''s marker names the job',
  ccj.written('00000000-0000-0000-0000-0000000c7e04', 'change_order', NULL, ccj.marker('00000000-0000-0000-0000-0000000c7f04')), '00000000-0000-0000-0000-0000000c7f04');
SELECT ccj.same('the marker wins over the bid',
  ccj.written('00000000-0000-0000-0000-0000000c7e05', 'change_order', '00000000-0000-0000-0000-0000000c7d01', ccj.marker('00000000-0000-0000-0000-0000000c7f04')), '00000000-0000-0000-0000-0000000c7f04');
SELECT ccj.same('a marker for a job that is gone falls to the bid',
  ccj.written('00000000-0000-0000-0000-0000000c7e06', 'change_order', '00000000-0000-0000-0000-0000000c7d01', ccj.marker('00000000-0000-0000-0000-0000000c7fff')), '00000000-0000-0000-0000-0000000c7f01');
SELECT ccj.same('a marker that is not an id raises nothing and names nothing',
  ccj.written('00000000-0000-0000-0000-0000000c7e07', 'change_order', NULL, ccj.marker('not-a-job')), NULL);
SELECT ccj.same('a marker with no job names nothing',
  ccj.written('00000000-0000-0000-0000-0000000c7e08', 'change_order', NULL, '{"started_at": "2026-12-08T15:00:00Z", "job": null}'::jsonb), NULL);
SELECT ccj.same('a value somebody set is kept, on a bid with two jobs',
  ccj.written('00000000-0000-0000-0000-0000000c7e09', 'change_order', '00000000-0000-0000-0000-0000000c7d02', NULL, '00000000-0000-0000-0000-0000000c7f02'), '00000000-0000-0000-0000-0000000c7f02');
SELECT ccj.same('an estimate of another kind is never filled',
  ccj.written('00000000-0000-0000-0000-0000000c7e0a', 'estimate', '00000000-0000-0000-0000-0000000c7d01', ccj.marker('00000000-0000-0000-0000-0000000c7f04')), NULL);

-- 2 · Changed afterwards.
UPDATE public.estimates SET job_ledger_id = '00000000-0000-0000-0000-0000000c7f03' WHERE id = '00000000-0000-0000-0000-0000000c7e02';
SELECT ccj.same('put on a job, an empty one takes that job', ccj.job_of('00000000-0000-0000-0000-0000000c7e02'), '00000000-0000-0000-0000-0000000c7f03');
UPDATE public.estimates SET job_ledger_id = '00000000-0000-0000-0000-0000000c7f04' WHERE id = '00000000-0000-0000-0000-0000000c7e09';
SELECT ccj.same('put on a job, the job wins over the value somebody set', ccj.job_of('00000000-0000-0000-0000-0000000c7e09'), '00000000-0000-0000-0000-0000000c7f04');
UPDATE public.estimates SET bid_id = '00000000-0000-0000-0000-0000000c7d01' WHERE id = '00000000-0000-0000-0000-0000000c7e03';
SELECT ccj.same('moved to a bid with one job, it takes that job', ccj.job_of('00000000-0000-0000-0000-0000000c7e03'), '00000000-0000-0000-0000-0000000c7f01');
UPDATE public.estimates SET internal_notes = 'a note' WHERE id = '00000000-0000-0000-0000-0000000c7e07';
SELECT ccj.same('a save that names none of the three leaves it as it was', ccj.job_of('00000000-0000-0000-0000-0000000c7e07'), NULL);
UPDATE public.estimates SET doc_kind = 'change_order', change_order_fields = '{}'::jsonb WHERE id = '00000000-0000-0000-0000-0000000c7e0a';
SELECT ccj.same('an estimate turned into a change order is filled then', ccj.job_of('00000000-0000-0000-0000-0000000c7e0a'), '00000000-0000-0000-0000-0000000c7f04');

-- 3 · A signed change order can still be put on a job: the column is not one of the fields a signature locks.
SELECT ccj.same('a signed change order on a bid with two jobs starts empty',
  ccj.written('00000000-0000-0000-0000-0000000c7e0b', 'change_order', '00000000-0000-0000-0000-0000000c7d02', NULL, NULL, 'customer_accepted'), NULL);
UPDATE public.estimates SET job_ledger_id = '00000000-0000-0000-0000-0000000c7f02' WHERE id = '00000000-0000-0000-0000-0000000c7e0b';
SELECT ccj.same('signed, then put on a job, it takes that job', ccj.job_of('00000000-0000-0000-0000-0000000c7e0b'), '00000000-0000-0000-0000-0000000c7f02');

-- 4 · The backfill statement of the migration, run again over rows the trigger already filled, changes nothing.
CREATE TEMP TABLE ccj_before ON COMMIT DROP AS SELECT id, contract_job_id FROM public.estimates WHERE id::text LIKE '00000000-0000-0000-0000-0000000c7e%';
UPDATE public.estimates e SET contract_job_id = e.contract_job_id
 WHERE e.doc_kind = 'change_order' AND e.contract_job_id IS NULL AND (e.job_ledger_id IS NOT NULL OR e.bid_id IS NOT NULL OR e.field_write_up IS NOT NULL);
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM public.estimates e JOIN ccj_before b ON b.id = e.id WHERE e.contract_job_id IS DISTINCT FROM b.contract_job_id;
  IF n <> 0 THEN RAISE EXCEPTION 'the backfill changed % rows the trigger had already settled', n; END IF;
  RAISE NOTICE 'ok: the backfill run again changes nothing';
END $$;

DO $$ BEGIN RAISE NOTICE 'estimates_contract_job PASSED'; END $$;
ROLLBACK;
