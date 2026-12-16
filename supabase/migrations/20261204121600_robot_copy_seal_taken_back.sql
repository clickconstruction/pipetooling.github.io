SET lock_timeout = '3s';

-- Punch list #468, step 1: 20261204105800_robot_copy_seal is taken back, whole.
--
-- That migration closed a robot's copy of a bid while the estimator's bid had no bid_date_sent. Its rule had a
-- fault, found forty minutes after its push: a best effort recorded before the send scores the run and opens the
-- robot's envelope at once, and the envelope's line by line diff reads the copy's rows, which the rule still
-- closed. It had not happened on prod. The seal was also a pick nobody made: Taunya was away, and a hold on it
-- was written before its merge and not read in time.
--
-- So the tables go back to what they were before 2026-12-04 11:34 UTC: no rule sets a robot's copy apart, and the
-- screens alone hold the blind rule, as they had since the copies began. The corrected seal waits as a PR of its
-- own for Taunya to arm.
--
-- Safe to run twice. It makes no table and writes no row. The policies go first, since they read the function.

DROP POLICY IF EXISTS robot_copy_seal ON public.bids_count_rows;
DROP POLICY IF EXISTS robot_copy_seal ON public.bid_pricing_assignments;
DROP POLICY IF EXISTS robot_copy_seal ON public.bids_submission_entries;

DROP FUNCTION IF EXISTS public.sealed_robot_copy_ids();
