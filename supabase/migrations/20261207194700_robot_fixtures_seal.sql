SET lock_timeout = '3s';

-- v2.9500 — Robot fixtures: the read is closed until the window may open (punch list #468, step 2, the read rule;
-- to-dos/robots-bid-alongside/README.md).
--
-- The robot writes the fixtures it found onto the estimator's own bid (twin-mcp put_fixtures: bid_fixture_pulls and
-- bid_fixture_pull_rows), with its unit price on each row and their total on the read. The Counts tab opens them
-- only at the robot's seal, or by her check on a bid set Beside me. That rule was the page's alone: both tables are
-- read by whoever may price the bid, so the robot's counts, its prices and its total could be read straight from
-- the API while the robot was still working. A number seen first anchors the one that follows.
--
-- The rule here is the page's own, held by the tables. A read on a person's bid is closed to a signed-in caller
-- until one of these is true:
--   - the bid is sent (bids.bid_date_sent);
--   - she opened her check of it (bid_fixture_pulls.check_opened_at, 20261207192118);
--   - the robot's run is sealed (twin_shadow_runs.locked_at): the run that wrote the read, a run on the read's shell,
--     or the bid's newest run, which is the one the page reads its seal from;
--   - a row of it is already in her count or set aside, so nothing she has used is ever taken from her.
-- A dev reads every read. The service role, which the robots' verbs run under, is held by no row policy. A robot's
-- read on its own shell, a backtest, is not a person's bid and is left as it was.
--
-- Every reader, and why it reads as before:
--   - the fixtures window on Counts (useRobotFixtures) reads the read and its rows only once the page's gate is open:
--     at the seal, or after her check. Both are open here.
--   - the fixtures check on Counts (useRobotFixturesCheck) finds the read through robot_fixtures_check_pull, a
--     SECURITY DEFINER function, and reads rows only after check_opened_at is set.
--   - History's undo (BID_UNDO_UNSEEN_TABLES) reads rows by count_row_id, which only a row in her count has.
--   - robot_progress, list_shadow_runs, score_locked_shadows, the window's doors and the two copy followers are
--     SECURITY DEFINER and read past row policies.
--   - twin-mcp reads and writes under the service role.
--   - the dev seat reads as a dev; its View as reads as the sample person, and is held as that person is.
--
-- No table is made and no column. One read function and one restrictive SELECT policy on each of two tables.
-- To undo: drop the two policies named robot_fixtures_seal, then the function.

-- The reads the caller may not read yet, as one array a statement works out once. plpgsql, so a connection keeps
-- the plan of the read and does not plan it again on every request.
CREATE OR REPLACE FUNCTION public.sealed_robot_fixture_pull_ids()
RETURNS uuid[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- A dev reads every read. No caller at all is the service role, which no row policy holds.
  IF v_uid IS NULL OR public.is_dev() THEN
    RETURN '{}'::uuid[];
  END IF;
  RETURN COALESCE(
    (
      SELECT array_agg(p.id)
      FROM public.bid_fixture_pulls p
      JOIN public.bids b ON b.id = p.bid_id
      WHERE b.bid_date_sent IS NULL
        -- A read on the robot's own shell is a backtest, not a person's bid.
        AND p.shell_bid_id IS DISTINCT FROM p.bid_id
        -- Her check opens it, before the seal, on a bid set Beside me.
        AND p.check_opened_at IS NULL
        -- The robot's seal: the run that wrote the read, or a run on the read's shell.
        AND NOT EXISTS (
          SELECT 1
          FROM public.twin_shadow_runs r
          WHERE r.locked_at IS NOT NULL
            AND (r.id = p.shadow_run_id OR r.shadow_bid_id = p.shell_bid_id)
        )
        -- And the bid's newest run, the one the page reads its seal from (robot_progress, newest first).
        AND NOT COALESCE(
          (
            SELECT n.locked_at IS NOT NULL
            FROM public.twin_shadow_runs n
            WHERE n.reference_bid_id = p.bid_id
            ORDER BY n.created_at DESC
            LIMIT 1
          ),
          false
        )
        -- A row in her count or set aside: she has used this read, and it stays hers to see.
        AND NOT EXISTS (
          SELECT 1
          FROM public.bid_fixture_pull_rows x
          WHERE x.pull_id = p.id
            AND (x.taken_at IS NOT NULL OR x.set_aside_at IS NOT NULL)
        )
    ),
    '{}'::uuid[]
  );
END
$$;

COMMENT ON FUNCTION public.sealed_robot_fixture_pull_ids() IS
  'Punch list #468, step 2: the robots'' reads of fixtures on a person''s bid that the caller may not read yet. A read is closed while its bid is not sent, her check of it is not opened, no run of it is sealed and no row of it is in her count or set aside. Empty for a dev and for the service role. The restrictive policy robot_fixtures_seal on bid_fixture_pulls and bid_fixture_pull_rows reads it.';

REVOKE ALL ON FUNCTION public.sealed_robot_fixture_pull_ids() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sealed_robot_fixture_pull_ids() FROM anon;
GRANT EXECUTE ON FUNCTION public.sealed_robot_fixture_pull_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sealed_robot_fixture_pull_ids() TO service_role;

-- The array is read in a subquery of its own, so a statement works it out once and not once a row. The COALESCE
-- means a missing answer hides nothing: a row is held back only when its read is named in the array.

DROP POLICY IF EXISTS robot_fixtures_seal ON public.bid_fixture_pulls;
CREATE POLICY robot_fixtures_seal ON public.bid_fixture_pulls
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (NOT (id = ANY (COALESCE((SELECT public.sealed_robot_fixture_pull_ids()), '{}'::uuid[]))));

DROP POLICY IF EXISTS robot_fixtures_seal ON public.bid_fixture_pull_rows;
CREATE POLICY robot_fixtures_seal ON public.bid_fixture_pull_rows
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (NOT (pull_id = ANY (COALESCE((SELECT public.sealed_robot_fixture_pull_ids()), '{}'::uuid[]))));
