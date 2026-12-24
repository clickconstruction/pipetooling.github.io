SET lock_timeout = '3s';

-- The clock carries past midnight, for the people the office says work across it.
--
-- Every night at 11:59 PM Central the closer (auto_clock_out_open_sessions_eod, run by the pg_cron job
-- auto-clock-out-eod) closes every open clock session at the last instant of its work date. That is right for a
-- session someone forgot. It is wrong for a person who is still working: their page still shows the clock running,
-- their Clock out after midnight is refused ("The office closed that session at 11:59 PM"), and the minutes until
-- they clock in again are on no session.
--
-- A session never crosses midnight and that does not change: hours are counted on the session's work date, the
-- pay week is read from it, and the Hours grid, the Team board and Who's where all draw a session inside its own
-- day. So the closer is left exactly as it is, and a second step runs just after midnight: for a person whose
-- account says the clock carries, the session the closer shut at 11:59 PM is followed by a new one that starts at
-- 12:00 AM on the new day, on the same job or bid with the same plan.
--
--   1. users.clock_carries_past_midnight: the switch, off for everyone. The office sets it; nobody sets their own.
--   2. clock_sessions.carried_from_session_id: on the session the carry made, the session it follows.
--   3. users_guard_privileged_columns: who may change the switch.
--   4. carry_clock_sessions_past_midnight(): the step itself.
--   5. auto_clock_out_eod_if_due(): calls the step in the first minutes after midnight.
--   6. The three functions are the scheduler's alone: nobody signed in runs the close or the carry.
--
-- Additive and idempotent. No table is made, so no fence call is owed. docs/migrations/ has the fragment.

-- 1. The switch.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS clock_carries_past_midnight boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.users.clock_carries_past_midnight IS
  'True = when the 11:59 PM close shuts this person''s open session, a new one starts at 12:00 AM on the new day on the same job or bid (carry_clock_sessions_past_midnight). For people who work across midnight. False for everyone until the office turns it on. Set by dev / master / assistant / controller, never on their own account except a dev (users_guard_privileged_columns).';

-- 2. The mark on a carried session. Added NOT VALID and validated in a second statement, so the busy table is not
--    scanned under the lock that adds the constraint.
ALTER TABLE public.clock_sessions
  ADD COLUMN IF NOT EXISTS carried_from_session_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.clock_sessions'::regclass
      AND conname = 'clock_sessions_carried_from_session_id_fkey'
  ) THEN
    ALTER TABLE public.clock_sessions
      ADD CONSTRAINT clock_sessions_carried_from_session_id_fkey
      FOREIGN KEY (carried_from_session_id) REFERENCES public.clock_sessions(id) ON DELETE SET NULL
      NOT VALID;
  END IF;
END $$;

ALTER TABLE public.clock_sessions VALIDATE CONSTRAINT clock_sessions_carried_from_session_id_fkey;

-- One carry a session: a second run of the step can never make a second session. It is also the index the
-- foreign key reads when a session is deleted.
CREATE UNIQUE INDEX IF NOT EXISTS idx_clock_sessions_carried_from
  ON public.clock_sessions (carried_from_session_id)
  WHERE carried_from_session_id IS NOT NULL;

COMMENT ON COLUMN public.clock_sessions.carried_from_session_id IS
  'Set by carry_clock_sessions_past_midnight on the session it opens at 12:00 AM: the session the 11:59 PM close shut the minute before. Null on every session a person punched or typed. A carried session is never carried a second night.';

-- 3. Who may change the switch. The body is the one production runs (pg_get_functiondef, read 2026-12-23) with one block
--    added, and the trigger names the new column.
CREATE OR REPLACE FUNCTION public.users_guard_privileged_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
DECLARE
  v_uid uuid;
  v_role text;
  v_can_train boolean;
BEGIN
  v_uid := auth.uid();
  -- No JWT (service-role / edge function / postgres / the auth triggers): allow. Edge functions gate in code.
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT role::text INTO v_role FROM public.users WHERE id = v_uid;
  IF NEW.role IS DISTINCT FROM OLD.role AND v_role IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Only a dev can change a user''s role' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.read_only IS DISTINCT FROM OLD.read_only THEN
    v_can_train :=
      v_role = 'dev'
      OR v_role = 'controller'
      OR (v_role = 'master_technician' AND EXISTS (SELECT 1 FROM public.pay_approved_masters pam WHERE pam.master_id = v_uid));
    IF NOT COALESCE(v_can_train, false) THEN
      RAISE EXCEPTION 'Only a dev, a controller, or a pay-approved master can change read-only (training) mode' USING ERRCODE = 'P0001';
    END IF;
    IF v_role IS DISTINCT FROM 'dev' AND NEW.id = v_uid THEN
      RAISE EXCEPTION 'You cannot change training mode on your own account' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  -- archived_at is never set from an authenticated client; archive/restore go through the
  -- service-role edge functions (which also ban/unban the auth user). Block all authenticated writes.
  IF NEW.archived_at IS DISTINCT FROM OLD.archived_at THEN
    RAISE EXCEPTION 'archived_at is managed by the archive/restore flow only' USING ERRCODE = 'P0001';
  END IF;
  -- v2.3606: the sample flag is a dev's call — a user must not be able to hide themselves
  -- from the roster, nor un-hide a sample.
  IF NEW.is_sample IS DISTINCT FROM OLD.is_sample AND v_role IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Only a dev can change whether an account is a sample' USING ERRCODE = 'P0001';
  END IF;
  -- v2.3611: whether a helper or sub can run a job is the office's call — dev, master or
  -- assistant — and never the person's own.
  IF NEW.needs_supervision IS DISTINCT FROM OLD.needs_supervision THEN
    IF v_role IS DISTINCT FROM 'dev' AND v_role IS DISTINCT FROM 'master_technician' AND v_role IS DISTINCT FROM 'assistant' THEN
      RAISE EXCEPTION 'Only a dev, a master, or an assistant can change whether someone needs supervision' USING ERRCODE = 'P0001';
    END IF;
    IF v_role IS DISTINCT FROM 'dev' AND NEW.id = v_uid THEN
      RAISE EXCEPTION 'You cannot change supervision on your own account' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  -- The Hiring board is granted per person by a dev (restored v2.3627 — see the header).
  IF NEW.team_prospects_access IS DISTINCT FROM OLD.team_prospects_access AND v_role IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Only a dev can change Hiring board access' USING ERRCODE = 'P0001';
  END IF;
  -- v2.3627: the trial flag is the Hiring board's — never the helper's own.
  IF NEW.trial_prospect_id IS DISTINCT FROM OLD.trial_prospect_id THEN
    IF v_role IS DISTINCT FROM 'dev' AND NOT public.user_has_team_prospects_access() THEN
      RAISE EXCEPTION 'Only the Hiring board can change a try-out' USING ERRCODE = 'P0001';
    END IF;
    IF v_role IS DISTINCT FROM 'dev' AND NEW.id = v_uid THEN
      RAISE EXCEPTION 'You cannot change your own try-out' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  -- v2.3628: an estimator's Prospects grant is a dev's call — it feeds
  -- user_has_prospects_staff_access(), so a self-grant would open the Prospects tables.
  IF NEW.estimator_prospects_access IS DISTINCT FROM OLD.estimator_prospects_access AND v_role IS DISTINCT FROM 'dev' THEN
    RAISE EXCEPTION 'Only a dev can change an estimator''s Prospects access' USING ERRCODE = 'P0001';
  END IF;
  -- v2.5727: the walk tester's flag is the walk kit's alone (service role, which returned above).
  -- Nobody signed in, a dev included, makes a tester or un-makes one from the client.
  IF NEW.is_walk_tester IS DISTINCT FROM OLD.is_walk_tester THEN
    RAISE EXCEPTION 'The walk kit sets this flag' USING ERRCODE = 'P0001';
  END IF;
  -- v2.6511: whether a login stands behind the row is the auth flow's to say (the two triggers on auth.users
  -- and the service role, which returned above), never a client's.
  IF NEW.login_attached_at IS DISTINCT FROM OLD.login_attached_at THEN
    RAISE EXCEPTION 'A login is attached and detached through the sign-in flow, not here' USING ERRCODE = 'P0001';
  END IF;
  -- 20261223201732: whether a person's clock carries past midnight changes what the 11:59 PM close does with
  -- their hours, so it is the office's call (dev, master, assistant or controller) and never the person's own.
  IF NEW.clock_carries_past_midnight IS DISTINCT FROM OLD.clock_carries_past_midnight THEN
    IF v_role IS NULL OR v_role NOT IN ('dev', 'master_technician', 'assistant', 'controller') THEN
      RAISE EXCEPTION 'Only the office can change whether someone''s clock carries past midnight' USING ERRCODE = 'P0001';
    END IF;
    IF v_role IS DISTINCT FROM 'dev' AND NEW.id = v_uid THEN
      RAISE EXCEPTION 'You cannot change this on your own account. Ask someone else in the office.' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END $fn$;

ALTER FUNCTION public.users_guard_privileged_columns() OWNER TO postgres;
COMMENT ON FUNCTION public.users_guard_privileged_columns() IS
  'BEFORE UPDATE guard on public.users: only a dev may change role, is_sample, team_prospects_access or estimator_prospects_access; a dev, controller, or pay-approved master may change read_only (never their own, except devs); a dev, master or assistant may change needs_supervision (never their own, except devs); a dev or a Hiring-board holder may change trial_prospect_id (never their own, except devs); a dev, master, assistant or controller may change clock_carries_past_midnight (never their own, except devs); archived_at is edge-flow (service-role) only; is_walk_tester is the walk kit''s (service-role) only; login_attached_at is the auth triggers'' and the service role''s (v2.6511). Service-role calls (auth.uid() IS NULL) pass through.';

DROP TRIGGER IF EXISTS users_guard_privileged_columns ON public.users;
CREATE TRIGGER users_guard_privileged_columns
  BEFORE UPDATE OF role, read_only, archived_at, is_sample, needs_supervision, team_prospects_access, trial_prospect_id, estimator_prospects_access, is_walk_tester, login_attached_at, clock_carries_past_midnight ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.users_guard_privileged_columns();

-- 4. The carry. It reads what the closer left: a session of yesterday whose clock-out is the closer's own stamp,
--    the last microsecond of that day, which no press and no typed time can make.
CREATE OR REPLACE FUNCTION public.carry_clock_sessions_past_midnight()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date;
  v_midnight timestamptz;
  v_day_end timestamptz;
  v_made integer := 0;
  r record;
BEGIN
  v_today := (clock_timestamp() AT TIME ZONE 'America/Chicago')::date;
  -- The same arithmetic as auto_clock_out_open_sessions_eod, so the stamps compare equal to the microsecond.
  v_midnight := (((v_today - 1) + interval '1 day')::timestamp AT TIME ZONE 'America/Chicago');
  v_day_end := v_midnight - interval '1 microsecond';

  FOR r IN
    -- One a person: the newest of the sessions the closer shut.
    SELECT DISTINCT ON (cs.user_id) cs.id, cs.user_id, cs.notes, cs.job_ledger_id, cs.bid_id
    FROM public.clock_sessions cs
    JOIN public.users u ON u.id = cs.user_id
    WHERE u.clock_carries_past_midnight
      AND u.archived_at IS NULL
      AND cs.work_date = v_today - 1
      AND cs.clocked_out_at = v_day_end
      AND cs.origin = 'user_punch'
      AND cs.quick_add_minutes IS NULL
      -- A session the carry opened is closed like anyone's the next night, so a clock out someone forgot
      -- costs one more day at most and never runs on.
      AND cs.carried_from_session_id IS NULL
      AND cs.rejected_at IS NULL
      AND cs.revoked_at IS NULL
      -- Already carried.
      AND NOT EXISTS (
        SELECT 1 FROM public.clock_sessions c WHERE c.carried_from_session_id = cs.id
      )
      -- The person is on the clock again, or has been since midnight: nothing to carry.
      AND NOT EXISTS (
        SELECT 1 FROM public.clock_sessions n
        WHERE n.user_id = cs.user_id
          AND n.id <> cs.id
          AND n.rejected_at IS NULL
          AND n.revoked_at IS NULL
          AND (n.clocked_out_at IS NULL OR n.clocked_in_at >= v_midnight)
      )
    ORDER BY cs.user_id, cs.clocked_in_at DESC
  LOOP
    -- A session of its own block: one the database refuses (a job that takes no hours any more) is left closed at
    -- 11:59 PM as it is today, and the others are still carried.
    BEGIN
      INSERT INTO public.clock_sessions
        (user_id, clocked_in_at, work_date, notes, job_ledger_id, bid_id, origin, carried_from_session_id)
      VALUES
        (r.user_id, v_midnight, v_today, COALESCE(r.notes, ''), r.job_ledger_id, r.bid_id, 'user_punch', r.id);
      v_made := v_made + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'carry_clock_sessions_past_midnight: session % was not carried: % (%)', r.id, SQLERRM, SQLSTATE;
    END;
  END LOOP;

  RETURN v_made;
END;
$$;

ALTER FUNCTION public.carry_clock_sessions_past_midnight() OWNER TO postgres;
COMMENT ON FUNCTION public.carry_clock_sessions_past_midnight() IS
  'Definer: for each person whose users.clock_carries_past_midnight is on, opens a session at 12:00 AM America/Chicago today after the one the 11:59 PM close shut yesterday (clocked_out_at is the closer''s stamp, origin user_punch), on the same job or bid with the same notes, marked with carried_from_session_id. Skips a session that was itself carried, one already carried, and a person who is on the clock or has clocked in since midnight. Returns how many it opened. Called by auto_clock_out_eod_if_due in the first minutes after midnight; running it again changes nothing. The scheduler''s alone.';

-- 5. The every-minute tick: the close at 11:59 PM as before, and the carry in the five minutes after midnight,
--    so one tick the scheduler skips does not lose the night.
CREATE OR REPLACE FUNCTION public.auto_clock_out_eod_if_due()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hour integer;
  v_minute integer;
BEGIN
  v_hour := EXTRACT(HOUR FROM (clock_timestamp() AT TIME ZONE 'America/Chicago'))::integer;
  v_minute := EXTRACT(MINUTE FROM (clock_timestamp() AT TIME ZONE 'America/Chicago'))::integer;

  IF v_hour = 23 AND v_minute = 59 THEN
    PERFORM public.auto_clock_out_open_sessions_eod();
  END IF;

  IF v_hour = 0 AND v_minute < 5 THEN
    PERFORM public.carry_clock_sessions_past_midnight();
  END IF;
END;
$$;

COMMENT ON FUNCTION public.auto_clock_out_eod_if_due() IS
  'Definer: when America/Chicago local time is 23:59, call auto_clock_out_open_sessions_eod; in the five minutes after midnight, call carry_clock_sessions_past_midnight. Invoked every minute by pg_cron (auto-clock-out-eod); no-op other minutes.';

-- 6. The scheduler's alone. pg_cron runs as postgres and needs no grant.
REVOKE ALL ON FUNCTION public.auto_clock_out_open_sessions_eod() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.auto_clock_out_eod_if_due() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.carry_clock_sessions_past_midnight() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.auto_clock_out_open_sessions_eod() TO service_role;
GRANT EXECUTE ON FUNCTION public.auto_clock_out_eod_if_due() TO service_role;
GRANT EXECUTE ON FUNCTION public.carry_clock_sessions_past_midnight() TO service_role;
