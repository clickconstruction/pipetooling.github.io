-- A combine of two jobs carries what was paid in kind (v2.8869, punch list #301, migration *_combine_carries_in_kind).
-- Five combines on made-up jobs, one for each thing that can become of the source job's deal, and the lines that
-- count on the source as material. Fixtures are written as postgres; each combine runs as the dev, under RLS, as the
-- press does; everything rolls back. Raises on the first failed assertion; ends with "combine_in_kind PASSED". See
-- scripts/pgtest-combine-in-kind.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- Dee is a dev and the one combining. Mo is the master the jobs and the customers belong to.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-000000301a01', 'dee@inkind.test'),
  ('00000000-0000-0000-0000-000000301a02', 'mo@inkind.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-000000301a01', 'dee@inkind.test', 'Dee Dev', 'dev', false, false),
  ('00000000-0000-0000-0000-000000301a02', 'mo@inkind.test', 'Mo Master', 'master_technician', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000000301f09', 'In Kind Bed Work');
-- Larkfield Properties is the landlord who pays in kind. Orchard Homes is another customer.
INSERT INTO public.customers (id, master_user_id, name) VALUES
  ('00000000-0000-0000-0000-000000301c01', '00000000-0000-0000-0000-000000301a02', 'Larkfield Properties'),
  ('00000000-0000-0000-0000-000000301c02', '00000000-0000-0000-0000-000000301a02', 'Orchard Homes');
-- Two open deals of the landlord's: the rent credit (D1) and a second one (D2).
INSERT INTO public.in_kind_arrangements (id, customer_id, partner_name, what_given, created_by) VALUES
  ('00000000-0000-0000-0000-000000301d01', '00000000-0000-0000-0000-000000301c01', 'Larkfield Properties', 'Rent credit', '00000000-0000-0000-0000-000000301a02'),
  ('00000000-0000-0000-0000-000000301d02', '00000000-0000-0000-0000-000000301c01', 'Larkfield Properties', 'Storage yard', '00000000-0000-0000-0000-000000301a02');
-- Five pairs. Each source (S) is on the rent credit, but for the fifth. The kept jobs (T):
--   T1 the landlord's, on no deal         -> the deal is carried
--   T2 the landlord's, on the second deal -> it keeps its own
--   T3 another customer's, on no deal     -> it takes none
--   T4 the landlord's, on the rent credit -> the same deal
--   T5 the landlord's, and S5 on no deal  -> none
-- X is a job no combine touches.
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, job_name, customer_id, status, hcp_number, in_kind_arrangement_id) VALUES
  ('00000000-0000-0000-0000-000000301b11', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed S1', '00000000-0000-0000-0000-000000301c01', 'working', '9311', '00000000-0000-0000-0000-000000301d01'),
  ('00000000-0000-0000-0000-000000301b21', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed T1', '00000000-0000-0000-0000-000000301c01', 'working', '9321', NULL),
  ('00000000-0000-0000-0000-000000301b12', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed S2', '00000000-0000-0000-0000-000000301c01', 'working', '9312', '00000000-0000-0000-0000-000000301d01'),
  ('00000000-0000-0000-0000-000000301b22', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed T2', '00000000-0000-0000-0000-000000301c01', 'working', '9322', '00000000-0000-0000-0000-000000301d02'),
  ('00000000-0000-0000-0000-000000301b13', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed S3', '00000000-0000-0000-0000-000000301c01', 'working', '9313', '00000000-0000-0000-0000-000000301d01'),
  ('00000000-0000-0000-0000-000000301b23', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed T3', '00000000-0000-0000-0000-000000301c02', 'working', '9323', NULL),
  ('00000000-0000-0000-0000-000000301b14', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed S4', '00000000-0000-0000-0000-000000301c01', 'working', '9314', '00000000-0000-0000-0000-000000301d01'),
  ('00000000-0000-0000-0000-000000301b24', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed T4', '00000000-0000-0000-0000-000000301c01', 'working', '9324', '00000000-0000-0000-0000-000000301d01'),
  ('00000000-0000-0000-0000-000000301b15', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed S5', '00000000-0000-0000-0000-000000301c01', 'working', '9315', NULL),
  ('00000000-0000-0000-0000-000000301b25', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed T5', '00000000-0000-0000-0000-000000301c01', 'working', '9325', NULL),
  ('00000000-0000-0000-0000-000000301b09', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed X', '00000000-0000-0000-0000-000000301c01', 'working', '9309', NULL),
  ('00000000-0000-0000-0000-000000301b08', '00000000-0000-0000-0000-000000301a02', '00000000-0000-0000-0000-000000301f09', 'In kind bed deleted by hand', '00000000-0000-0000-0000-000000301c01', 'working', '9308', NULL);
-- Things given on the rent credit: two that count on S1 as material, one of them taken back; one on overhead; one
-- on X; one on S3; and one on the job the bed deletes by hand at the end.
INSERT INTO public.in_kind_lines (id, arrangement_id, given_on, amount, memo, cost_job_id, removed_at) VALUES
  ('00000000-0000-0000-0000-000000301e01', '00000000-0000-0000-0000-000000301d01', '2026-10-01', 400, 'Pallet of copper, on S1', '00000000-0000-0000-0000-000000301b11', NULL),
  ('00000000-0000-0000-0000-000000301e02', '00000000-0000-0000-0000-000000301d01', '2026-10-02', 150, 'A line taken back, on S1', '00000000-0000-0000-0000-000000301b11', now()),
  ('00000000-0000-0000-0000-000000301e03', '00000000-0000-0000-0000-000000301d01', '2026-10-03', 1000, 'Rent credit, overhead', NULL, NULL),
  ('00000000-0000-0000-0000-000000301e04', '00000000-0000-0000-0000-000000301d01', '2026-10-04', 75, 'Fittings, on X', '00000000-0000-0000-0000-000000301b09', NULL),
  ('00000000-0000-0000-0000-000000301e05', '00000000-0000-0000-0000-000000301d01', '2026-10-05', 220, 'Valves, on S3', '00000000-0000-0000-0000-000000301b13', NULL),
  ('00000000-0000-0000-0000-000000301e06', '00000000-0000-0000-0000-000000301d01', '2026-10-06', 90, 'Hangers, on the job deleted by hand', '00000000-0000-0000-0000-000000301b08', NULL);

CREATE SCHEMA cik;
CREATE FUNCTION cik.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION cik.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- A made-up job's two last digits, a deal's, or "none".
CREATE FUNCTION cik.tail(p uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT coalesce(right(p::text, 2), 'none') $$;
-- One combine as the caller, in a few words: "ok · deal carried · lines 2", or the refusal's own words.
CREATE FUNCTION cik.combine(p_from uuid, p_to uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v jsonb := public.migrate_job_ledger_costs_and_delete(p_from, p_to);
BEGIN
  IF coalesce((v->>'ok')::boolean, false) IS NOT TRUE THEN RETURN 'refused: ' || coalesce(v->>'error', v::text); END IF;
  RETURN 'ok · deal ' || coalesce(v->'in_kind'->>'arrangement', 'no word') || ' · lines ' || coalesce(v->'in_kind'->>'lines_moved', 'no word');
END $$;
-- Where every line of the bed counts, and what deal a job is on, read as postgres.
CREATE FUNCTION cik.lines() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(right(l.id::text, 2) || ':' || cik.tail(l.cost_job_id), ' ' ORDER BY l.id) FROM public.in_kind_lines l WHERE l.arrangement_id = '00000000-0000-0000-0000-000000301d01'
$$;
CREATE FUNCTION cik.deal_of(p_job uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce((SELECT cik.tail(j.in_kind_arrangement_id) FROM public.jobs_ledger j WHERE j.id = p_job), 'gone')
$$;
GRANT USAGE ON SCHEMA cik TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA cik TO authenticated;

-- The newest body: 20261208214500_change_orders_many_on_a_job.sql restated the combine with this block whole.
SELECT cik.same('the body is the newest file''s', (
  SELECT md5(p.prosrc) FROM pg_proc p WHERE p.oid = 'public.migrate_job_ledger_costs_and_delete(uuid, uuid, boolean)'::regprocedure
), '51db22bed2bbcb50a4249911710d7b86');
SELECT cik.same('the lines as written', cik.lines(), '01:11 02:11 03:none 04:09 05:13 06:08');

-- ---------- 1. A kept job of the deal's customer, on no deal: the lines and the deal are carried ----------

SELECT cik.as_user('00000000-0000-0000-0000-000000301a01');
SET LOCAL ROLE authenticated;
SELECT cik.same('S1 into T1', cik.combine('00000000-0000-0000-0000-000000301b11', '00000000-0000-0000-0000-000000301b21'), 'ok · deal carried · lines 2');
RESET ROLE;
SELECT cik.same('S1 is gone', cik.deal_of('00000000-0000-0000-0000-000000301b11'), 'gone');
SELECT cik.same('T1 is on the rent credit', cik.deal_of('00000000-0000-0000-0000-000000301b21'), '01');
SELECT cik.same('S1''s two lines count on T1, the one taken back among them, and no other line moved', cik.lines(), '01:21 02:21 03:none 04:09 05:13 06:08');
SELECT cik.same('the line taken back is still taken back', (SELECT (removed_at IS NOT NULL)::text FROM public.in_kind_lines WHERE id = '00000000-0000-0000-0000-000000301e02'), 'true');

-- ---------- 2. A kept job with a deal of its own keeps it ----------

SELECT cik.as_user('00000000-0000-0000-0000-000000301a01');
SET LOCAL ROLE authenticated;
SELECT cik.same('S2 into T2', cik.combine('00000000-0000-0000-0000-000000301b12', '00000000-0000-0000-0000-000000301b22'), 'ok · deal left · lines 0');
RESET ROLE;
SELECT cik.same('T2 keeps the second deal', cik.deal_of('00000000-0000-0000-0000-000000301b22'), '02');

-- ---------- 3. A kept job of another customer takes no deal, and still takes the line ----------

SELECT cik.as_user('00000000-0000-0000-0000-000000301a01');
SET LOCAL ROLE authenticated;
SELECT cik.same('S3 into T3', cik.combine('00000000-0000-0000-0000-000000301b13', '00000000-0000-0000-0000-000000301b23'), 'ok · deal left · lines 1');
RESET ROLE;
SELECT cik.same('T3, another customer''s job, is on no deal', cik.deal_of('00000000-0000-0000-0000-000000301b23'), 'none');
SELECT cik.same('S3''s line counts on T3', cik.lines(), '01:21 02:21 03:none 04:09 05:23 06:08');

-- ---------- 4. Both on the same deal ----------

SELECT cik.as_user('00000000-0000-0000-0000-000000301a01');
SET LOCAL ROLE authenticated;
SELECT cik.same('S4 into T4', cik.combine('00000000-0000-0000-0000-000000301b14', '00000000-0000-0000-0000-000000301b24'), 'ok · deal same · lines 0');
RESET ROLE;
SELECT cik.same('T4 stays on the rent credit', cik.deal_of('00000000-0000-0000-0000-000000301b24'), '01');

-- ---------- 5. A source on no deal, with no line ----------

SELECT cik.as_user('00000000-0000-0000-0000-000000301a01');
SET LOCAL ROLE authenticated;
SELECT cik.same('S5 into T5', cik.combine('00000000-0000-0000-0000-000000301b15', '00000000-0000-0000-0000-000000301b25'), 'ok · deal none · lines 0');
RESET ROLE;
SELECT cik.same('T5 is on no deal', cik.deal_of('00000000-0000-0000-0000-000000301b25'), 'none');

-- ---------- A deal that has ended is carried nowhere ----------

-- Ending a deal lets its jobs go (in_kind_arrangements_end_releases_jobs), so a source job is on none by then.
UPDATE public.in_kind_arrangements SET ended_at = now() WHERE id = '00000000-0000-0000-0000-000000301d02';
SELECT cik.same('the second deal''s end released T2', cik.deal_of('00000000-0000-0000-0000-000000301b22'), 'none');

-- ---------- What the block stands in for: a job deleted by hand drops its line to overhead ----------

DELETE FROM public.jobs_ledger WHERE id = '00000000-0000-0000-0000-000000301b08';
SELECT cik.same('a job deleted with no combine leaves its line on overhead, the foreign key''s own rule', cik.lines(), '01:21 02:21 03:none 04:09 05:23 06:none');

DO $$ BEGIN RAISE NOTICE 'combine_in_kind PASSED'; END $$;
ROLLBACK;
