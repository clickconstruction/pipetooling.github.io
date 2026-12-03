SET lock_timeout = '3s';

-- The bids of the day, read from the bid's side (punch list #469, step 5: a bid's own page).
--
-- Until now a kept list was read by whoever reads the person's clock sessions: the person, a dev, payroll access and
-- the office (bid_day_entries_select, 20261125223610). A bid is to show who had it in front and on which days, in its
-- History window, to everyone who can open the bid. The person's two answers of 2026-12-03: "Everyone who opens the
-- page" sees the bids another person kept, and "No, show everyone" to keeping the times of day with the office.
--
-- So one more read rule, beside the first: a kept row is read by whoever can read its bid. The sub-select on bids runs
-- under the caller's own policies on bids, as bid_photos_select does (20261110195527): the roles that read a bid, a
-- primary only on the bids they estimate, manage or made (primary_scope_bids), and whatever fence bids itself carries.
-- A role that reads no bid (a lead, a helper, a superintendent) reads no row by this rule. The table's own restrictive
-- fences still stand over both rules, the archived caller's among them (apply_archived_read_blocks).
--
-- The row is read whole: the times of day (seen) and the tabs ride with it. Writes are untouched: a person still
-- writes only their own rows, for today or yesterday, and no one deletes one. The trace under the list
-- (user_bid_activity) is read by nobody new.
--
-- Rollback: DROP POLICY IF EXISTS bid_day_entries_select_by_bid ON public.bid_day_entries;

DROP POLICY IF EXISTS bid_day_entries_select_by_bid ON public.bid_day_entries;
CREATE POLICY bid_day_entries_select_by_bid ON public.bid_day_entries
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.bids b WHERE b.id = bid_day_entries.bid_id));

COMMENT ON TABLE public.bid_day_entries IS
  'The bids of the day (punch list #445): the list a person left at clock out, one row a person, a company day and a bid, kept or taken off, read by the app or added by the person. A person writes their own rows for today or yesterday, through save_my_bid_day(). Read by whoever may read the person''s clock sessions, and since punch list #469''s step 5 by whoever can read the row''s bid.';
