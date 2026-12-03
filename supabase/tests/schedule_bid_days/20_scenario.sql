-- The bids of the day, read from the Schedule (punch list #469, step 6, migration *_schedule_bid_days):
-- list_schedule_bid_days() answers the kept bids of a person with an office block that day, as a number, a name,
-- whether it was changed and its first tab, to the roles the Schedule page opens for. A superintendent, who reads no
-- bid and no kept row, reads them here; an estimator, a helper, a person who has left and nobody are refused; a bid
-- taken off the list, a kept day with no office block and a block on another job are not answered; the answer holds
-- no size and no time of day; a range over 63 days is refused; with no office job it answers nothing.
-- Everything rolls back. Raises on the first failed assertion; ends with "schedule_bid_days PASSED". See
-- scripts/pgtest-schedule-bid-days.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA sbd;
CREATE FUNCTION sbd.id(p_tail text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000005bd0' || p_tail)::uuid $$;
CREATE FUNCTION sbd.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION sbd.refused(label text, stmt text, want_state text, want text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_state text;
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_state = RETURNED_SQLSTATE;
    IF v_state <> want_state OR position(want IN SQLERRM) = 0 THEN RAISE EXCEPTION E'% was refused for another reason.\n--- got ---\n% %\n--- want it to hold ---\n% %', label, v_state, SQLERRM, want_state, want; END IF;
    RAISE NOTICE 'ok: % (%)', label, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION '% was allowed', label;
END $$;
CREATE FUNCTION sbd.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', CASE WHEN p_user IS NULL THEN '{}' ELSE json_build_object('sub', p_user, 'role', 'authenticated')::text END, true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
GRANT USAGE ON SCHEMA sbd TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA sbd TO authenticated;

-- Wendi and Kim (estimators), Rosa (assistant), Sue (superintendent), Mo (the master), Hal (helper), Cora
-- (controller), Dee (dev), and Gus, a superintendent who has left.
INSERT INTO auth.users (id, email) VALUES
  (sbd.id('01'), 'wendi@sbd.test'), (sbd.id('02'), 'kim@sbd.test'), (sbd.id('03'), 'rosa@sbd.test'), (sbd.id('04'), 'sue@sbd.test'),
  (sbd.id('05'), 'mo@sbd.test'), (sbd.id('06'), 'hal@sbd.test'), (sbd.id('07'), 'cora@sbd.test'), (sbd.id('08'), 'dee@sbd.test'), (sbd.id('09'), 'gus@sbd.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  (sbd.id('01'), 'wendi@sbd.test', 'Wendi Sbd', 'estimator', false, false),
  (sbd.id('02'), 'kim@sbd.test', 'Kim Sbd', 'estimator', false, false),
  (sbd.id('03'), 'rosa@sbd.test', 'Rosa Sbd', 'assistant', false, false),
  (sbd.id('04'), 'sue@sbd.test', 'Sue Sbd', 'superintendent', false, false),
  (sbd.id('05'), 'mo@sbd.test', 'Mo Sbd', 'master_technician', false, false),
  (sbd.id('06'), 'hal@sbd.test', 'Hal Sbd', 'helpers', false, false),
  (sbd.id('07'), 'cora@sbd.test', 'Cora Sbd', 'controller', false, false),
  (sbd.id('08'), 'dee@sbd.test', 'Dee Sbd', 'dev', false, false),
  (sbd.id('09'), 'gus@sbd.test', 'Gus Sbd', 'superintendent', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;
UPDATE public.users SET archived_at = now() WHERE id = sbd.id('09');

INSERT INTO public.service_types (id, name) VALUES (sbd.id('31'), 'Sbd Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES (sbd.id('61'), sbd.id('05'), 'Ridgeway Builders Sbd');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, job_address, customer_name, bill_to_party, revenue, payments_made, status) VALUES
  (sbd.id('41'), sbd.id('05'), sbd.id('31'), 'JSBD0', 'Office Sbd', '1 Office Way', 'Ridgeway Builders Sbd', 'customer', 0, 0, 'working'),
  (sbd.id('42'), sbd.id('05'), sbd.id('31'), 'JSBD1', 'Quarry repipe Sbd', '1200 Quarry Rd', 'Ridgeway Builders Sbd', 'customer', 900, 0, 'working');
INSERT INTO public.app_settings (key, value_text) VALUES ('overhead_office_job_ledger_id_v1', sbd.id('41')::text)
  ON CONFLICT (key) DO UPDATE SET value_text = EXCLUDED.value_text;
INSERT INTO public.bids (id, created_by, estimator_id, service_type_id, project_name, bid_number, customer_id) VALUES
  (sbd.id('d1'), sbd.id('03'), sbd.id('01'), sbd.id('31'), 'Ridgeway Clinic', '412', sbd.id('61')),
  (sbd.id('d2'), sbd.id('03'), sbd.id('02'), sbd.id('31'), 'Harbor Lofts', '398', sbd.id('61')),
  (sbd.id('d3'), sbd.id('03'), sbd.id('02'), sbd.id('31'), 'Mill Street', '420', sbd.id('61'));

-- Today: Wendi has an office block, Kim a block on another job. Yesterday: Wendi has no block at all.
INSERT INTO public.job_schedule_blocks (job_id, assignee_user_id, work_date, time_start, time_end) VALUES
  (sbd.id('41'), sbd.id('01'), public.app_today(), '08:00', '16:00'),
  (sbd.id('42'), sbd.id('02'), public.app_today(), '08:00', '16:00');
-- Wendi kept 412 (changed, mostly on Pricing) and 420 (added by hand), and took 398 off. Kim kept 398. Wendi kept 398 yesterday.
INSERT INTO public.bid_day_entries (user_id, work_date, bid_id, state, source, seen_seconds, tabs, changes, seen) VALUES
  (sbd.id('01'), public.app_today(), sbd.id('d1'), 'kept', 'app', 3000, '{pricing,counts}', 4, '[[1764770400, 300]]'::jsonb),
  (sbd.id('01'), public.app_today(), sbd.id('d3'), 'kept', 'person', 0, '{}', 0, NULL),
  (sbd.id('01'), public.app_today(), sbd.id('d2'), 'off', 'app', 600, '{labor}', 0, NULL),
  (sbd.id('02'), public.app_today(), sbd.id('d2'), 'kept', 'app', 900, '{labor}', 2, NULL),
  (sbd.id('01'), public.app_today() - 1, sbd.id('d2'), 'kept', 'app', 900, '{labor}', 1, NULL);

-- One line a kept bid: person, number, name, source, changed, tab.
CREATE FUNCTION sbd.days(p_from date, p_to date) RETURNS text LANGUAGE sql AS $$
  -- The person is named from the fixture's id: the users table may hide a teammate from the caller.
  SELECT coalesce(string_agg(n.who || ' ' || d.bid_number || ' ' || d.project_name || ' ' || d.source || ' ' || d.changed::text || ' ' || coalesce(d.tab, '-'), '; ' ORDER BY d.work_date, n.who DESC, d.bid_number), 'none')
  FROM public.list_schedule_bid_days(p_from, p_to) d
  CROSS JOIN LATERAL (SELECT CASE d.user_id WHEN sbd.id('01') THEN 'Wendi' WHEN sbd.id('02') THEN 'Kim' ELSE 'other' END AS who) n
  WHERE d.bid_id IN (sbd.id('d1'), sbd.id('d2'), sbd.id('d3'))
$$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA sbd TO authenticated;

-- 0 · The grants and the shape.
SELECT sbd.same('the public key cannot call it', has_function_privilege('anon', 'public.list_schedule_bid_days(date, date)', 'EXECUTE')::text, 'false');
SELECT sbd.same('a signed-in user can', has_function_privilege('authenticated', 'public.list_schedule_bid_days(date, date)', 'EXECUTE')::text, 'true');
SELECT sbd.same('it hands out no size and no time of day',
  (SELECT string_agg(a.parameter_name, ' ' ORDER BY a.ordinal_position) FROM information_schema.parameters a
   WHERE a.specific_schema = 'public' AND a.specific_name LIKE 'list_schedule_bid_days%' AND a.parameter_mode = 'OUT'),
  'user_id work_date bid_id bid_number project_name service_type_id source changed tab');

-- 1 · A superintendent reads no bid and no kept row, and reads the day here.
SET LOCAL ROLE authenticated;
SELECT sbd.as_user(sbd.id('04'));
SELECT sbd.same('a superintendent reads no kept row from the table', (SELECT count(*)::text FROM public.bid_day_entries WHERE bid_id IN (sbd.id('d1'), sbd.id('d2'), sbd.id('d3'))), '0');
SELECT sbd.same('... and no bid', (SELECT count(*)::text FROM public.bids WHERE id IN (sbd.id('d1'), sbd.id('d2'), sbd.id('d3'))), '0');
SELECT sbd.same('... and reads the office block''s kept bids here, the changed one first told apart from the added one',
  sbd.days(public.app_today() - 1, public.app_today()), 'Wendi 412 Ridgeway Clinic app true pricing; Wendi 420 Mill Street person false -');

-- 2 · The other roles the Schedule opens for read the same.
SELECT sbd.as_user(sbd.id('05'));
SELECT sbd.same('the master', sbd.days(public.app_today(), public.app_today()), 'Wendi 412 Ridgeway Clinic app true pricing; Wendi 420 Mill Street person false -');
SELECT sbd.as_user(sbd.id('03'));
SELECT sbd.same('an assistant', sbd.days(public.app_today(), public.app_today()), 'Wendi 412 Ridgeway Clinic app true pricing; Wendi 420 Mill Street person false -');
SELECT sbd.as_user(sbd.id('07'));
SELECT sbd.same('a controller', sbd.days(public.app_today(), public.app_today()), 'Wendi 412 Ridgeway Clinic app true pricing; Wendi 420 Mill Street person false -');
SELECT sbd.as_user(sbd.id('08'));
SELECT sbd.same('a dev', sbd.days(public.app_today(), public.app_today()), 'Wendi 412 Ridgeway Clinic app true pricing; Wendi 420 Mill Street person false -');
SELECT sbd.same('a day with no office block answers nothing', sbd.days(public.app_today() - 1, public.app_today() - 1), 'none');

-- 3 · Who is refused.
SELECT sbd.as_user(sbd.id('02'));
SELECT sbd.refused('an estimator, who does not open the Schedule', 'SELECT sbd.days(public.app_today(), public.app_today())', '42501', 'whoever can open the Schedule');
SELECT sbd.as_user(sbd.id('06'));
SELECT sbd.refused('a helper', 'SELECT sbd.days(public.app_today(), public.app_today())', '42501', 'whoever can open the Schedule');
SELECT sbd.as_user(sbd.id('09'));
SELECT sbd.refused('a superintendent who has left', 'SELECT * FROM public.list_schedule_bid_days(public.app_today(), public.app_today())', '42501', 'whoever can open the Schedule');
SELECT sbd.as_user(NULL);
SELECT sbd.refused('nobody', 'SELECT * FROM public.list_schedule_bid_days(public.app_today(), public.app_today())', '42501', 'Sign in');

-- 4 · The range, and a company with no office job.
SELECT sbd.as_user(sbd.id('04'));
SELECT sbd.refused('more than 63 days', 'SELECT * FROM public.list_schedule_bid_days(public.app_today() - 63, public.app_today())', '22023', '1 to 63 days');
SELECT sbd.refused('a range that ends before it starts', 'SELECT * FROM public.list_schedule_bid_days(public.app_today(), public.app_today() - 1)', '22023', '1 to 63 days');
SELECT sbd.same('63 days is read', sbd.days(public.app_today() - 62, public.app_today()), 'Wendi 412 Ridgeway Clinic app true pricing; Wendi 420 Mill Street person false -');
RESET ROLE;
-- The office job moves to the other job: Kim's block is now the office block, and Wendi's is not.
UPDATE public.app_settings SET value_text = sbd.id('42')::text WHERE key = 'overhead_office_job_ledger_id_v1';
SET LOCAL ROLE authenticated;
SELECT sbd.as_user(sbd.id('04'));
SELECT sbd.same('the office job is read from the setting', sbd.days(public.app_today(), public.app_today()), 'Kim 398 Harbor Lofts app true labor');

RESET ROLE;
DO $$ BEGIN RAISE NOTICE 'schedule_bid_days PASSED'; END $$;
ROLLBACK;
