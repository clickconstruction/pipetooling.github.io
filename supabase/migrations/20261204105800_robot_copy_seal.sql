SET lock_timeout = '3s';

-- Punch list #468, step 1: a robot's own copy of a bid is closed while the estimator's bid has not gone out.
--
-- The blind rule says a person may not read the robot's number before their own is sent, since a number seen first
-- anchors the one that follows. Until now only the screens held that rule (the Audits tab's lock row, the Robot
-- Board, list_shadow_runs holding the money back). The tables did not: any of the six bid roles read a copy's count
-- rows, its prices and its notes, the lock note with the number in it, straight from the API.
--
-- The rule here is the Audits tab's own: a copy is sealed while the bid it was copied from has no bid_date_sent.
-- It opens by itself the moment that bid is sent, so the audit, the envelope window and the Robot Board's diff read
-- a copy exactly as they did. A dev reads every copy. A robot reads its own.
--
-- No table is made. One read function, and one restrictive SELECT policy on each of three tables. To undo: drop the
-- three policies named robot_copy_seal, then the function.

-- The copies the caller may not read yet, as one array a statement works out once. plpgsql, so a connection keeps
-- the plan of the read and does not plan it again on every request.
CREATE OR REPLACE FUNCTION public.sealed_robot_copy_ids()
RETURNS uuid[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_twin boolean;
BEGIN
  -- A dev reads every copy. No caller at all is the service role, which no row policy holds.
  IF v_uid IS NULL OR public.is_dev() THEN
    RETURN '{}'::uuid[];
  END IF;
  v_twin := public.is_digital_twin();
  RETURN COALESCE(
    (
      SELECT array_agg(DISTINCT c.id)
      FROM (
        -- A copy names the bid it was made from.
        SELECT b.id AS copy_id, b.twin_source_bid_id AS source_id
        FROM public.bids b
        WHERE b.twin_source_bid_id IS NOT NULL
        UNION
        -- A run names both, for a copy made before the stamp was kept.
        SELECT r.shadow_bid_id, r.reference_bid_id
        FROM public.twin_shadow_runs r
      ) p
      JOIN public.bids c ON c.id = p.copy_id
      JOIN public.bids src ON src.id = p.source_id
      WHERE src.bid_date_sent IS NULL
        -- The robot whose copy it is, by the same two columns the write fence reads.
        AND NOT (v_twin AND (c.created_by = v_uid OR c.estimator_id = v_uid))
    ),
    '{}'::uuid[]
  );
END
$$;

COMMENT ON FUNCTION public.sealed_robot_copy_ids() IS
  'Punch list #468, step 1: the robots'' copies of bids the caller may not read yet. A copy is sealed while the bid it was copied from has no bid_date_sent. Empty for a dev, and a robot''s own copies are left out for that robot. Read by the robot_copy_seal policies, once a statement.';

REVOKE ALL ON FUNCTION public.sealed_robot_copy_ids() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sealed_robot_copy_ids() FROM anon;
GRANT EXECUTE ON FUNCTION public.sealed_robot_copy_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sealed_robot_copy_ids() TO service_role;

-- The array is read in a subquery of its own, so a statement works it out once and not once a row. The COALESCE
-- means a missing answer hides nothing: a row is held back only when its bid is named in the array.

DROP POLICY IF EXISTS robot_copy_seal ON public.bids_count_rows;
CREATE POLICY robot_copy_seal ON public.bids_count_rows
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (NOT (bid_id = ANY (COALESCE((SELECT public.sealed_robot_copy_ids()), '{}'::uuid[]))));

DROP POLICY IF EXISTS robot_copy_seal ON public.bid_pricing_assignments;
CREATE POLICY robot_copy_seal ON public.bid_pricing_assignments
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (NOT (bid_id = ANY (COALESCE((SELECT public.sealed_robot_copy_ids()), '{}'::uuid[]))));

DROP POLICY IF EXISTS robot_copy_seal ON public.bids_submission_entries;
CREATE POLICY robot_copy_seal ON public.bids_submission_entries
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (NOT (bid_id = ANY (COALESCE((SELECT public.sealed_robot_copy_ids()), '{}'::uuid[]))));
