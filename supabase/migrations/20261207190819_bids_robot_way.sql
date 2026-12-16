SET lock_timeout = '3s';

-- v2.9487 — Bids: the way a robot bids on a bid (punch list #468, step 2). The column alone, before its client.
--
-- The owner's answer of 2026-12-01: the estimator chooses, bid by bid, and a bid carries a choice of three.
-- Two of the three are how a robot bids when one does: 'beside' (she sees each step of its work by checking
-- it) and 'blind' (the robot alone to the end, as every bid was before this card). The third, Leave this one
-- to me, is bids.robot_opt_out, as it has been since v2.3142, so the dispatcher and the coverage math read
-- nothing new. The way is kept under an opt-out, so Let the robot back in returns the bid to the way it had.
--
-- Every existing bid reads 'blind': a bid already under way stays as it is. A constant default is a catalog
-- change, so the lock is brief; the check is read against the rows that exist, a few thousand.
--
-- Nothing reads the column yet. The client that draws the choice ships after this is pushed. Who is offered
-- Beside me is an app_settings row a dev writes under the table's own dev policy, so no policy is made here.
-- No CREATE TABLE, so no fence call. Safe to run twice.

ALTER TABLE public.bids
  ADD COLUMN IF NOT EXISTS robot_way text NOT NULL DEFAULT 'blind'
  CONSTRAINT bids_robot_way_known CHECK (robot_way IN ('beside', 'blind'));

COMMENT ON COLUMN public.bids.robot_way IS
  'Punch list #468, step 2: the way a robot bids on this bid when one does. beside = the estimator sees each step of the robot''s work by checking it; blind = the robot alone to the end, the default and what every bid made before the column reads. Leave this one to me stays bids.robot_opt_out, and the way is kept under it. Set from the bid''s form and the robot''s status sheet.';
