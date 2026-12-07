SET lock_timeout = '3s';

-- v2.9491 — Robot fixtures: the check (punch list #468, step 2, to-dos/robots-bid-alongside/README.md). On a bid
-- set Beside me the estimator sees the robot's fixtures by checking them: every row gets an answer, Right, Wrong
-- count with the right one, or Set aside with its reason, and a row the robot missed is added. This is the ground
-- under that window, before its client. The robot is not changed: it still runs to its seal.
--
--  - bid_fixture_pulls.check_opened_at / check_opened_by / checked_at: when she pressed Check the robot's fixtures,
--    who did, and when the last row got its answer.
--  - bid_fixture_pull_rows.check_answer / check_count / check_answered_at / check_answered_by: her answer on a row.
--    The robot's own count, name and price are never written by an answer, so the step's score is of the read as it
--    stood before she looked.
--  - bid_fixture_missed_rows: a fixture she says the robot missed. A fact about the read, kept apart from the
--    robot's rows. It writes nothing on her count.
--  - robots_beside_refusal(bid, user): the one server rule of who may check, in words. The bid is Beside me and not
--    left to a person, the caller is not a robot and not switched off, and the bid is a ZZ bid until app_settings
--    robots_beside_v1 says live bids too. The screens read the same row; this is the fence.
--  - open_robot_fixtures_check / answer_robot_fixture / add_robot_fixture_missed / remove_robot_fixture_missed: the
--    window's four doors, SECURITY DEFINER behind robot_fixture_gate (the caller can price the bid, and the bid is
--    not sent). Opening the check stamps the run assisted, as taking a fixture always has: she has seen them.
--  - robot_fixtures_check_pull(bid): the bid's newest read as its id and the check's two stamps, and nothing else.
--    The page finds the read here and not in the table, so a rule that closes the table before the check, the
--    card's next migration, leaves the press its read.
--  - take_robot_fixtures lands her count on a row she answered Wrong count (robot_fixture_her_count), and
--    untake_robot_fixture_rows measures "she changed it since" against that same count. Each is otherwise its
--    function of 20261030230000 and 20261031180000 word for word.
--
-- Locks: three nullable columns on bid_fixture_pulls and four on bid_fixture_pull_rows, no default and no rewrite;
-- the two user references take a brief lock on users, which the timeout above bounds. One small new table.

-- ---------------------------------------------------------------- the columns

ALTER TABLE public.bid_fixture_pulls
  ADD COLUMN IF NOT EXISTS check_opened_at timestamptz,
  ADD COLUMN IF NOT EXISTS check_opened_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS checked_at timestamptz;
COMMENT ON COLUMN public.bid_fixture_pulls.check_opened_at IS
  'v2.9491 (punch list #468, step 2): when the estimator pressed Check the robot''s fixtures on a bid set Beside me. From then the read is the step''s record: put_fixtures keeps it, and the run is assisted.';
COMMENT ON COLUMN public.bid_fixture_pulls.checked_at IS
  'v2.9491: when the last row of the read got its answer. The fixtures window opens to her from then.';

ALTER TABLE public.bid_fixture_pull_rows
  ADD COLUMN IF NOT EXISTS check_answer text
    CONSTRAINT bid_fixture_pull_rows_check_answer_known CHECK (check_answer IS NULL OR check_answer IN ('right', 'wrong_count', 'set_aside')),
  ADD COLUMN IF NOT EXISTS check_count numeric(12,2)
    CONSTRAINT bid_fixture_pull_rows_check_count_non_negative CHECK (check_count IS NULL OR check_count >= 0),
  ADD COLUMN IF NOT EXISTS check_answered_at timestamptz,
  ADD COLUMN IF NOT EXISTS check_answered_by uuid REFERENCES public.users(id) ON DELETE SET NULL;
COMMENT ON COLUMN public.bid_fixture_pull_rows.check_answer IS
  'v2.9491 (punch list #468, step 2): her answer on the row at the check: right, wrong_count (check_count holds the right one) or set_aside (set_aside_reason holds why). The robot''s count stays as it wrote it.';
COMMENT ON COLUMN public.bid_fixture_pull_rows.check_count IS
  'v2.9491: the right count she typed on a row answered wrong_count. take_robot_fixtures lands this number, not the robot''s.';

-- ---------------------------------------------------------------- a row the robot missed

CREATE TABLE IF NOT EXISTS public.bid_fixture_missed_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pull_id uuid NOT NULL REFERENCES public.bid_fixture_pulls(id) ON DELETE CASCADE,
  bid_id uuid NOT NULL REFERENCES public.bids(id) ON DELETE CASCADE,
  name text NOT NULL CONSTRAINT bid_fixture_missed_rows_name_length CHECK (length(btrim(name)) BETWEEN 1 AND 300),
  count numeric(12,2) NOT NULL DEFAULT 1 CONSTRAINT bid_fixture_missed_rows_count_non_negative CHECK (count >= 0),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.bid_fixture_missed_rows IS
  'Robot fixtures, the check (v2.9491, punch list #468, step 2): a fixture the estimator says the robot missed on a read, by name and count. Kept apart from bid_fixture_pull_rows so the robot''s read stays as it stood, and it writes nothing on her count. Read under can_access_bid_for_pricing(bid_id); written by add_robot_fixture_missed and remove_robot_fixture_missed only.';
CREATE INDEX IF NOT EXISTS bid_fixture_missed_rows_pull ON public.bid_fixture_missed_rows (pull_id, created_at);
CREATE INDEX IF NOT EXISTS bid_fixture_missed_rows_bid ON public.bid_fixture_missed_rows (bid_id);

ALTER TABLE public.bid_fixture_missed_rows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bid_fixture_missed_rows_select ON public.bid_fixture_missed_rows;
CREATE POLICY bid_fixture_missed_rows_select ON public.bid_fixture_missed_rows
  FOR SELECT TO authenticated USING (public.can_access_bid_for_pricing(bid_id));
REVOKE ALL ON TABLE public.bid_fixture_missed_rows FROM anon;
REVOKE ALL ON TABLE public.bid_fixture_missed_rows FROM authenticated;
GRANT SELECT ON TABLE public.bid_fixture_missed_rows TO authenticated;
GRANT ALL ON TABLE public.bid_fixture_missed_rows TO service_role;

-- ---------------------------------------------------------------- who may check, in words

-- NULL when this caller may check this bid's fixtures, else the reason. Internal: the doors below call it.
CREATE OR REPLACE FUNCTION public.robots_beside_refusal(p_bid_id uuid, p_user uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_way text;
  v_out boolean;
  v_name text;
  v_raw text;
  v_set jsonb := '{}'::jsonb;
BEGIN
  SELECT b.robot_way, b.robot_opt_out, b.project_name INTO v_way, v_out, v_name FROM public.bids b WHERE b.id = p_bid_id;
  IF NOT FOUND THEN RETURN 'No such bid.'; END IF;
  IF COALESCE(v_out, false) THEN RETURN 'This bid is left to you, so no robot is on it.'; END IF;
  IF v_way IS DISTINCT FROM 'beside' THEN RETURN 'This bid is set Blind. Set it Beside me to check the robot''s fixtures.'; END IF;
  IF EXISTS (SELECT 1 FROM public.users u WHERE u.id = p_user AND u.is_digital_twin) THEN RETURN 'A robot does not check a robot.'; END IF;
  SELECT s.value_text INTO v_raw FROM public.app_settings s WHERE s.key = 'robots_beside_v1';
  BEGIN
    v_set := COALESCE(NULLIF(btrim(COALESCE(v_raw, '')), '')::jsonb, '{}'::jsonb);
  EXCEPTION WHEN others THEN
    v_set := '{}'::jsonb;
  END;
  IF jsonb_typeof(v_set) IS DISTINCT FROM 'object' THEN v_set := '{}'::jsonb; END IF;
  IF jsonb_typeof(v_set->'off') = 'array' AND (v_set->'off') ? p_user::text THEN RETURN 'Beside me is switched off for you.'; END IF;
  IF (v_set->'liveBids') IS DISTINCT FROM 'true'::jsonb AND COALESCE(v_name, '') !~* '^\s*zz\y' THEN
    RETURN 'Beside me is for ZZ test bids only, for now.';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.robots_beside_refusal(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.robots_beside_refusal(uuid, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.robots_beside_refusal(uuid, uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.robots_beside_refusal(uuid, uuid) TO service_role;

-- The count that lands on her bid for a robot's row: her right count where she answered Wrong count, else the robot's.
CREATE OR REPLACE FUNCTION public.robot_fixture_her_count(p_row public.bid_fixture_pull_rows)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE WHEN p_row.check_answer = 'wrong_count' AND p_row.check_count IS NOT NULL THEN p_row.check_count ELSE p_row.count END
$$;
REVOKE ALL ON FUNCTION public.robot_fixture_her_count(public.bid_fixture_pull_rows) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.robot_fixture_her_count(public.bid_fixture_pull_rows) FROM anon;
REVOKE ALL ON FUNCTION public.robot_fixture_her_count(public.bid_fixture_pull_rows) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.robot_fixture_her_count(public.bid_fixture_pull_rows) TO service_role;

-- ---------------------------------------------------------------- the read under the check

-- The bid's newest read by the robot: its id, when it was read and the check's two stamps. No count, no name, no
-- price and no total. Answers nothing to a caller who cannot price the bid.
CREATE OR REPLACE FUNCTION public.robot_fixtures_check_pull(p_bid_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pull public.bid_fixture_pulls;
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_access_bid_for_pricing(p_bid_id) THEN
    RETURN NULL;
  END IF;
  SELECT p.* INTO v_pull FROM public.bid_fixture_pulls p WHERE p.bid_id = p_bid_id ORDER BY p.read_at DESC LIMIT 1;
  IF v_pull.id IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object('id', v_pull.id, 'read_at', v_pull.read_at, 'check_opened_at', v_pull.check_opened_at, 'checked_at', v_pull.checked_at);
END;
$$;
COMMENT ON FUNCTION public.robot_fixtures_check_pull(uuid) IS
  'Punch list #468, step 2: the bid''s newest robot read as {id, read_at, check_opened_at, checked_at}, for the fixtures check on Counts. Null for a caller who cannot price the bid, and for a bid with no read.';
REVOKE ALL ON FUNCTION public.robot_fixtures_check_pull(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.robot_fixtures_check_pull(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.robot_fixtures_check_pull(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.robot_fixtures_check_pull(uuid) TO service_role;

-- ---------------------------------------------------------------- the four doors

-- Check the robot's fixtures: the press that opens the rows to her. The first press stamps the read, stamps the
-- run assisted and leaves a ledger line. A later press changes nothing.
CREATE OR REPLACE FUNCTION public.open_robot_fixtures_check(p_pull_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_pull public.bid_fixture_pulls;
  v_why text;
  v_rows integer;
  v_stamped integer;
BEGIN
  SELECT p.* INTO v_pull FROM public.bid_fixture_pulls p WHERE p.id = p_pull_id;
  PERFORM public.robot_fixture_gate(v_pull.bid_id, 'open_robot_fixtures_check');
  IF EXISTS (SELECT 1 FROM public.bid_fixture_pulls n WHERE n.bid_id = v_pull.bid_id AND n.read_at > v_pull.read_at) THEN
    RAISE EXCEPTION 'The robot has read the set again. Check its newest read.';
  END IF;
  v_why := public.robots_beside_refusal(v_pull.bid_id, v_user);
  IF v_why IS NOT NULL THEN RAISE EXCEPTION '%', v_why; END IF;
  SELECT count(*) INTO v_rows FROM public.bid_fixture_pull_rows pr WHERE pr.pull_id = p_pull_id;
  UPDATE public.bid_fixture_pulls p
     SET check_opened_at = now(), check_opened_by = v_user,
         checked_at = CASE WHEN v_rows = 0 THEN now() ELSE p.checked_at END
   WHERE p.id = p_pull_id AND p.check_opened_at IS NULL;
  GET DIAGNOSTICS v_stamped = ROW_COUNT;
  IF v_stamped > 0 THEN
    UPDATE public.twin_shadow_runs r
       SET assisted_at = COALESCE(r.assisted_at, now()), assist_kind = COALESCE(r.assist_kind, 'fixtures')
     WHERE r.reference_bid_id = v_pull.bid_id AND r.status <> 'void';
    INSERT INTO public.bids_submission_entries (bid_id, notes, created_by)
    VALUES (v_pull.bid_id, '[robot fixtures] check opened on ' || v_rows || ' via open_robot_fixtures_check. The run is assisted from here.', v_user);
  END IF;
  SELECT p.* INTO v_pull FROM public.bid_fixture_pulls p WHERE p.id = p_pull_id;
  RETURN jsonb_build_object('pull_id', p_pull_id, 'rows', v_rows, 'check_opened_at', v_pull.check_opened_at, 'checked_at', v_pull.checked_at, 'first', v_stamped > 0);
END;
$$;
REVOKE ALL ON FUNCTION public.open_robot_fixtures_check(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.open_robot_fixtures_check(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.open_robot_fixtures_check(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_robot_fixtures_check(uuid) TO service_role;

-- One row's answer. Right; Wrong count with the right one; Set aside with its reason, which sets the row aside as
-- the window's own press does. An answer may change until the fixture is in her count. The robot's count, name
-- and price are never written here. The last answer stamps the read checked and leaves the step's line.
CREATE OR REPLACE FUNCTION public.answer_robot_fixture(p_row_id uuid, p_answer text, p_count numeric DEFAULT NULL, p_reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_row public.bid_fixture_pull_rows;
  v_pull public.bid_fixture_pulls;
  v_reason text := NULLIF(btrim(COALESCE(p_reason, '')), '');
  v_why text;
  v_rows integer;
  v_right integer;
  v_fixed integer;
  v_aside integer;
  v_checked_now integer := 0;
BEGIN
  SELECT pr.* INTO v_row FROM public.bid_fixture_pull_rows pr WHERE pr.id = p_row_id;
  PERFORM public.robot_fixture_gate(v_row.bid_id, 'answer_robot_fixture');
  SELECT p.* INTO v_pull FROM public.bid_fixture_pulls p WHERE p.id = v_row.pull_id;
  IF v_pull.check_opened_at IS NULL THEN RAISE EXCEPTION 'Press Check the robot''s fixtures first.'; END IF;
  v_why := public.robots_beside_refusal(v_row.bid_id, v_user);
  IF v_why IS NOT NULL THEN RAISE EXCEPTION '%', v_why; END IF;
  IF p_answer IS NULL OR p_answer NOT IN ('right', 'wrong_count', 'set_aside') THEN
    RAISE EXCEPTION 'answer_robot_fixture: the answer is right, wrong_count or set_aside';
  END IF;
  IF v_row.taken_at IS NOT NULL AND v_row.count_row_id IS NOT NULL THEN
    RAISE EXCEPTION 'That fixture is in your count already, so its answer stands.';
  END IF;
  IF p_answer = 'wrong_count' THEN
    IF p_count IS NULL OR p_count < 0 THEN RAISE EXCEPTION 'Type the right count.'; END IF;
    IF round(p_count, 2) = v_row.count THEN RAISE EXCEPTION 'That is the robot''s count. Press Right.'; END IF;
  END IF;
  IF p_answer = 'set_aside' AND (v_reason IS NULL OR v_reason NOT IN ('by_others', 'existing', 'alternate', 'not_sure', 'other')) THEN
    RAISE EXCEPTION 'Pick the reason it is set aside.';
  END IF;
  UPDATE public.bid_fixture_pull_rows pr
     SET check_answer = p_answer,
         check_count = CASE WHEN p_answer = 'wrong_count' THEN round(p_count, 2) ELSE NULL END,
         check_answered_at = now(),
         check_answered_by = v_user,
         set_aside_at = CASE WHEN p_answer = 'set_aside' THEN COALESCE(pr.set_aside_at, now()) ELSE NULL END,
         set_aside_by = CASE WHEN p_answer = 'set_aside' THEN COALESCE(pr.set_aside_by, v_user) ELSE NULL END,
         set_aside_reason = CASE WHEN p_answer = 'set_aside' THEN v_reason ELSE NULL END
   WHERE pr.id = p_row_id;
  SELECT count(*), count(*) FILTER (WHERE pr.check_answer = 'right'), count(*) FILTER (WHERE pr.check_answer = 'wrong_count'),
         count(*) FILTER (WHERE pr.check_answer = 'set_aside')
    INTO v_rows, v_right, v_fixed, v_aside
    FROM public.bid_fixture_pull_rows pr WHERE pr.pull_id = v_row.pull_id;
  IF v_right + v_fixed + v_aside = v_rows THEN
    UPDATE public.bid_fixture_pulls p SET checked_at = now() WHERE p.id = v_row.pull_id AND p.checked_at IS NULL;
    GET DIAGNOSTICS v_checked_now = ROW_COUNT;
    IF v_checked_now > 0 THEN
      INSERT INTO public.bids_submission_entries (bid_id, notes, created_by)
      VALUES (v_row.bid_id,
              '[robot fixtures] checked ' || v_rows || ': ' || v_right || ' right, ' || v_fixed || ' fixed, ' || v_aside
              || ' set aside. The robot had ' || round(100.0 * v_right / GREATEST(v_rows, 1)) || '% right as sealed, via answer_robot_fixture.',
              v_user);
    END IF;
  END IF;
  RETURN jsonb_build_object('rows', v_rows, 'right', v_right, 'fixed', v_fixed, 'set_aside', v_aside,
                            'answered', v_right + v_fixed + v_aside, 'checked', v_right + v_fixed + v_aside = v_rows);
END;
$$;
REVOKE ALL ON FUNCTION public.answer_robot_fixture(uuid, text, numeric, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.answer_robot_fixture(uuid, text, numeric, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.answer_robot_fixture(uuid, text, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.answer_robot_fixture(uuid, text, numeric, text) TO service_role;

-- A fixture the robot missed, by name and count. Recorded against the read; her own count is hers to type.
CREATE OR REPLACE FUNCTION public.add_robot_fixture_missed(p_pull_id uuid, p_name text, p_count numeric DEFAULT 1)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_pull public.bid_fixture_pulls;
  v_name text := btrim(COALESCE(p_name, ''));
  v_why text;
  v_id uuid;
BEGIN
  SELECT p.* INTO v_pull FROM public.bid_fixture_pulls p WHERE p.id = p_pull_id;
  PERFORM public.robot_fixture_gate(v_pull.bid_id, 'add_robot_fixture_missed');
  IF v_pull.check_opened_at IS NULL THEN RAISE EXCEPTION 'Press Check the robot''s fixtures first.'; END IF;
  v_why := public.robots_beside_refusal(v_pull.bid_id, v_user);
  IF v_why IS NOT NULL THEN RAISE EXCEPTION '%', v_why; END IF;
  IF length(v_name) < 1 OR length(v_name) > 300 THEN RAISE EXCEPTION 'Name the fixture the robot missed.'; END IF;
  IF p_count IS NULL OR p_count < 0 THEN RAISE EXCEPTION 'Type how many the robot missed.'; END IF;
  INSERT INTO public.bid_fixture_missed_rows (pull_id, bid_id, name, count, created_by)
  VALUES (p_pull_id, v_pull.bid_id, v_name, round(p_count, 2), v_user)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.add_robot_fixture_missed(uuid, text, numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.add_robot_fixture_missed(uuid, text, numeric) FROM anon;
GRANT EXECUTE ON FUNCTION public.add_robot_fixture_missed(uuid, text, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_robot_fixture_missed(uuid, text, numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.remove_robot_fixture_missed(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bid_id uuid;
BEGIN
  SELECT m.bid_id INTO v_bid_id FROM public.bid_fixture_missed_rows m WHERE m.id = p_id;
  PERFORM public.robot_fixture_gate(v_bid_id, 'remove_robot_fixture_missed');
  DELETE FROM public.bid_fixture_missed_rows m WHERE m.id = p_id;
END;
$$;
REVOKE ALL ON FUNCTION public.remove_robot_fixture_missed(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_robot_fixture_missed(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.remove_robot_fixture_missed(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_robot_fixture_missed(uuid) TO service_role;

-- ---------------------------------------------------------------- take and undo: her count on a row answered Wrong count

-- The function of 20261030230000 with one change: the count that lands is robot_fixture_her_count(row), on a row
-- added and on a row of hers updated. A row with no answer lands the robot's count, as before.
CREATE OR REPLACE FUNCTION public.take_robot_fixtures(p_row_ids uuid[], p_bid_version_id uuid DEFAULT NULL, p_updates jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_bid_id uuid;
  v_pull_id uuid;
  v_source_id uuid;
  v_price_version uuid;
  v_all uuid[];
  v_upd jsonb;
  v_row public.bid_fixture_pull_rows;
  v_her uuid;
  v_prior numeric;
  v_her_version uuid;
  v_as text;
  v_added integer := 0;
  v_updated integer := 0;
  v_book integer := 0;
  v_robot integer := 0;
  v_unpriced integer := 0;
  v_found integer;
  v_cnt numeric;
BEGIN
  v_all := COALESCE(p_row_ids, ARRAY[]::uuid[])
        || COALESCE((SELECT array_agg((u->>'row_id')::uuid) FROM jsonb_array_elements(COALESCE(p_updates, '[]'::jsonb)) u), ARRAY[]::uuid[]);
  IF cardinality(v_all) = 0 THEN RAISE EXCEPTION 'take_robot_fixtures: nothing ticked'; END IF;
  SELECT p.bid_id, p.id INTO v_bid_id, v_pull_id
    FROM public.bid_fixture_pull_rows pr JOIN public.bid_fixture_pulls p ON p.id = pr.pull_id
   WHERE pr.id = v_all[1];
  PERFORM public.robot_fixture_gate(v_bid_id, 'take_robot_fixtures');
  IF EXISTS (SELECT 1 FROM public.bid_fixture_pull_rows pr WHERE pr.id = ANY (v_all) AND pr.pull_id <> v_pull_id) THEN
    RAISE EXCEPTION 'take_robot_fixtures: rows from more than one read';
  END IF;
  IF p_bid_version_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.bid_versions v WHERE v.id = p_bid_version_id AND v.bid_id = v_bid_id) THEN
    RAISE EXCEPTION 'take_robot_fixtures: that version is not this bid''s';
  END IF;
  SELECT b.selected_price_book_version_id INTO v_price_version FROM public.bids b WHERE b.id = v_bid_id;
  v_source_id := public.robot_fixture_source(v_bid_id, v_pull_id, v_user);

  FOR v_row IN
    SELECT pr.* FROM public.bid_fixture_pull_rows pr
     WHERE pr.id = ANY (COALESCE(p_row_ids, ARRAY[]::uuid[])) AND (pr.taken_at IS NULL OR pr.count_row_id IS NULL)
     ORDER BY pr.sequence_order
  LOOP
    v_as := public.robot_fixture_land_row(v_row.id, p_bid_version_id, v_source_id, v_price_version, public.robot_fixture_her_count(v_row), v_user);
    v_added := v_added + 1;
    IF v_as = 'her_book' THEN v_book := v_book + 1;
    ELSIF v_as = 'robot' THEN v_robot := v_robot + 1;
    ELSE v_unpriced := v_unpriced + 1;
    END IF;
  END LOOP;

  FOR v_upd IN SELECT u FROM jsonb_array_elements(COALESCE(p_updates, '[]'::jsonb)) u LOOP
    SELECT pr.* INTO v_row FROM public.bid_fixture_pull_rows pr WHERE pr.id = (v_upd->>'row_id')::uuid AND (pr.taken_at IS NULL OR pr.count_row_id IS NULL);
    IF v_row.id IS NULL THEN CONTINUE; END IF;
    v_cnt := public.robot_fixture_her_count(v_row);
    v_her := (v_upd->>'count_row_id')::uuid;
    SELECT c.count, c.bid_version_id INTO v_prior, v_her_version FROM public.bids_count_rows c WHERE c.id = v_her AND c.bid_id = v_bid_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'take_robot_fixtures: the row to update is not on this bid'; END IF;
    UPDATE public.bids_count_rows c
       SET count = v_cnt,
           plan_tag = COALESCE(c.plan_tag, v_row.tag),
           source_shares = COALESCE(c.source_shares, '{}'::jsonb) || jsonb_build_object(v_source_id::text, v_cnt)
     WHERE c.id = v_her;
    UPDATE public.bid_fixture_pull_rows
       SET taken_at = now(), taken_by = v_user, taken_as = 'updated', taken_version_id = v_her_version,
           prior_count = v_prior, taken_count = NULL, count_row_id = v_her, priced_as = 'her_book', custom_price_id = NULL,
           set_aside_at = NULL, set_aside_by = NULL, set_aside_reason = NULL
     WHERE id = v_row.id;
    v_updated := v_updated + 1;
  END LOOP;

  IF v_added + v_updated > 0 THEN
    UPDATE public.twin_shadow_runs r
       SET assisted_at = COALESCE(r.assisted_at, now()), assist_kind = COALESCE(r.assist_kind, 'fixtures')
     WHERE r.reference_bid_id = v_bid_id AND r.status <> 'void';
    SELECT count(*) INTO v_found FROM public.bid_fixture_pull_rows WHERE pull_id = v_pull_id;
    INSERT INTO public.bids_submission_entries (bid_id, notes, created_by)
    VALUES (v_bid_id,
            '[robot fixtures] took ' || (v_added + v_updated) || ' of ' || v_found || ' (' || v_added || ' added, ' || v_updated
            || ' updated; ' || v_book || ' priced by the book, ' || v_robot || ' at the robot''s price, ' || v_unpriced
            || ' unpriced) via take_robot_fixtures.',
            v_user);
  END IF;
  RETURN jsonb_build_object('added', v_added, 'updated', v_updated, 'priced_by_book', v_book, 'priced_by_robot', v_robot,
                            'unpriced', v_unpriced, 'source_id', v_source_id, 'pull_id', v_pull_id);
END;
$$;
REVOKE ALL ON FUNCTION public.take_robot_fixtures(uuid[], uuid, jsonb) FROM public;
GRANT EXECUTE ON FUNCTION public.take_robot_fixtures(uuid[], uuid, jsonb) TO authenticated, service_role;

-- The Undo of 20261031180000 with one change: a row it added is hers to keep when its count is no longer the count
-- that landed, which is robot_fixture_her_count(row), so a row landed at her right count is not kept as edited.
CREATE OR REPLACE FUNCTION public.untake_robot_fixture_rows(p_pull_id uuid, p_row_ids uuid[] DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_bid_id uuid;
  v_source_id uuid;
  v_row public.bid_fixture_pull_rows;
  v_cnt numeric;
  v_removed integer := 0;
  v_restored integer := 0;
  v_kept integer := 0;
BEGIN
  SELECT p.bid_id INTO v_bid_id FROM public.bid_fixture_pulls p WHERE p.id = p_pull_id;
  PERFORM public.robot_fixture_gate(v_bid_id, 'untake_robot_fixture_rows');
  SELECT s.id INTO v_source_id FROM public.bid_count_sources s WHERE s.bid_id = v_bid_id AND s.source_kind = 'robot' LIMIT 1;
  FOR v_row IN
    SELECT pr.* FROM public.bid_fixture_pull_rows pr
     WHERE pr.pull_id = p_pull_id AND pr.taken_at IS NOT NULL AND (p_row_ids IS NULL OR pr.id = ANY (p_row_ids))
     ORDER BY pr.sequence_order
  LOOP
    SELECT c.count INTO v_cnt FROM public.bids_count_rows c WHERE c.id = v_row.count_row_id;
    IF v_row.taken_as = 'added' AND v_cnt IS NOT NULL AND v_cnt <> public.robot_fixture_her_count(v_row) THEN
      v_kept := v_kept + 1;
      CONTINUE; -- she changed it: it is hers now, share and all
    END IF;
    IF v_row.taken_as = 'updated' AND v_cnt IS NOT NULL THEN
      UPDATE public.bids_count_rows c
         SET count = COALESCE(v_row.prior_count, c.count),
             source_shares = CASE WHEN v_source_id IS NULL THEN c.source_shares
                                  ELSE NULLIF(COALESCE(c.source_shares, '{}'::jsonb) - v_source_id::text, '{}'::jsonb) END
       WHERE c.id = v_row.count_row_id;
      v_restored := v_restored + 1;
    END IF;
    UPDATE public.bid_fixture_pull_rows
       SET taken_at = NULL, taken_by = NULL, taken_as = NULL, taken_version_id = NULL, prior_count = NULL, taken_count = NULL,
           count_row_id = NULL, priced_as = NULL, custom_price_id = NULL
     WHERE id = v_row.id;
    -- The pull row let go first (see set_aside_robot_fixtures); the untouched row it added goes now.
    IF v_row.taken_as = 'added' AND v_cnt IS NOT NULL THEN
      DELETE FROM public.bids_count_rows WHERE id = v_row.count_row_id;
      v_removed := v_removed + 1;
    END IF;
  END LOOP;
  IF v_source_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.bids_count_rows c WHERE c.bid_id = v_bid_id AND c.source_shares ? v_source_id::text) THEN
    DELETE FROM public.bid_count_sources WHERE id = v_source_id;
  END IF;
  INSERT INTO public.bids_submission_entries (bid_id, notes, created_by)
  VALUES (v_bid_id, '[robot fixtures] undo: ' || v_removed || ' rows removed, ' || v_restored || ' put back to her number, ' || v_kept
                    || ' kept (edited since) via untake_robot_fixture_rows. The run stays assisted: she saw them.', v_user);
  RETURN jsonb_build_object('removed', v_removed, 'restored', v_restored, 'kept', v_kept);
END;
$$;
REVOKE ALL ON FUNCTION public.untake_robot_fixture_rows(uuid, uuid[]) FROM public;
GRANT EXECUTE ON FUNCTION public.untake_robot_fixture_rows(uuid, uuid[]) TO authenticated, service_role;

-- The four fences every CREATE TABLE migration closes with (CLAUDE.md → DB migrations).
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
