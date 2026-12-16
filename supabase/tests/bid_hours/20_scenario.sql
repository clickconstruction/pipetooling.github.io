-- A bid's hours, a person a day (punch list #475, migration *_bid_hours_read): list_bid_hours() answers the office
-- hours split onto a bid and the hours clocked straight onto it, with no dollars, for the bids the caller can open.
-- The card's made-up day comes out as the person answered it (Q2): 412 3 h 32, 431 3 h 39, 398 10 min, 420 15 min,
-- and the rest is overhead. A bid opened and not changed takes its own seconds and leaves the hand alone; a clock
-- stop empties the hand; a stretch gives out no more than it holds; a session waiting on approval, one that was
-- revoked, one on a real job and one clocked onto a bid give the split nothing; a bid added by hand takes the time
-- said, 15 minutes where none was said, cut to the day's unseen time; a day kept with no times of day gives seen
-- time only, held to the hours on the clock; a salaried person's office day gives nothing yet. The clocked kind
-- agrees, row for row, with the rule Bid Costs reads today (loadTeamLaborDataForBids). Every role is answered for
-- the bids it can read from the bids table and no other, and nobody reaches the core from outside.
-- Everything rolls back. Raises on the first failed assertion; ends with "bid_hours PASSED". See scripts/pgtest-bid-hours.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

CREATE SCHEMA bh;
CREATE FUNCTION bh.id(p_tail text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$ SELECT ('00000000-0000-0000-0000-0000000b47' || p_tail)::uuid $$;
CREATE FUNCTION bh.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
CREATE FUNCTION bh.refused(label text, stmt text, want_state text, want text) RETURNS void LANGUAGE plpgsql AS $$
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
CREATE FUNCTION bh.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', CASE WHEN p_user IS NULL THEN '{}' ELSE json_build_object('sub', p_user, 'role', 'authenticated')::text END, true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- A day counted back from today, a time of that day in the company's zone, and the same as seconds since 1970.
CREATE FUNCTION bh.day(p_back integer) RETURNS date LANGUAGE sql STABLE AS $$ SELECT public.app_today() - p_back $$;
CREATE FUNCTION bh.at(p_back integer, p_time text) RETURNS timestamptz LANGUAGE sql STABLE AS $$
  SELECT ((bh.day(p_back)::text || ' ' || p_time)::timestamp AT TIME ZONE 'America/Chicago') $$;
CREATE FUNCTION bh.ep(p_back integer, p_time text) RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT extract(epoch FROM bh.at(p_back, p_time))::bigint $$;
-- Whole five-minute stretches seen in a row, from a time on: what the clock out keeps in bid_day_entries.seen.
CREATE FUNCTION bh.seen(p_back integer, p_time text, p_slots integer) RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT jsonb_agg(jsonb_build_array(bh.ep(p_back, p_time) + 300 * g, 300) ORDER BY g) FROM generate_series(0, p_slots - 1) AS g $$;
-- A Wednesday five weeks back or more, for a salaried person's weekday, and the Sunday before it. Five weeks, so
-- that it is never one of the days counted back by number: at three weeks it fell on day 21 every Wednesday and on
-- day 23 every Friday, and the bed failed on those two days of the week.
CREATE FUNCTION bh.wed() RETURNS date LANGUAGE sql STABLE AS $$
  SELECT d FROM generate_series(public.app_today() - 41, public.app_today() - 35, interval '1 day') AS g(d0)
  CROSS JOIN LATERAL (SELECT g.d0::date AS d) x WHERE extract(dow FROM d) = 3 LIMIT 1 $$;
CREATE FUNCTION bh.bids() RETURNS uuid[] LANGUAGE sql IMMUTABLE AS $$ SELECT ARRAY[bh.id('d1'), bh.id('d2'), bh.id('d3'), bh.id('d4'), bh.id('d5')] $$;
CREATE FUNCTION bh.num(p_bid uuid) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_bid WHEN bh.id('d1') THEN '412' WHEN bh.id('d2') THEN '431' WHEN bh.id('d3') THEN '398' WHEN bh.id('d4') THEN '420' WHEN bh.id('d5') THEN '455' ELSE 'other' END $$;
-- One person's split of one day, as the signed-in reader is answered: "412 12750 timed; 431 13137 timed", or "none".
CREATE FUNCTION bh.split(p_user uuid, p_day date) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(bh.num(h.bid_id) || ' ' || h.seconds || ' ' || h.basis, '; ' ORDER BY bh.num(h.bid_id)), 'none')
  FROM public.list_bid_hours(bh.bids()) h WHERE h.kind = 'split' AND h.user_id = p_user AND h.work_date = p_day $$;
-- The hours clocked straight onto bids on one day: "455 Kim Bh 23400", or "none".
CREATE FUNCTION bh.clocked(p_day date) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(bh.num(h.bid_id) || ' ' || h.person_name || ' ' || h.seconds, '; ' ORDER BY bh.num(h.bid_id), h.person_name), 'none')
  FROM public.list_bid_hours(bh.bids()) h WHERE h.kind = 'clocked' AND h.work_date = p_day $$;
-- Every clocked row the reader is answered, a bid a person a day.
CREATE FUNCTION bh.clocked_all() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(bh.num(h.bid_id) || '|' || h.person_name || '|' || h.work_date || '|' || h.seconds, E'\n' ORDER BY h.bid_id, h.person_name, h.work_date), 'none')
  FROM public.list_bid_hours(bh.bids()) h WHERE h.kind = 'clocked' $$;
-- The same rows worked out the way Bid Costs works them out today (loadTeamLaborDataForBids in src/utils/teamLabor.ts):
-- every crew row, its pay setup by the person's id and by the name after, a salaried person's own week or else the
-- recorded hours of the last two years by the id and by the name after, times the row's percent. It runs as the
-- owner of the tables, which is what a person who reads pay is shown.
CREATE FUNCTION bh.pay_reader() RETURNS text LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH crew AS (
    SELECT (a.value ->> 'bid_id')::uuid AS bid_id, pb.person_name, pb.person_id, pb.work_date, (a.value ->> 'pct')::numeric AS pct
    FROM public.people_crew_bids pb CROSS JOIN LATERAL jsonb_array_elements(pb.bid_assignments) AS a(value)
  ), worked AS (
    SELECT c.bid_id, c.person_name, c.work_date,
           (CASE WHEN CASE WHEN ci.person_name IS NOT NULL THEN ci.is_salary ELSE coalesce(cn.is_salary, false) END
                 THEN public.salaried_hours_on(CASE WHEN ci.person_name IS NOT NULL THEN ci.salaried_week_hours ELSE cn.salaried_week_hours END, c.work_date)
                 ELSE coalesce(
                   (SELECT r.hours FROM public.people_hours_recorded r WHERE c.person_id IS NOT NULL AND r.person_id = c.person_id AND r.work_date = c.work_date AND r.work_date >= (public.app_today() - interval '2 years')::date LIMIT 1),
                   (SELECT r.hours FROM public.people_hours_recorded r WHERE r.person_name = c.person_name AND r.work_date = c.work_date AND r.work_date >= (public.app_today() - interval '2 years')::date LIMIT 1),
                   0) END) * c.pct / 100.0 AS hours
    FROM crew c
    LEFT JOIN public.people_pay_config ci ON c.person_id IS NOT NULL AND ci.person_id = c.person_id
    LEFT JOIN public.people_pay_config cn ON cn.person_name = c.person_name
    WHERE c.bid_id = ANY (bh.bids())
  ), summed AS (
    SELECT w.bid_id, w.person_name, w.work_date, round(sum(w.hours) * 3600)::integer AS seconds
    FROM worked w GROUP BY w.bid_id, w.person_name, w.work_date
  )
  SELECT coalesce(string_agg(bh.num(s.bid_id) || '|' || s.person_name || '|' || s.work_date || '|' || s.seconds, E'\n' ORDER BY s.bid_id, s.person_name, s.work_date), 'none')
  FROM summed s WHERE s.seconds > 0 $$;
-- The five bids the signed-in reader can read from the table, and the ones the function answers them for.
CREATE FUNCTION bh.opens() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(bh.num(b.id), ' ' ORDER BY bh.num(b.id)), 'none') FROM public.bids b WHERE b.id = ANY (bh.bids()) $$;
CREATE FUNCTION bh.answered() RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(x.n, ' ' ORDER BY x.n), 'none') FROM (SELECT DISTINCT bh.num(h.bid_id) AS n FROM public.list_bid_hours(bh.bids()) h) x $$;
GRANT USAGE ON SCHEMA bh TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA bh TO anon, authenticated, service_role;

-- Dana and Kim (estimators paid by the hour), Rosa (assistant), Sal (a salaried estimator), Mo (the master), Hal
-- (helper), Cora (controller), Dee (dev), Pat (a primary who manages 431 and no other), Robo (a digital twin with
-- the estimator role, the estimator of 420).
INSERT INTO auth.users (id, email) VALUES
  (bh.id('01'), 'dana@bh.test'), (bh.id('02'), 'kim@bh.test'), (bh.id('03'), 'rosa@bh.test'), (bh.id('04'), 'sal@bh.test'),
  (bh.id('05'), 'mo@bh.test'), (bh.id('06'), 'hal@bh.test'), (bh.id('07'), 'cora@bh.test'), (bh.id('08'), 'dee@bh.test'), (bh.id('09'), 'pat@bh.test'), (bh.id('0a'), 'robo@bh.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  (bh.id('01'), 'dana@bh.test', 'Dana Bh', 'estimator', false, false),
  (bh.id('02'), 'kim@bh.test', 'Kim Bh', 'estimator', false, false),
  (bh.id('03'), 'rosa@bh.test', 'Rosa Bh', 'assistant', false, false),
  (bh.id('04'), 'sal@bh.test', 'Sal Bh', 'estimator', false, false),
  (bh.id('05'), 'mo@bh.test', 'Mo Bh', 'master_technician', false, false),
  (bh.id('06'), 'hal@bh.test', 'Hal Bh', 'helpers', false, false),
  (bh.id('07'), 'cora@bh.test', 'Cora Bh', 'controller', false, false),
  (bh.id('08'), 'dee@bh.test', 'Dee Bh', 'dev', false, false),
  (bh.id('09'), 'pat@bh.test', 'Pat Bh', 'primary', false, false),
  (bh.id('0a'), 'robo@bh.test', 'Robo Bh', 'estimator', false, true)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

INSERT INTO public.service_types (id, name) VALUES (bh.id('31'), 'Bh Plumbing');
INSERT INTO public.customers (id, master_user_id, name) VALUES (bh.id('61'), bh.id('05'), 'Ridgeway Builders Bh');
INSERT INTO public.jobs_ledger (id, master_user_id, service_type_id, hcp_number, job_name, job_address, customer_name, bill_to_party, revenue, payments_made, status) VALUES
  (bh.id('41'), bh.id('05'), bh.id('31'), 'JBH0', 'Office Bh', '1 Office Way', 'Ridgeway Builders Bh', 'customer', 0, 0, 'working'),
  (bh.id('42'), bh.id('05'), bh.id('31'), 'JBH1', 'Quarry repipe Bh', '1200 Quarry Rd', 'Ridgeway Builders Bh', 'customer', 900, 0, 'working');
INSERT INTO public.app_settings (key, value_text) VALUES ('overhead_office_job_ledger_id_v1', bh.id('41')::text)
  ON CONFLICT (key) DO UPDATE SET value_text = EXCLUDED.value_text;
INSERT INTO public.bids (id, created_by, estimator_id, account_manager_id, service_type_id, project_name, bid_number, customer_id) VALUES
  (bh.id('d1'), bh.id('03'), bh.id('01'), NULL, bh.id('31'), 'Ridgeway Clinic', '412', bh.id('61')),
  (bh.id('d2'), bh.id('03'), bh.id('01'), bh.id('09'), bh.id('31'), 'Harbor Lofts', '431', bh.id('61')),
  (bh.id('d3'), bh.id('03'), bh.id('02'), NULL, bh.id('31'), 'Mill Street', '398', bh.id('61')),
  (bh.id('d4'), bh.id('03'), bh.id('0a'), NULL, bh.id('31'), 'Canal Row', '420', bh.id('61')),
  (bh.id('d5'), bh.id('03'), bh.id('02'), NULL, bh.id('31'), 'Depot Yard', '455', bh.id('61'));

-- The roster and the pay setups. Dana's and Sal's are held by the person's id, Kim's by the name alone.
INSERT INTO public.people (id, master_user_id, kind, name, account_user_id) VALUES
  (bh.id('71'), bh.id('05'), 'estimator', 'Dana Bh', bh.id('01')),
  (bh.id('72'), bh.id('05'), 'estimator', 'Kim Bh', bh.id('02')),
  (bh.id('74'), bh.id('05'), 'estimator', 'Sal Bh', bh.id('04'));
INSERT INTO public.people_pay_config (person_name, person_id, hourly_wage, office_hourly_wage, is_salary) VALUES
  ('Dana Bh', bh.id('71'), 30, 22, false),
  ('Kim Bh', NULL, 26, NULL, false),
  ('Sal Bh', bh.id('74'), 40, NULL, true)
  ON CONFLICT (person_name) DO UPDATE SET person_id = EXCLUDED.person_id, hourly_wage = EXCLUDED.hourly_wage, office_hourly_wage = EXCLUDED.office_hourly_wage, is_salary = EXCLUDED.is_salary;
UPDATE public.people_pay_config SET salaried_week_hours = '{0,8,8,8,8,8,0}' WHERE person_name = 'Sal Bh';

-- Day 1, Dana, the card's made-up day. On the office job 8:00 to 12:00, on no job 1:00 to 5:00, both approved.
-- 412 changed and seen 8:10 to 9:40; 398 opened and not changed, seen 10:00 to 10:10; 431 changed and seen 1:15
-- to 3:15; 420 added by hand, said to be 15 minutes.
INSERT INTO public.clock_sessions (user_id, clocked_in_at, clocked_out_at, work_date, notes, approved_at, approved_by, job_ledger_id) VALUES
  (bh.id('01'), bh.at(1, '08:00'), bh.at(1, '12:00'), bh.day(1), 'Office', now(), bh.id('05'), bh.id('41')),
  (bh.id('01'), bh.at(1, '13:00'), bh.at(1, '17:00'), bh.day(1), 'Office', now(), bh.id('05'), NULL);
INSERT INTO public.bid_day_entries (user_id, work_date, bid_id, state, source, seen_seconds, tabs, changes, seen, said_seconds) VALUES
  (bh.id('01'), bh.day(1), bh.id('d1'), 'kept', 'app', 5400, '{counts}', 3, bh.seen(1, '08:10', 18), NULL),
  (bh.id('01'), bh.day(1), bh.id('d3'), 'kept', 'app', 600, '{pricing}', 0, bh.seen(1, '10:00', 2), NULL),
  (bh.id('01'), bh.day(1), bh.id('d2'), 'kept', 'app', 7200, '{labor}', 2, bh.seen(1, '13:15', 24), NULL),
  (bh.id('01'), bh.day(1), bh.id('d4'), 'kept', 'person', NULL, '{}', 0, NULL, 900),
  -- A bid she took off the list gives nothing and takes nothing.
  (bh.id('01'), bh.day(1), bh.id('d5'), 'off', 'app', 300, '{counts}', 1, bh.seen(1, '16:00', 1), NULL);

-- Day 2, Kim. 8:02 to 10:00 on the office job and 10:30 to 11:30 on no job, approved. 12:00 to 1:00 on the
-- office job waits on approval, 1:00 to 2:00 is on a real job, 2:00 to 3:00 is clocked onto 455, and 3:00 to 4:00
-- was approved and then revoked: none of the four gives the split a second.
-- 398 changed, seen two minutes at 8:05 and all of 8:10; 412 opened and not changed at 9:00; 455 changed, seen 200
-- seconds at 10:35, and seen again at 12:05, 3:05 and 6:00, where the office clock was not running; 420 added by
-- hand with no time said; 431 added by hand, said to be 30 minutes.
INSERT INTO public.clock_sessions (user_id, clocked_in_at, clocked_out_at, work_date, notes, approved_at, approved_by, job_ledger_id, bid_id, revoked_at) VALUES
  (bh.id('02'), bh.at(2, '08:02'), bh.at(2, '10:00'), bh.day(2), 'Office', now(), bh.id('05'), bh.id('41'), NULL, NULL),
  (bh.id('02'), bh.at(2, '10:30'), bh.at(2, '11:30'), bh.day(2), 'Office', now(), bh.id('05'), NULL, NULL, NULL),
  (bh.id('02'), bh.at(2, '12:00'), bh.at(2, '13:00'), bh.day(2), 'Office', NULL, NULL, bh.id('41'), NULL, NULL),
  (bh.id('02'), bh.at(2, '13:00'), bh.at(2, '14:00'), bh.day(2), 'Quarry', now(), bh.id('05'), bh.id('42'), NULL, NULL),
  (bh.id('02'), bh.at(2, '14:00'), bh.at(2, '15:00'), bh.day(2), 'Bid', now(), bh.id('05'), NULL, bh.id('d5'), NULL),
  (bh.id('02'), bh.at(2, '15:00'), bh.at(2, '16:00'), bh.day(2), 'Office', now(), bh.id('05'), bh.id('41'), NULL, now());
INSERT INTO public.bid_day_entries (user_id, work_date, bid_id, state, source, seen_seconds, tabs, changes, seen, said_seconds) VALUES
  (bh.id('02'), bh.day(2), bh.id('d3'), 'kept', 'app', 420, '{counts}', 1, jsonb_build_array(jsonb_build_array(bh.ep(2, '08:05'), 120), jsonb_build_array(bh.ep(2, '08:10'), 300)), NULL),
  (bh.id('02'), bh.day(2), bh.id('d1'), 'kept', 'app', 300, '{pricing}', 0, bh.seen(2, '09:00', 1), NULL),
  (bh.id('02'), bh.day(2), bh.id('d5'), 'kept', 'app', 1100, '{labor}', 2, jsonb_build_array(jsonb_build_array(bh.ep(2, '10:35'), 200), jsonb_build_array(bh.ep(2, '12:05'), 300), jsonb_build_array(bh.ep(2, '15:05'), 300), jsonb_build_array(bh.ep(2, '18:00'), 300)), NULL),
  (bh.id('02'), bh.day(2), bh.id('d4'), 'kept', 'person', NULL, '{}', 0, NULL, NULL),
  (bh.id('02'), bh.day(2), bh.id('d2'), 'kept', 'person', NULL, '{}', 0, '[]'::jsonb, 1800);

-- Day 3, Kim. Half an hour on the office job. 398 changed and seen for the first five minutes; 420 added by hand,
-- said to be two hours, which is more than the day holds.
INSERT INTO public.clock_sessions (user_id, clocked_in_at, clocked_out_at, work_date, notes, approved_at, approved_by, job_ledger_id) VALUES
  (bh.id('02'), bh.at(3, '09:00'), bh.at(3, '09:30'), bh.day(3), 'Office', now(), bh.id('05'), bh.id('41'));
INSERT INTO public.bid_day_entries (user_id, work_date, bid_id, state, source, seen_seconds, tabs, changes, seen, said_seconds) VALUES
  (bh.id('02'), bh.day(3), bh.id('d3'), 'kept', 'app', 300, '{counts}', 1, bh.seen(3, '09:00', 1), NULL),
  (bh.id('02'), bh.day(3), bh.id('d4'), 'kept', 'person', NULL, '{}', 0, NULL, 7200);

-- Day 4, Dana, a day kept before the times of day were kept: two hours on the office job, 412 seen 50 minutes and
-- 431 seen 30, and 420 added by hand. Day 5, Dana: half an hour on the clock, and the app saw an hour.
INSERT INTO public.clock_sessions (user_id, clocked_in_at, clocked_out_at, work_date, notes, approved_at, approved_by, job_ledger_id) VALUES
  (bh.id('01'), bh.at(4, '08:00'), bh.at(4, '10:00'), bh.day(4), 'Office', now(), bh.id('05'), bh.id('41')),
  (bh.id('01'), bh.at(5, '08:00'), bh.at(5, '08:30'), bh.day(5), 'Office', now(), bh.id('05'), bh.id('41'));
INSERT INTO public.bid_day_entries (user_id, work_date, bid_id, state, source, seen_seconds, tabs, changes, seen, said_seconds) VALUES
  (bh.id('01'), bh.day(4), bh.id('d1'), 'kept', 'app', 3000, '{counts}', 2, NULL, NULL),
  (bh.id('01'), bh.day(4), bh.id('d2'), 'kept', 'app', 1800, '{labor}', 0, NULL, NULL),
  (bh.id('01'), bh.day(4), bh.id('d4'), 'kept', 'person', NULL, '{}', 0, NULL, NULL),
  (bh.id('01'), bh.day(5), bh.id('d1'), 'kept', 'app', 3000, '{counts}', 2, NULL, NULL),
  (bh.id('01'), bh.day(5), bh.id('d2'), 'kept', 'app', 600, '{labor}', 0, NULL, NULL),
  (bh.id('01'), bh.day(5), bh.id('d4'), 'kept', 'person', NULL, '{}', 0, NULL, NULL);

-- Day 6, Sal, salaried: a morning on the office job with 412 changed and seen. Day 7, Kim: a day whose only
-- session waits on approval.
INSERT INTO public.clock_sessions (user_id, clocked_in_at, clocked_out_at, work_date, notes, approved_at, approved_by, job_ledger_id) VALUES
  (bh.id('04'), bh.at(6, '08:00'), bh.at(6, '12:00'), bh.day(6), 'Office', now(), bh.id('05'), bh.id('41')),
  (bh.id('02'), bh.at(7, '08:00'), bh.at(7, '12:00'), bh.day(7), 'Office', NULL, NULL, bh.id('41'));
INSERT INTO public.bid_day_entries (user_id, work_date, bid_id, state, source, seen_seconds, tabs, changes, seen, said_seconds) VALUES
  (bh.id('04'), bh.day(6), bh.id('d1'), 'kept', 'app', 3600, '{counts}', 2, bh.seen(6, '08:00', 12), NULL),
  (bh.id('02'), bh.day(7), bh.id('d3'), 'kept', 'app', 3600, '{counts}', 2, bh.seen(7, '08:00', 12), NULL);

-- The hours clocked straight onto a bid, written as the clock's sync and the Hours tab write them.
--   Day 20: Dana, by her id, 8 hours: half on 412, a quarter on 431.
--   Day 21: Kim, by her name alone, 6.5 hours, all on 455.
--   Day 23: Kim, all on 398, with no approved hours and a two-hour session clocked onto 398 that waits on approval.
--   A Wednesday five weeks back: Sal, salaried, half on 455. The Sunday before it: Sal, all on 455, a day he is paid no hours.
--   Three years back: Dana, all on 412, with 8 hours older than the two years Bid Costs reads.
INSERT INTO public.people_crew_bids (work_date, person_name, person_id, bid_assignments) VALUES
  (bh.day(20), 'Dana Bh', bh.id('71'), jsonb_build_array(jsonb_build_object('bid_id', bh.id('d1'), 'pct', 50), jsonb_build_object('bid_id', bh.id('d2'), 'pct', 25))),
  (bh.day(21), 'Kim Bh', NULL, jsonb_build_array(jsonb_build_object('bid_id', bh.id('d5'), 'pct', 100))),
  (bh.wed(), 'Sal Bh', bh.id('74'), jsonb_build_array(jsonb_build_object('bid_id', bh.id('d5'), 'pct', 50))),
  (bh.wed() - 3, 'Sal Bh', bh.id('74'), jsonb_build_array(jsonb_build_object('bid_id', bh.id('d5'), 'pct', 100))),
  (bh.day(1100), 'Dana Bh', bh.id('71'), jsonb_build_array(jsonb_build_object('bid_id', bh.id('d1'), 'pct', 100)))
  ON CONFLICT (work_date, person_name) DO UPDATE SET bid_assignments = EXCLUDED.bid_assignments, person_id = EXCLUDED.person_id;
INSERT INTO public.people_hours (person_name, person_id, work_date, hours) VALUES
  ('Dana Bh', bh.id('71'), bh.day(20), 8),
  ('Kim Bh', NULL, bh.day(21), 6.5),
  ('Dana Bh', bh.id('71'), bh.day(1100), 8)
  ON CONFLICT (person_name, work_date) DO UPDATE SET hours = EXCLUDED.hours, person_id = EXCLUDED.person_id;
-- A session's insert syncs that day's crew row from the day's sessions, so the session goes in first and the crew
-- row is written after it, as the sync writes it.
INSERT INTO public.clock_sessions (user_id, clocked_in_at, clocked_out_at, work_date, notes, bid_id) VALUES
  (bh.id('02'), bh.at(23, '08:00'), bh.at(23, '10:00'), bh.day(23), 'Bid', bh.id('d3'));
INSERT INTO public.people_crew_bids (work_date, person_name, person_id, bid_assignments) VALUES
  (bh.day(23), 'Kim Bh', NULL, jsonb_build_array(jsonb_build_object('bid_id', bh.id('d3'), 'pct', 100)))
  ON CONFLICT (work_date, person_name) DO UPDATE SET bid_assignments = EXCLUDED.bid_assignments;

-- 0 · The grants and the shape.
SELECT bh.same('the public key cannot call the read', has_function_privilege('anon', 'public.list_bid_hours(uuid[])', 'EXECUTE')::text, 'false');
SELECT bh.same('a signed-in user can', has_function_privilege('authenticated', 'public.list_bid_hours(uuid[])', 'EXECUTE')::text, 'true');
SELECT bh.same('the public key reaches nothing in the schema behind it', has_schema_privilege('anon', 'app_private', 'USAGE')::text || ' ' || has_function_privilege('anon', 'app_private.bid_hours_core(uuid[])', 'EXECUTE')::text, 'false false');
SELECT bh.same('the read runs as its caller and the core as its owner',
  (SELECT string_agg(n.nspname || '.' || p.proname || ' ' || CASE WHEN p.prosecdef THEN 'definer' ELSE 'invoker' END, ', ' ORDER BY n.nspname)
   FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE p.proname IN ('list_bid_hours', 'bid_hours_core')),
  'app_private.bid_hours_core definer, public.list_bid_hours invoker');
SELECT bh.same('the schema behind it holds no table, and no function there is open to the public key',
  (SELECT count(*)::text FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'app_private' AND c.relkind IN ('r', 'p', 'v', 'm'))
  || ' ' || (SELECT count(*)::text FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'app_private' AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR p.proacl IS NULL OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0))),
  '0 0');
SELECT bh.same('every function there that runs as its owner sets its search_path',
  (SELECT count(*)::text FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'app_private' AND p.prosecdef AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c WHERE c LIKE 'search_path=%')), '0');
SELECT bh.same('it hands out hours and no dollars',
  (SELECT string_agg(a.parameter_name, ' ' ORDER BY a.ordinal_position) FROM information_schema.parameters a
   WHERE a.specific_schema = 'public' AND a.specific_name LIKE 'list_bid_hours%' AND a.parameter_mode = 'OUT'),
  'kind bid_id user_id person_id person_name work_date seconds basis');

-- The pay reader's rule, worked out before any role is put on.
CREATE TABLE bh.want AS SELECT bh.pay_reader() AS rows;
GRANT SELECT ON bh.want TO authenticated;

SET LOCAL ROLE authenticated;

-- 1 · The split, read by the dev, who can open every bid.
SELECT bh.as_user(bh.id('08'));
SELECT bh.same('the dev can open all five bids', bh.opens(), '398 412 420 431 455');
SELECT bh.same('the made-up day: the bid in hand keeps the clock, a jump takes its own ten minutes, and the bid added by hand takes its 15 minutes out of every unseen minute alike',
  bh.split(bh.id('01'), bh.day(1)), '398 600 timed; 412 12750 timed; 420 900 timed; 431 13137 timed');
SELECT bh.same('... which in minutes is the card''s 3 h 32, 3 h 39, 10 min and 15 min, with 24 minutes of the eight hours left as overhead',
  (SELECT string_agg(bh.num(h.bid_id) || ' ' || round(h.seconds / 60.0, 1), ', ' ORDER BY bh.num(h.bid_id)) || ', overhead ' || round((28800 - sum(h.seconds)) / 60.0, 1)
   FROM public.list_bid_hours(bh.bids()) h WHERE h.kind = 'split' AND h.user_id = bh.id('01') AND h.work_date = bh.day(1)),
  '398 10.0, 412 212.5, 420 15.0, 431 219.0, overhead 23.6');
SELECT bh.same('a clock stop empties the hand, a stretch gives out no more than it holds, a time seen off the office clock is dropped, and no time said is 15 minutes',
  bh.split(bh.id('02'), bh.day(2)), '398 4890 timed; 412 300 timed; 420 900 timed; 431 1800 timed; 455 2442 timed');
SELECT bh.same('a time said that is longer than the day''s unseen time is cut to it, and the bid in hand keeps what the app saw',
  bh.split(bh.id('02'), bh.day(3)), '398 300 timed; 420 1500 timed');
SELECT bh.same('a day kept with no times of day gives seen time only, and a bid added by hand 15 minutes of what is left',
  bh.split(bh.id('01'), bh.day(4)), '412 3000 seen_only; 420 900 seen_only; 431 1800 seen_only');
SELECT bh.same('... held to the hours on the clock, with nothing left for the bid added by hand',
  bh.split(bh.id('01'), bh.day(5)), '412 1500 seen_only; 431 300 seen_only');
SELECT bh.same('a salaried person''s office day gives the split nothing yet', bh.split(bh.id('04'), bh.day(6)), 'none');
SELECT bh.same('a day whose only session waits on approval gives nothing', bh.split(bh.id('02'), bh.day(7)), 'none');
SELECT bh.same('one bid asked for is answered alone, and its day is still split over all the day''s bids',
  (SELECT string_agg(bh.num(h.bid_id) || ' ' || h.seconds, '; ' ORDER BY h.work_date DESC, h.person_name)
   FROM public.list_bid_hours(ARRAY[bh.id('d2')]) h WHERE h.kind = 'split'),
  '431 13137; 431 1800; 431 1800; 431 300');
SELECT bh.same('a split row names the person from the roster', (SELECT string_agg(DISTINCT h.person_name || ' ' || (h.person_id = bh.id('71'))::text, ', ') FROM public.list_bid_hours(bh.bids()) h WHERE h.kind = 'split' AND h.user_id = bh.id('01')), 'Dana Bh true');

-- 2 · The hours clocked straight onto a bid.
SELECT bh.same('a crew row''s percent of the day''s recorded hours, by the person''s id', bh.clocked(bh.day(20)), '412 Dana Bh 14400; 431 Dana Bh 7200');
SELECT bh.same('... and by the name alone', bh.clocked(bh.day(21)), '455 Kim Bh 23400');
SELECT bh.same('hours that wait on approval count, as Bid Costs counts them', bh.clocked(bh.day(23)), '398 Kim Bh 7200');
SELECT bh.same('a salaried person is read at their own week', bh.clocked(bh.wed()), '455 Sal Bh 14400');
SELECT bh.same('... and gives nothing on a day the week pays no hours', bh.clocked(bh.wed() - 3), 'none');
SELECT bh.same('hours older than two years are not read, as Bid Costs does not read them', bh.clocked(bh.day(1100)), 'none');
SELECT bh.same('every clocked row agrees with the rule Bid Costs reads today', bh.clocked_all(), (SELECT rows FROM bh.want));
SELECT bh.same('... and there are rows to agree on', (SELECT (count(*) >= 5)::text FROM public.list_bid_hours(bh.bids()) h WHERE h.kind = 'clocked'), 'true');

-- 3 · Who is answered: for each role, the bids it reads from the bids table and no other.
SELECT bh.same('the dev is answered for the five', bh.answered(), '398 412 420 431 455');
SELECT bh.as_user(bh.id('06'));
SELECT bh.same('a helper, who reads no bid, is answered nothing', bh.opens() || ' / ' || bh.answered(), 'none / none');
SELECT bh.as_user(bh.id('01'));
SELECT bh.same('an estimator is answered for the bids she can open', bh.answered(), bh.opens());
SELECT bh.same('... and can open one of her own', (position('412' IN bh.opens()) > 0)::text, 'true');
SELECT bh.same('she reads no session of a teammate and no crew row from the tables',
  (SELECT count(*) FROM public.clock_sessions WHERE user_id = bh.id('02')) || ' ' || (SELECT count(*) FROM public.people_crew_bids WHERE person_name IN ('Dana Bh', 'Kim Bh', 'Sal Bh')),
  '0 0');
SELECT bh.same('... and reads a teammate''s hours on a bid she can open, as seconds and nothing more',
  (SELECT string_agg(h.kind || ' ' || h.person_name || ' ' || h.seconds, '; ' ORDER BY h.work_date DESC) FROM public.list_bid_hours(ARRAY[bh.id('d1')]) h WHERE h.user_id = bh.id('02')),
  'split Kim Bh 300');
SELECT bh.as_user(bh.id('02'));
SELECT bh.same('the other estimator', bh.answered(), bh.opens());
SELECT bh.as_user(bh.id('03'));
SELECT bh.same('an assistant', bh.answered(), bh.opens());
SELECT bh.as_user(bh.id('04'));
SELECT bh.same('a salaried estimator', bh.answered(), bh.opens());
SELECT bh.as_user(bh.id('05'));
SELECT bh.same('the master', bh.answered(), bh.opens());
SELECT bh.as_user(bh.id('07'));
SELECT bh.same('the controller', bh.answered(), bh.opens());
SELECT bh.as_user(bh.id('09'));
SELECT bh.same('a primary', bh.answered(), bh.opens());
SELECT bh.as_user(bh.id('0a'));
SELECT bh.same('a digital twin can open a bid and is answered nothing about a person''s time', (bh.opens() <> 'none')::text || ' / ' || bh.answered(), 'true / none');

-- 4 · The edges of the call.
SELECT bh.as_user(bh.id('08'));
SELECT bh.same('no bids asked answers nothing', (SELECT count(*)::text FROM public.list_bid_hours('{}'::uuid[])) || ' ' || (SELECT count(*)::text FROM public.list_bid_hours(NULL)), '0 0');
SELECT bh.same('a bid that is not there answers nothing', (SELECT count(*)::text FROM public.list_bid_hours(ARRAY['00000000-0000-0000-0000-00000000dead'::uuid])), '0');
SELECT bh.refused('more than 500 bids in one call', $$SELECT count(*) FROM public.list_bid_hours((SELECT array_agg(gen_random_uuid()) FROM generate_series(1, 501)))$$, '22023', '500 bids');
-- The second lock: what a call to the core through the API would look like, were its schema ever served.
SELECT set_config('request.path', '/rpc/bid_hours_core', true);
SELECT bh.refused('a request that names the core in its path', $$SELECT count(*) FROM app_private.bid_hours_core(bh.bids())$$, '42501', 'through list_bid_hours');
SELECT set_config('request.path', '/rpc/list_bid_hours', true);
SELECT bh.same('... and the read itself still answers under its own path', (SELECT (count(*) > 0)::text FROM public.list_bid_hours(bh.bids())), 'true');
SELECT bh.as_user(NULL);
SELECT bh.refused('nobody signed in', $$SELECT count(*) FROM public.list_bid_hours(bh.bids())$$, '42501', 'Sign in');

RESET ROLE;
DO $$ BEGIN RAISE NOTICE 'bid_hours PASSED'; END $$;
ROLLBACK;
