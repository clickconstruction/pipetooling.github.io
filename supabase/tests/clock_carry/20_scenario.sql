-- The clock carries past midnight (migration *_clock_carries_past_midnight).
-- Who may change the switch: the office (dev, master, assistant, controller), never on their own account but a dev.
-- Nobody signed in runs the close or the carry. The carry opens one session at 12:00 AM after the session the
-- 11:59 PM close shut, on the same plan, for a person whose switch is on, and for nobody else: not a person whose
-- switch is off, not a session that was itself carried, not a person who is on the clock again, not a session
-- clocked out by hand, not an archived person. A second run makes nothing.
-- Everything rolls back. Raises on the first failed assertion; ends with "clock_carry PASSED". See
-- scripts/pgtest-clock-carry.sh. Never against prod.
\set ON_ERROR_STOP 1
BEGIN;

-- Nora (estimator), Ines (assistant), Hugo (helper), Olga (the master), Dee (dev), Cora (controller).
INSERT INTO auth.users (id, email) VALUES
  ('00000000-0000-0000-0000-0000000cca01', 'nora@clockcarry.test'),
  ('00000000-0000-0000-0000-0000000cca02', 'ines@clockcarry.test'),
  ('00000000-0000-0000-0000-0000000cca03', 'hugo@clockcarry.test'),
  ('00000000-0000-0000-0000-0000000cca04', 'olga@clockcarry.test'),
  ('00000000-0000-0000-0000-0000000cca05', 'dee@clockcarry.test'),
  ('00000000-0000-0000-0000-0000000cca06', 'cora@clockcarry.test');
INSERT INTO public.users (id, email, name, role, read_only, is_digital_twin) VALUES
  ('00000000-0000-0000-0000-0000000cca01', 'nora@clockcarry.test', 'Carry Nora', 'estimator', false, false),
  ('00000000-0000-0000-0000-0000000cca02', 'ines@clockcarry.test', 'Carry Ines', 'assistant', false, false),
  ('00000000-0000-0000-0000-0000000cca03', 'hugo@clockcarry.test', 'Carry Hugo', 'helpers', false, false),
  ('00000000-0000-0000-0000-0000000cca04', 'olga@clockcarry.test', 'Carry Olga', 'master_technician', false, false),
  ('00000000-0000-0000-0000-0000000cca05', 'dee@clockcarry.test', 'Carry Dee', 'dev', false, false),
  ('00000000-0000-0000-0000-0000000cca06', 'cora@clockcarry.test', 'Carry Cora', 'controller', false, false)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, read_only = EXCLUDED.read_only, is_digital_twin = EXCLUDED.is_digital_twin;

CREATE SCHEMA cct;
CREATE FUNCTION cct.same(label text, got text, want text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN RAISE EXCEPTION E'% differs.\n--- got ---\n%\n--- want ---\n%', label, got, want; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;
-- The statement must fail, and its message must hold the given words.
CREATE FUNCTION cct.refused(label text, stmt text, words text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN OTHERS THEN
    IF position(lower(words) IN lower(SQLERRM)) = 0 THEN RAISE EXCEPTION '% was refused for another reason: %', label, SQLERRM; END IF;
    RAISE NOTICE 'ok: %', label;
    RETURN;
  END;
  RAISE EXCEPTION '% went through', label;
END $$;
CREATE FUNCTION cct.as_user(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', CASE WHEN p_user IS NULL THEN '{}' ELSE json_build_object('sub', p_user, 'role', 'authenticated')::text END, true);
  PERFORM set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
END $$;
-- The switch as the table owner reads it, whoever is signed in: "on" or "off".
CREATE FUNCTION cct.switch_of(p_user uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT CASE WHEN clock_carries_past_midnight THEN 'on' ELSE 'off' END FROM public.users WHERE id = p_user;
$$;
-- Midnight this morning in the company's zone, and the closer's stamp the microsecond before it.
CREATE FUNCTION cct.midnight() RETURNS timestamptz LANGUAGE sql AS $$
  SELECT (public.app_today()::timestamp AT TIME ZONE 'America/Chicago');
$$;
CREATE FUNCTION cct.day_end() RETURNS timestamptz LANGUAGE sql AS $$
  SELECT cct.midnight() - interval '1 microsecond';
$$;
-- A person's sessions of today: "<in> to <out or open> [carried] <notes>", oldest first, or "none".
CREATE FUNCTION cct.today_of(p_user uuid) RETURNS text LANGUAGE sql AS $$
  SELECT coalesce(string_agg(
    to_char(cs.clocked_in_at AT TIME ZONE 'America/Chicago', 'HH24:MI:SS')
      || ' to ' || coalesce(to_char(cs.clocked_out_at AT TIME ZONE 'America/Chicago', 'HH24:MI:SS'), 'open')
      || CASE WHEN cs.carried_from_session_id IS NOT NULL THEN ' carried' ELSE '' END
      || ' ' || cs.notes,
    '; ' ORDER BY cs.clocked_in_at), 'none')
  FROM public.clock_sessions cs
  WHERE cs.user_id = p_user AND cs.work_date = public.app_today();
$$;
GRANT USAGE ON SCHEMA cct TO authenticated, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA cct TO authenticated, anon;

-- 1. The switch is off for everyone.
SELECT cct.same('the switch starts off', cct.switch_of('00000000-0000-0000-0000-0000000cca01'), 'off');

-- 2. Who may change it.
SET LOCAL ROLE authenticated;
SELECT cct.as_user('00000000-0000-0000-0000-0000000cca03');
SELECT cct.refused('a helper turning on their own', $$UPDATE public.users SET clock_carries_past_midnight = true WHERE id = '00000000-0000-0000-0000-0000000cca03'$$, 'Only the office');
SELECT cct.as_user('00000000-0000-0000-0000-0000000cca01');
SELECT cct.refused('an estimator turning on her own', $$UPDATE public.users SET clock_carries_past_midnight = true WHERE id = '00000000-0000-0000-0000-0000000cca01'$$, 'Only the office');
SELECT cct.as_user('00000000-0000-0000-0000-0000000cca02');
SELECT cct.refused('an assistant turning on her own', $$UPDATE public.users SET clock_carries_past_midnight = true WHERE id = '00000000-0000-0000-0000-0000000cca02'$$, 'your own account');
UPDATE public.users SET clock_carries_past_midnight = true WHERE id = '00000000-0000-0000-0000-0000000cca01';
SELECT cct.same('an assistant turns on an estimator''s', cct.switch_of('00000000-0000-0000-0000-0000000cca01'), 'on');
SELECT cct.as_user('00000000-0000-0000-0000-0000000cca06');
UPDATE public.users SET clock_carries_past_midnight = true WHERE id = '00000000-0000-0000-0000-0000000cca02';
SELECT cct.same('a controller turns on an assistant''s', cct.switch_of('00000000-0000-0000-0000-0000000cca02'), 'on');
SELECT cct.as_user('00000000-0000-0000-0000-0000000cca04');
UPDATE public.users SET clock_carries_past_midnight = true WHERE id = '00000000-0000-0000-0000-0000000cca06';
SELECT cct.same('the master turns on a controller''s', cct.switch_of('00000000-0000-0000-0000-0000000cca06'), 'on');
SELECT cct.refused('the master turning on her own', $$UPDATE public.users SET clock_carries_past_midnight = true WHERE id = '00000000-0000-0000-0000-0000000cca04'$$, 'your own account');
SELECT cct.as_user('00000000-0000-0000-0000-0000000cca05');
UPDATE public.users SET clock_carries_past_midnight = true WHERE id IN ('00000000-0000-0000-0000-0000000cca05', '00000000-0000-0000-0000-0000000cca04');
SELECT cct.same('a dev turns on her own', cct.switch_of('00000000-0000-0000-0000-0000000cca05'), 'on');
SELECT cct.same('a dev turns on the master''s', cct.switch_of('00000000-0000-0000-0000-0000000cca04'), 'on');

-- 3. Nobody signed in runs the close or the carry.
SELECT cct.refused('a signed-in person running the close', $$SELECT public.auto_clock_out_open_sessions_eod()$$, 'permission denied');
SELECT cct.refused('a signed-in person running the tick', $$SELECT public.auto_clock_out_eod_if_due()$$, 'permission denied');
SELECT cct.refused('a signed-in person running the carry', $$SELECT public.carry_clock_sessions_past_midnight()$$, 'permission denied');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT cct.refused('nobody running the close', $$SELECT public.auto_clock_out_open_sessions_eod()$$, 'permission denied');
SELECT cct.refused('nobody running the carry', $$SELECT public.carry_clock_sessions_past_midnight()$$, 'permission denied');
RESET ROLE;
SELECT cct.as_user(NULL);

-- 4. Last night. Everyone but Hugo has the switch on by now, and Cora has left the company.
UPDATE public.users SET archived_at = now() WHERE id = '00000000-0000-0000-0000-0000000cca06';
--   Nora and Hugo were on the clock at 11:59 PM: their sessions are open, and the close shuts them below.
INSERT INTO public.clock_sessions (id, user_id, clocked_in_at, work_date, notes) VALUES
  ('00000000-0000-0000-0000-0000000ccb01', '00000000-0000-0000-0000-0000000cca01', cct.midnight() - interval '2 hours', public.app_today() - 1, 'Bids for the clinic'),
  ('00000000-0000-0000-0000-0000000ccb03', '00000000-0000-0000-0000-0000000cca03', cct.midnight() - interval '3 hours', public.app_today() - 1, 'Shop');
--   Ines's session of last night was itself carried from the night before.
INSERT INTO public.clock_sessions (id, user_id, clocked_in_at, clocked_out_at, work_date, notes) VALUES
  ('00000000-0000-0000-0000-0000000ccb20', '00000000-0000-0000-0000-0000000cca02', cct.midnight() - interval '26 hours', cct.day_end() - interval '1 day', public.app_today() - 2, 'Invoices');
INSERT INTO public.clock_sessions (id, user_id, clocked_in_at, work_date, notes, carried_from_session_id) VALUES
  ('00000000-0000-0000-0000-0000000ccb02', '00000000-0000-0000-0000-0000000cca02', cct.midnight() - interval '1 day', public.app_today() - 1, 'Invoices', '00000000-0000-0000-0000-0000000ccb20');
--   Olga's was open at 11:59 PM too, and she has clocked in herself since midnight.
INSERT INTO public.clock_sessions (id, user_id, clocked_in_at, work_date, notes) VALUES
  ('00000000-0000-0000-0000-0000000ccb04', '00000000-0000-0000-0000-0000000cca04', cct.midnight() - interval '1 hour', public.app_today() - 1, 'Payroll');
INSERT INTO public.clock_sessions (id, user_id, clocked_in_at, clocked_out_at, work_date, notes) VALUES
  ('00000000-0000-0000-0000-0000000ccb14', '00000000-0000-0000-0000-0000000cca04', cct.midnight() + interval '1 second', cct.midnight() + interval '2 seconds', public.app_today(), 'Payroll, again');
--   Dee clocked out by hand at 11:59 PM.
INSERT INTO public.clock_sessions (id, user_id, clocked_in_at, clocked_out_at, work_date, notes) VALUES
  ('00000000-0000-0000-0000-0000000ccb05', '00000000-0000-0000-0000-0000000cca05', cct.midnight() - interval '4 hours', cct.midnight() - interval '1 minute', public.app_today() - 1, 'A deploy');
--   Cora's was open at 11:59 PM.
INSERT INTO public.clock_sessions (id, user_id, clocked_in_at, work_date, notes) VALUES
  ('00000000-0000-0000-0000-0000000ccb06', '00000000-0000-0000-0000-0000000cca06', cct.midnight() - interval '5 hours', public.app_today() - 1, 'Month end');

-- 5. The close, as it has always run: every open session ends on the last instant of its own day.
SELECT public.auto_clock_out_open_sessions_eod();
SELECT cct.same('the close stamps the last instant of the day',
  (SELECT string_agg(CASE WHEN clocked_out_at = cct.day_end() THEN 'end' ELSE 'other' END, ' ' ORDER BY id) FROM public.clock_sessions
   WHERE id IN ('00000000-0000-0000-0000-0000000ccb01', '00000000-0000-0000-0000-0000000ccb02', '00000000-0000-0000-0000-0000000ccb03', '00000000-0000-0000-0000-0000000ccb04', '00000000-0000-0000-0000-0000000ccb06')),
  'end end end end end');
SELECT cct.same('the close opens nothing', cct.today_of('00000000-0000-0000-0000-0000000cca01'), 'none');

-- 6. The carry.
SELECT cct.same('the carry opens one session', public.carry_clock_sessions_past_midnight()::text, '1');
SELECT cct.same('hers starts at midnight on the same plan', cct.today_of('00000000-0000-0000-0000-0000000cca01'), '00:00:00 to open carried Bids for the clinic');
SELECT cct.same('it names the session it follows',
  (SELECT carried_from_session_id::text FROM public.clock_sessions WHERE user_id = '00000000-0000-0000-0000-0000000cca01' AND work_date = public.app_today()),
  '00000000-0000-0000-0000-0000000ccb01');
SELECT cct.same('no time is lost or counted twice',
  (SELECT (n.clocked_in_at - o.clocked_out_at)::text FROM public.clock_sessions o JOIN public.clock_sessions n ON n.carried_from_session_id = o.id WHERE o.id = '00000000-0000-0000-0000-0000000ccb01'),
  '00:00:00.000001');
SELECT cct.same('a person whose switch is off is left closed', cct.today_of('00000000-0000-0000-0000-0000000cca03'), 'none');
SELECT cct.same('a carried session is not carried a second night', cct.today_of('00000000-0000-0000-0000-0000000cca02'), 'none');
SELECT cct.same('a person back on the clock is left alone', cct.today_of('00000000-0000-0000-0000-0000000cca04'), '00:00:01 to 00:00:02 Payroll, again');
SELECT cct.same('a clock out by hand is not carried', cct.today_of('00000000-0000-0000-0000-0000000cca05'), 'none');
SELECT cct.same('an archived person is not carried', cct.today_of('00000000-0000-0000-0000-0000000cca06'), 'none');

-- 7. A second run.
SELECT cct.same('a second run opens nothing', public.carry_clock_sessions_past_midnight()::text, '0');
SELECT cct.same('and she still has one session', (SELECT count(*)::text FROM public.clock_sessions WHERE user_id = '00000000-0000-0000-0000-0000000cca01' AND work_date = public.app_today()), '1');

-- 8. She clocks out at 1 AM, and the carried session is hers like any other.
UPDATE public.clock_sessions SET clocked_out_at = cct.midnight() + interval '1 hour'
WHERE user_id = '00000000-0000-0000-0000-0000000cca01' AND work_date = public.app_today();
SELECT cct.same('once she is out, nothing is opened again', public.carry_clock_sessions_past_midnight()::text, '0');
SELECT cct.same('she clocks out of it like any session', cct.today_of('00000000-0000-0000-0000-0000000cca01'), '00:00:00 to 01:00:00 carried Bids for the clinic');

-- 9. The first half deleted: the second keeps its hours and loses only the mark.
DELETE FROM public.clock_sessions WHERE id = '00000000-0000-0000-0000-0000000ccb01';
SELECT cct.same('the second half outlives the first', cct.today_of('00000000-0000-0000-0000-0000000cca01'), '00:00:00 to 01:00:00 Bids for the clinic');

-- 10. The tick the scheduler calls runs whole. It is last: in the minutes around midnight it does its work.
SELECT public.auto_clock_out_eod_if_due();

DO $$ BEGIN RAISE NOTICE 'clock_carry PASSED'; END $$;
ROLLBACK;
