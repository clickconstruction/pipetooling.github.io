SET lock_timeout = '3s';

-- Robots: a run in steps (punch list #468, step 4; to-dos/robots-bid-alongside/README.md).
--
-- A robot's run was one stretch from its claim to its seal. On a bid set Beside me the estimator checks the
-- robot's fixtures, and until now nothing she answered reached the robot: it had already measured and priced
-- every fixture it found, the ones she set aside too. Under this migration the run is cut after its first step.
--
--   1. The robot writes its fixtures (twin-mcp put_fixtures). On a bid beside its estimator the fixtures are
--      sealed as they stand and the run stops: twin_shadow_runs.fixtures_sealed_at and fixtures_wait_until.
--   2. The robot waits for her check for a set time, robot_check_wait(): four hours unless
--      app_settings.robots_beside_v1 carries checkWaitHours.
--   3. When every row of hers has an answer (bid_fixture_pulls.checked_at) the robot goes on from her check:
--      went_on_kind 'checked'. It reads her corrections to its own rows and the rows she says it missed, and
--      nothing else of hers. When the wait runs out first it goes on from its own step: went_on_kind 'unchecked'.
--      A check she finishes later still teaches, and no longer steers.
--
-- A bid set Blind, a bid left to a person, a sent bid and a backtest are not stopped: robot_fixtures_stop answers
-- stop false and writes nothing, so those runs go to their seal as before.
--
-- What it adds:
--   - twin_shadow_runs.fixtures_sealed_at / fixtures_wait_until / went_on_at / went_on_kind.
--   - robot_check_wait(): the wait, one value in one place.
--   - robot_fixtures_stop(shell) / robot_fixtures_go_on(shell) / robot_run_hold(shell): the three doors the robots'
--     verbs call. The service role alone may call them.
--   - robot_progress() gains fixtures_wait_until, went_on_at and went_on_kind (dropped and recreated: the return
--     shape changed; the client reads columns by name, so the client before this one is unaffected).
-- No CREATE TABLE, so no fence call. Safe to run twice.

-- ---------------------------------------------------------------- the columns

ALTER TABLE public.twin_shadow_runs
  ADD COLUMN IF NOT EXISTS fixtures_sealed_at timestamptz,
  ADD COLUMN IF NOT EXISTS fixtures_wait_until timestamptz,
  ADD COLUMN IF NOT EXISTS went_on_at timestamptz,
  ADD COLUMN IF NOT EXISTS went_on_kind text
    CONSTRAINT twin_shadow_runs_went_on_kind_known CHECK (went_on_kind IS NULL OR went_on_kind IN ('checked', 'unchecked'));
COMMENT ON COLUMN public.twin_shadow_runs.fixtures_sealed_at IS
  'Punch list #468, step 4: when the robot''s fixtures were sealed as they stood and its run stopped for her check, on a bid beside its estimator. Null on a run that goes to its seal in one stretch.';
COMMENT ON COLUMN public.twin_shadow_runs.fixtures_wait_until IS
  'Punch list #468, step 4: the end of the robot''s wait for her check of its fixtures (fixtures_sealed_at + robot_check_wait()). Past it the robot goes on from its own step.';
COMMENT ON COLUMN public.twin_shadow_runs.went_on_at IS
  'Punch list #468, step 4: when the robot went on after its fixtures. Null while it waits, and on a run that never stopped.';
COMMENT ON COLUMN public.twin_shadow_runs.went_on_kind IS
  'Punch list #468, step 4: checked when the robot went on from her finished check, unchecked when its wait ran out first.';

-- ---------------------------------------------------------------- the wait

CREATE OR REPLACE FUNCTION public.robot_check_wait()
RETURNS interval
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw text;
  v_hours numeric;
BEGIN
  SELECT s.value_text INTO v_raw FROM public.app_settings s WHERE s.key = 'robots_beside_v1';
  BEGIN
    v_hours := (NULLIF(btrim(COALESCE(v_raw, '')), '')::jsonb ->> 'checkWaitHours')::numeric;
  EXCEPTION WHEN others THEN
    v_hours := NULL;
  END;
  -- A quarter of an hour at the least and three days at the most. Anything else reads as the four hours.
  IF v_hours IS NULL OR v_hours < 0.25 OR v_hours > 72 THEN v_hours := 4; END IF;
  RETURN make_interval(secs => (v_hours * 3600)::double precision);
END;
$$;
COMMENT ON FUNCTION public.robot_check_wait() IS
  'Punch list #468, step 4: how long a robot waits for the estimator''s check of its fixtures before it goes on from its own step. Four hours, or app_settings.robots_beside_v1.checkWaitHours when that is a number from 0.25 to 72.';
REVOKE ALL ON FUNCTION public.robot_check_wait() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.robot_check_wait() FROM anon;
GRANT EXECUTE ON FUNCTION public.robot_check_wait() TO authenticated, service_role;

-- ---------------------------------------------------------------- the stop

-- Called by put_fixtures once the robot's fixtures are written. On a bid beside its estimator the first call seals
-- the fixtures and starts the wait. Every other run is answered stop false and nothing is written.
CREATE OR REPLACE FUNCTION public.robot_fixtures_stop(p_shell_bid_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_run public.twin_shadow_runs%ROWTYPE;
  v_estimator uuid;
  v_sent timestamptz;
  v_refusal text;
BEGIN
  SELECT r.* INTO v_run FROM public.twin_shadow_runs r
   WHERE r.shadow_bid_id = p_shell_bid_id AND r.status = 'open'
   ORDER BY r.created_at DESC LIMIT 1
   FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('stop', false, 'why', 'no_open_run'); END IF;
  IF v_run.went_on_at IS NOT NULL THEN
    RETURN jsonb_build_object('stop', false, 'why', 'gone_on', 'kind', v_run.went_on_kind);
  END IF;
  IF v_run.fixtures_sealed_at IS NOT NULL THEN
    RETURN jsonb_build_object('stop', true, 'first', false, 'sealed_at', v_run.fixtures_sealed_at, 'wait_until', v_run.fixtures_wait_until);
  END IF;
  IF v_run.reference_bid_id = v_run.shadow_bid_id THEN RETURN jsonb_build_object('stop', false, 'why', 'own_shell'); END IF;
  SELECT b.estimator_id, b.bid_date_sent INTO v_estimator, v_sent FROM public.bids b WHERE b.id = v_run.reference_bid_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('stop', false, 'why', 'no_reference'); END IF;
  IF v_sent IS NOT NULL THEN RETURN jsonb_build_object('stop', false, 'why', 'sent'); END IF;
  v_refusal := public.robots_beside_refusal(v_run.reference_bid_id, v_estimator);
  IF v_refusal IS NOT NULL THEN RETURN jsonb_build_object('stop', false, 'why', 'not_beside', 'words', v_refusal); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.bid_fixture_pulls p WHERE p.bid_id = v_run.reference_bid_id) THEN
    RETURN jsonb_build_object('stop', false, 'why', 'no_fixtures');
  END IF;
  UPDATE public.twin_shadow_runs r
     SET fixtures_sealed_at = now(), fixtures_wait_until = now() + public.robot_check_wait()
   WHERE r.id = v_run.id
   RETURNING r.* INTO v_run;
  RETURN jsonb_build_object('stop', true, 'first', true, 'sealed_at', v_run.fixtures_sealed_at, 'wait_until', v_run.fixtures_wait_until);
END;
$$;
COMMENT ON FUNCTION public.robot_fixtures_stop(uuid) IS
  'Punch list #468, step 4: seals the robot''s fixtures and starts its wait for her check, on a shell whose bid is beside its estimator. Answers {stop, first, sealed_at, wait_until}, or {stop: false, why} and writes nothing for every other run. The robots'' verbs alone call it.';
REVOKE ALL ON FUNCTION public.robot_fixtures_stop(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.robot_fixtures_stop(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.robot_fixtures_stop(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.robot_fixtures_stop(uuid) TO service_role;

-- ---------------------------------------------------------------- going on

-- Called by get_fixtures_check and by next_shadow's hand-back. It answers one of four states:
--   none      the run never stopped, so there is nothing to wait for;
--   wait      she has not finished her check and the wait has not run out;
--   go_on     the robot goes on now, from her check (kind checked, with her corrections) or from its own step
--             (kind unchecked, with none of them). The first such answer stamps the run;
--   closed    the bid went out while the robot waited, so the run can never seal blind.
-- Her corrections are her answers on the robot's own rows and the rows she says it missed. Nothing else of hers
-- is read: not her counts, not her prices, not her number.
CREATE OR REPLACE FUNCTION public.robot_fixtures_go_on(p_shell_bid_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_run public.twin_shadow_runs%ROWTYPE;
  v_sent timestamptz;
  v_pull public.bid_fixture_pulls%ROWTYPE;
  v_kind text;
  v_first boolean := false;
  v_check jsonb := NULL;
BEGIN
  SELECT r.* INTO v_run FROM public.twin_shadow_runs r
   WHERE r.shadow_bid_id = p_shell_bid_id AND r.status = 'open'
   ORDER BY r.created_at DESC LIMIT 1
   FOR UPDATE;
  IF NOT FOUND OR v_run.fixtures_sealed_at IS NULL THEN RETURN jsonb_build_object('state', 'none'); END IF;

  SELECT p.* INTO v_pull FROM public.bid_fixture_pulls p
   WHERE p.bid_id = v_run.reference_bid_id
   ORDER BY p.read_at DESC LIMIT 1;

  IF v_run.went_on_at IS NOT NULL THEN
    v_kind := v_run.went_on_kind;
  ELSE
    SELECT b.bid_date_sent INTO v_sent FROM public.bids b WHERE b.id = v_run.reference_bid_id;
    IF v_sent IS NOT NULL THEN RETURN jsonb_build_object('state', 'closed', 'why', 'sent'); END IF;
    IF v_pull.checked_at IS NOT NULL THEN
      v_kind := 'checked';
    ELSIF now() >= v_run.fixtures_wait_until THEN
      v_kind := 'unchecked';
    ELSE
      RETURN jsonb_build_object('state', 'wait', 'wait_until', v_run.fixtures_wait_until, 'check_opened', v_pull.check_opened_at IS NOT NULL);
    END IF;
    UPDATE public.twin_shadow_runs r SET went_on_at = now(), went_on_kind = v_kind WHERE r.id = v_run.id RETURNING r.* INTO v_run;
    v_first := true;
  END IF;

  IF v_kind = 'checked' THEN
    v_check := jsonb_build_object(
      'checked_at', v_pull.checked_at,
      'rows', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
                 'tag', x.tag,
                 'name', x.name,
                 'your_count', x.count,
                 'answer', x.check_answer,
                 'count', CASE x.check_answer WHEN 'set_aside' THEN NULL WHEN 'wrong_count' THEN x.check_count ELSE x.count END,
                 'set_aside_reason', CASE WHEN x.check_answer = 'set_aside' THEN x.set_aside_reason END
               ) ORDER BY x.sequence_order, x.tag)
          FROM public.bid_fixture_pull_rows x WHERE x.pull_id = v_pull.id), '[]'::jsonb),
      'missed', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('name', m.name, 'count', m.count) ORDER BY m.created_at)
          FROM public.bid_fixture_missed_rows m WHERE m.pull_id = v_pull.id), '[]'::jsonb)
    );
  END IF;

  RETURN jsonb_build_object('state', 'go_on', 'kind', v_kind, 'first', v_first, 'went_on_at', v_run.went_on_at, 'check', v_check);
END;
$$;
COMMENT ON FUNCTION public.robot_fixtures_go_on(uuid) IS
  'Punch list #468, step 4: whether a robot that stopped after its fixtures may go on. {state: none | wait | go_on | closed}. go_on carries kind checked with her corrections to the robot''s own rows and the rows it missed, or kind unchecked with none, and its first answer stamps the run. The robots'' verbs alone call it.';
REVOKE ALL ON FUNCTION public.robot_fixtures_go_on(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.robot_fixtures_go_on(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.robot_fixtures_go_on(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.robot_fixtures_go_on(uuid) TO service_role;

-- ---------------------------------------------------------------- the hold

-- NULL when the robot may measure, price and seal on this shell, else why not. Read by the verbs that do those.
--   fixtures_first  the bid is beside its estimator and the robot has written no fixtures yet;
--   waiting         the fixtures are sealed and the robot has not gone on.
CREATE OR REPLACE FUNCTION public.robot_run_hold(p_shell_bid_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_run public.twin_shadow_runs%ROWTYPE;
  v_estimator uuid;
  v_sent timestamptz;
BEGIN
  SELECT r.* INTO v_run FROM public.twin_shadow_runs r
   WHERE r.shadow_bid_id = p_shell_bid_id AND r.status = 'open'
   ORDER BY r.created_at DESC LIMIT 1;
  IF NOT FOUND OR v_run.went_on_at IS NOT NULL THEN RETURN NULL; END IF;
  IF v_run.fixtures_sealed_at IS NOT NULL THEN RETURN 'waiting'; END IF;
  IF v_run.reference_bid_id = v_run.shadow_bid_id THEN RETURN NULL; END IF;
  SELECT b.estimator_id, b.bid_date_sent INTO v_estimator, v_sent FROM public.bids b WHERE b.id = v_run.reference_bid_id;
  IF NOT FOUND OR v_sent IS NOT NULL THEN RETURN NULL; END IF;
  IF public.robots_beside_refusal(v_run.reference_bid_id, v_estimator) IS NOT NULL THEN RETURN NULL; END IF;
  -- A read written before this rule, by a run that was under way: nothing to stop on, so the run goes on as it was.
  IF EXISTS (SELECT 1 FROM public.bid_fixture_pulls p WHERE p.bid_id = v_run.reference_bid_id) THEN RETURN NULL; END IF;
  RETURN 'fixtures_first';
END;
$$;
COMMENT ON FUNCTION public.robot_run_hold(uuid) IS
  'Punch list #468, step 4: NULL when a robot may measure, price and seal on its shell. fixtures_first when the bid is beside its estimator and no fixtures are written; waiting when its fixtures are sealed and it has not gone on. The robots'' verbs alone call it.';
REVOKE ALL ON FUNCTION public.robot_run_hold(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.robot_run_hold(uuid) FROM anon;
REVOKE ALL ON FUNCTION public.robot_run_hold(uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.robot_run_hold(uuid) TO service_role;

-- ---------------------------------------------------------------- robot_progress, with the wait

DROP FUNCTION IF EXISTS public.robot_progress(uuid[]);

CREATE FUNCTION public.robot_progress(p_bid_ids uuid[])
RETURNS TABLE (
  bid_id uuid,
  shell_bid_id uuid,
  shell_bid_number text,
  run_status text,
  claimed_at timestamptz,
  plans_filed boolean,
  read_at timestamptz,
  counted_at timestamptz,
  priced_at timestamptz,
  locked_at timestamptz,
  scored_at timestamptz,
  questions_at timestamptz,
  heartbeat_at timestamptz,
  heartbeat_state text,
  heartbeat_stage text,
  heartbeat_progress jsonb,
  heartbeat_is_round boolean,
  key_label text,
  key_last_seen_at timestamptz,
  median_minutes numeric,
  fixtures_at timestamptz,
  fixtures_found integer,
  fixtures_sure integer,
  fixtures_taken integer,
  fixtures_set_aside integer,
  assisted_at timestamptz,
  fixtures_wait_until timestamptz,
  went_on_at timestamptz,
  went_on_kind text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid()
      AND u.role = ANY (ARRAY['dev'::public.user_role, 'master_technician'::public.user_role, 'assistant'::public.user_role, 'controller'::public.user_role, 'estimator'::public.user_role])
  ),
  med AS (
    SELECT CASE WHEN count(*) >= 10
      THEN percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (r.locked_at - r.created_at)) / 60.0)
      END AS minutes
    FROM public.twin_shadow_runs r
    WHERE r.locked_at IS NOT NULL AND r.locked_at > r.created_at AND r.locked_at - r.created_at < interval '12 hours'
  )
  SELECT
    r.reference_bid_id AS bid_id,
    r.shadow_bid_id AS shell_bid_id,
    sb.bid_number::text AS shell_bid_number,
    r.status AS run_status,
    r.created_at AS claimed_at,
    (sb.plans_link IS NOT NULL AND sb.plans_link <> '') AS plans_filed,
    sub.created_at AS read_at,
    au.created_at AS counted_at,
    cr.created_at AS priced_at,
    r.locked_at,
    r.scored_at,
    tq.created_at AS questions_at,
    hb.started_at AS heartbeat_at,
    hb.state AS heartbeat_state,
    hb.stage AS heartbeat_stage,
    hb.progress AS heartbeat_progress,
    COALESCE(hb.is_round, false) AS heartbeat_is_round,
    cred.label AS key_label,
    cred.last_seen_at AS key_last_seen_at,
    (SELECT minutes FROM med) AS median_minutes,
    fx.read_at AS fixtures_at,
    fx.found AS fixtures_found,
    fx.sure AS fixtures_sure,
    fx.taken AS fixtures_taken,
    fx.set_aside AS fixtures_set_aside,
    r.assisted_at,
    r.fixtures_wait_until,
    r.went_on_at,
    r.went_on_kind
  FROM public.twin_shadow_runs r
  JOIN public.bids sb ON sb.id = r.shadow_bid_id
  LEFT JOIN LATERAL (SELECT s.created_at FROM public.bids_plan_substrates s WHERE s.bid_id = sb.id ORDER BY s.created_at DESC LIMIT 1) sub ON true
  LEFT JOIN LATERAL (SELECT a.created_at FROM public.bid_audits a WHERE a.bid_id = sb.id ORDER BY a.created_at ASC LIMIT 1) au ON true
  LEFT JOIN LATERAL (SELECT min(c.created_at) AS created_at FROM public.bids_count_rows c WHERE c.bid_id = sb.id) cr ON true
  LEFT JOIN LATERAL (SELECT min(q.created_at) AS created_at FROM public.twin_questions q WHERE q.about_bid_id = sb.id) tq ON true
  LEFT JOIN LATERAL (
    SELECT t.started_at, t.state, t.stage, t.progress, t.is_round, t.credential_id
    FROM public.twin_runs t
    WHERE t.mission = 'heartbeat' AND t.bid_id = sb.id
    ORDER BY t.started_at DESC LIMIT 1
  ) hb ON true
  LEFT JOIN LATERAL (
    SELECT p.read_at,
      (SELECT count(*) FROM public.bid_fixture_pull_rows x WHERE x.pull_id = p.id)::integer AS found,
      (SELECT count(*) FROM public.bid_fixture_pull_rows x WHERE x.pull_id = p.id AND COALESCE(x.confidence, 1) >= 0.7 AND COALESCE(x.agreement, 'agree') = 'agree' AND x.scope_flag IS NULL)::integer AS sure,
      (SELECT count(*) FROM public.bid_fixture_pull_rows x WHERE x.pull_id = p.id AND x.taken_at IS NOT NULL AND x.count_row_id IS NOT NULL)::integer AS taken,
      (SELECT count(*) FROM public.bid_fixture_pull_rows x WHERE x.pull_id = p.id AND x.set_aside_at IS NOT NULL)::integer AS set_aside
    FROM public.bid_fixture_pulls p
    WHERE p.bid_id = r.reference_bid_id
    ORDER BY p.read_at DESC LIMIT 1
  ) fx ON true
  LEFT JOIN public.twin_credentials cred ON cred.id = hb.credential_id
  WHERE r.reference_bid_id = ANY (p_bid_ids)
    AND EXISTS (SELECT 1 FROM me)
  ORDER BY r.created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.robot_progress(uuid[]) FROM public;
GRANT EXECUTE ON FUNCTION public.robot_progress(uuid[]) TO authenticated, service_role;
