SET lock_timeout = '3s';

-- Punch list #468, step 1, a mend of 20261204105800_robot_copy_seal: a robot's copy opens when its run is scored,
-- as well as when the estimator's bid is sent.
--
-- The first migration read one rule, the Audits tab's: a copy is sealed while the bid it was made from has no
-- bid_date_sent. That missed the best effort. An estimator may record a best effort before a bid goes out
-- (bid_best_efforts). score_locked_shadows() then scores the run against it, and the robot's envelope opens to
-- her at once, before the send, with a line by line diff that reads the copy's count rows and prices. Under the
-- first rule those rows stayed closed until the send, so the envelope would have drawn no diff.
--
-- Her number is on record the moment the run is scored, which is the whole of the blind rule. So a scored run
-- opens its copy. Nothing else changes: the three robot_copy_seal policies read this function and are not touched.
-- This only opens more than the first migration did. It closes nothing new.
--
-- To undo this file alone: run 20261204105800_robot_copy_seal.sql's CREATE OR REPLACE FUNCTION again. To undo both:
-- drop the three policies named robot_copy_seal, then the function.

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
        -- A scored run has her number on record, sent or a best effort, so its copy is open.
        AND NOT EXISTS (
          SELECT 1
          FROM public.twin_shadow_runs s
          WHERE s.shadow_bid_id = c.id
            AND s.status = 'scored'
        )
        -- The robot whose copy it is, by the same two columns the write fence reads.
        AND NOT (v_twin AND (c.created_by = v_uid OR c.estimator_id = v_uid))
    ),
    '{}'::uuid[]
  );
END
$$;

COMMENT ON FUNCTION public.sealed_robot_copy_ids() IS
  'Punch list #468, step 1: the robots'' copies of bids the caller may not read yet. A copy is sealed while the bid it was copied from has no bid_date_sent and no run of the copy is scored. Empty for a dev, and a robot''s own copies are left out for that robot. Read by the robot_copy_seal policies, once a statement.';

REVOKE ALL ON FUNCTION public.sealed_robot_copy_ids() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sealed_robot_copy_ids() FROM anon;
GRANT EXECUTE ON FUNCTION public.sealed_robot_copy_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sealed_robot_copy_ids() TO service_role;
