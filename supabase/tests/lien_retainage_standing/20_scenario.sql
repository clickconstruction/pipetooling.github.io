-- For one job, whether the Lien desk's Retainage list holds it, and why not (20261203221600, punch list #486,
-- finding 873): lien_retainage_standing. Here six made-up jobs, one for each answer the read can give, and each of
-- the nine roles through RLS: the office (a dev, a leader, a controller, an assistant) is answered, anyone else gets
-- no row, and a caller with no sign-in cannot call it. The read is held to the desk's own list: every job it calls
-- on the desk is one list_lien_retainage_windows returns, and no other. Made-up people, made-up jobs. Fixtures made
-- as postgres; the reads run as signed-in users, inside one transaction that rolls back. Raises on the first failed
-- assertion; ends with "lien_retainage_standing PASSED". See scripts/pgtest-lien-retainage-standing.sh. Never
-- against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA lrs;
CREATE FUNCTION lrs.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION '% — got %, wanted %', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION lrs.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- The read's answer for one job as one word: 'on desk', 'off: <why>', or 'no row'.
CREATE FUNCTION lrs.standing(p_job uuid) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT COALESCE((SELECT CASE WHEN s.on_desk THEN 'on desk' ELSE 'off: ' || COALESCE(s.why_off, 'null') END FROM public.lien_retainage_standing(p_job) s), 'no row') $$;
-- Whether the desk's own list holds the job, for the caller.
CREATE FUNCTION lrs.listed(p_job uuid) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM public.list_lien_retainage_windows(180) w WHERE w.job_id = p_job)::text $$;
GRANT USAGE ON SCHEMA lrs TO authenticated, anon, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA lrs TO authenticated, anon, service_role;

-- Who: one person a role, all nine.
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000008730d1', 'dev@standing.test'),
  ('00000000-0000-0000-0000-0000008730d2', 'master_technician@standing.test'),
  ('00000000-0000-0000-0000-0000008730d3', 'controller@standing.test'),
  ('00000000-0000-0000-0000-0000008730d4', 'assistant@standing.test'),
  ('00000000-0000-0000-0000-0000008730d5', 'estimator@standing.test'),
  ('00000000-0000-0000-0000-0000008730d6', 'primary@standing.test'),
  ('00000000-0000-0000-0000-0000008730d7', 'superintendent@standing.test'),
  ('00000000-0000-0000-0000-0000008730d8', 'subcontractor@standing.test'),
  ('00000000-0000-0000-0000-0000008730d9', 'helpers@standing.test');
INSERT INTO public.users (id, email, name, role) VALUES
  ('00000000-0000-0000-0000-0000008730d1', 'dev@standing.test', 'Standing dev', 'dev'),
  ('00000000-0000-0000-0000-0000008730d2', 'master_technician@standing.test', 'Standing master_technician', 'master_technician'),
  ('00000000-0000-0000-0000-0000008730d3', 'controller@standing.test', 'Standing controller', 'controller'),
  ('00000000-0000-0000-0000-0000008730d4', 'assistant@standing.test', 'Standing assistant', 'assistant'),
  ('00000000-0000-0000-0000-0000008730d5', 'estimator@standing.test', 'Standing estimator', 'estimator'),
  ('00000000-0000-0000-0000-0000008730d6', 'primary@standing.test', 'Standing primary', 'primary'),
  ('00000000-0000-0000-0000-0000008730d7', 'superintendent@standing.test', 'Standing superintendent', 'superintendent'),
  ('00000000-0000-0000-0000-0000008730d8', 'subcontractor@standing.test', 'Standing subcontractor', 'subcontractor'),
  ('00000000-0000-0000-0000-0000008730d9', 'helpers@standing.test', 'Standing helpers', 'helpers')
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name;

-- A general contractor, and six jobs: one for each answer.
INSERT INTO public.service_types (id, name) VALUES ('00000000-0000-0000-0000-000000873b09', 'Standing Plumbing');
INSERT INTO public.customers (id, name, master_user_id) VALUES ('00000000-0000-0000-0000-000000873c01', 'ZZ Test Builder', '00000000-0000-0000-0000-0000008730d2');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, customer_name, bill_to_party, revenue, payments_made, status, gc_customer_id, lien_retainage_held, lien_contract_ended_on, lien_contract_ended_how, uncollectible_at) VALUES
  -- 1: a GC and retainage, no day our contract ended. The list holds it with no last day.
  ('00000000-0000-0000-0000-000000873b01', '00000000-0000-0000-0000-0000008730d2', '00000000-0000-0000-0000-000000873b09', '8731', 'ZZ Test Standing One', 'ZZ Test Owner', 'gc', 5000, 0, 'billed', '00000000-0000-0000-0000-000000873c01', 500, NULL, NULL, NULL),
  -- 2: the contract ended 10 days ago, so the last day is about 20 days ahead.
  ('00000000-0000-0000-0000-000000873b02', '00000000-0000-0000-0000-0000008730d2', '00000000-0000-0000-0000-000000873b09', '8732', 'ZZ Test Standing Two', 'ZZ Test Owner', 'gc', 5000, 0, 'billed', '00000000-0000-0000-0000-000000873c01', 500, public.app_today() - 10, 'complete', NULL),
  -- 3: the contract ended 50 days ago, so the last day is well over 7 days back.
  ('00000000-0000-0000-0000-000000873b03', '00000000-0000-0000-0000-0000008730d2', '00000000-0000-0000-0000-000000873b09', '8733', 'ZZ Test Standing Three', 'ZZ Test Owner', 'gc', 5000, 0, 'billed', '00000000-0000-0000-0000-000000873c01', 500, public.app_today() - 50, 'complete', NULL),
  -- 4: a GC and a day, and no retainage held.
  ('00000000-0000-0000-0000-000000873b04', '00000000-0000-0000-0000-0000008730d2', '00000000-0000-0000-0000-000000873b09', '8734', 'ZZ Test Standing Four', 'ZZ Test Owner', 'gc', 5000, 0, 'billed', '00000000-0000-0000-0000-000000873c01', 0, public.app_today() - 10, 'complete', NULL),
  -- 5: no GC over the job, though retainage and a day are typed.
  ('00000000-0000-0000-0000-000000873b05', '00000000-0000-0000-0000-0000008730d2', '00000000-0000-0000-0000-000000873b09', '8735', 'ZZ Test Standing Five', 'ZZ Test Owner', 'customer', 5000, 0, 'billed', NULL, 500, public.app_today() - 10, 'complete', NULL),
  -- 6: on the list by every other test, and marked uncollectible.
  ('00000000-0000-0000-0000-000000873b06', '00000000-0000-0000-0000-0000008730d2', '00000000-0000-0000-0000-000000873b09', '8736', 'ZZ Test Standing Six', 'ZZ Test Owner', 'gc', 5000, 0, 'billed', '00000000-0000-0000-0000-000000873c01', 500, public.app_today() - 10, 'complete', now());

SELECT lrs.same('the read is a definer the signed-in may call and the signed-out may not',
  (SELECT p.prosecdef::text || ' ' || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text || ' ' || has_function_privilege('anon', p.oid, 'EXECUTE')::text
     FROM pg_proc p WHERE p.oid = 'public.lien_retainage_standing(uuid, integer)'::regprocedure),
  'true true false');

SET LOCAL ROLE authenticated;

-- ── the office: each of the four is answered, and every answer is the list's own ───────────────
SELECT lrs.as_user('00000000-0000-0000-0000-0000008730d1');
SELECT lrs.same('dev: a GC and retainage with no day is on the desk', lrs.standing('00000000-0000-0000-0000-000000873b01'), 'on desk');
SELECT lrs.same('dev: a last day about 20 days ahead is on the desk', lrs.standing('00000000-0000-0000-0000-000000873b02'), 'on desk');
SELECT lrs.same('dev: a last day well over 7 days back is off, past the window', lrs.standing('00000000-0000-0000-0000-000000873b03'), 'off: past_window');
SELECT lrs.same('dev: no retainage held is off, and says so', lrs.standing('00000000-0000-0000-0000-000000873b04'), 'off: no_retainage');
SELECT lrs.same('dev: no GC is off, and says so first', lrs.standing('00000000-0000-0000-0000-000000873b05'), 'off: no_gc');
SELECT lrs.same('dev: an uncollectible job is off, and says so', lrs.standing('00000000-0000-0000-0000-000000873b06'), 'off: uncollectible');
SELECT lrs.same('dev: a job that does not exist gets no row', lrs.standing('00000000-0000-0000-0000-000000873bff'), 'no row');
SELECT lrs.same('dev: the read and the desk''s own list agree on all six',
  (SELECT string_agg((lrs.standing(j.id) = 'on desk')::text || '=' || lrs.listed(j.id), ' ' ORDER BY j.hcp_number) FROM public.jobs_ledger j WHERE j.hcp_number BETWEEN '8731' AND '8736'),
  'true=true true=true false=false false=false false=false false=false');
-- The days ahead are the caller's: a list read 5 days ahead does not hold a last day 20 days out.
SELECT lrs.same('dev: read 5 days ahead, the same job is off the list and says not_listed',
  (SELECT s.on_desk::text || ' ' || s.why_off FROM public.lien_retainage_standing('00000000-0000-0000-0000-000000873b02', 5) s), 'false not_listed');

SELECT lrs.as_user('00000000-0000-0000-0000-0000008730d2');
SELECT lrs.same('leader: on the desk', lrs.standing('00000000-0000-0000-0000-000000873b01'), 'on desk');
SELECT lrs.same('leader: off, past the window', lrs.standing('00000000-0000-0000-0000-000000873b03'), 'off: past_window');
SELECT lrs.as_user('00000000-0000-0000-0000-0000008730d3');
SELECT lrs.same('controller: on the desk, as the desk''s list answers a controller', lrs.standing('00000000-0000-0000-0000-000000873b01') || ' ' || lrs.listed('00000000-0000-0000-0000-000000873b01'), 'on desk true');
SELECT lrs.same('controller: off, no GC', lrs.standing('00000000-0000-0000-0000-000000873b05'), 'off: no_gc');
SELECT lrs.as_user('00000000-0000-0000-0000-0000008730d4');
SELECT lrs.same('assistant: on the desk', lrs.standing('00000000-0000-0000-0000-000000873b02'), 'on desk');
SELECT lrs.same('assistant: off, no retainage', lrs.standing('00000000-0000-0000-0000-000000873b04'), 'off: no_retainage');

-- ── everyone else: no row, on a job the desk holds and on one it does not ──────────────────────
SELECT lrs.as_user('00000000-0000-0000-0000-0000008730d5');
SELECT lrs.same('estimator: no row', lrs.standing('00000000-0000-0000-0000-000000873b01') || ' / ' || lrs.standing('00000000-0000-0000-0000-000000873b05'), 'no row / no row');
SELECT lrs.as_user('00000000-0000-0000-0000-0000008730d6');
SELECT lrs.same('primary: no row', lrs.standing('00000000-0000-0000-0000-000000873b01') || ' / ' || lrs.standing('00000000-0000-0000-0000-000000873b05'), 'no row / no row');
SELECT lrs.as_user('00000000-0000-0000-0000-0000008730d7');
SELECT lrs.same('superintendent: no row', lrs.standing('00000000-0000-0000-0000-000000873b01') || ' / ' || lrs.standing('00000000-0000-0000-0000-000000873b05'), 'no row / no row');
SELECT lrs.as_user('00000000-0000-0000-0000-0000008730d8');
SELECT lrs.same('subcontractor: no row', lrs.standing('00000000-0000-0000-0000-000000873b01') || ' / ' || lrs.standing('00000000-0000-0000-0000-000000873b05'), 'no row / no row');
SELECT lrs.as_user('00000000-0000-0000-0000-0000008730d9');
SELECT lrs.same('helpers: no row', lrs.standing('00000000-0000-0000-0000-000000873b01') || ' / ' || lrs.standing('00000000-0000-0000-0000-000000873b05'), 'no row / no row');
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'lien_retainage_standing PASSED'; END $$;
ROLLBACK;
