SET lock_timeout = '3s';

-- Finding 1031 (punch lists #468 and #469): what a tab sets up by itself on a first open is the app's own write.
--
-- Two writes are made with no press when a bid is opened: the Takeoffs tab saves the takeoff book named Default
-- onto a bid with none picked (bids.selected_takeoff_book_version_id), and the Labor and Takeoffs tabs mint the
-- cost_estimates row the hours hang on. Both ran under the signed-in person with no x-bid-action tag, so
-- bid_changes.by_app was null, and get_my_bid_day counts a null as the person's own change. A person who only
-- opened a bid read "worked on" in Your bids today.
--
-- The client now tags both writes `open-setup`. This adds that tag to the app's own, so record_bid_change()
-- writes by_app = true for them and the day list and History read them as the app's. The trigger reads this
-- function at each write, so nothing else is replaced. No table is touched and no old row is rewritten: a
-- change recorded before this stays as it was recorded.
--
-- src/lib/bids/bidActionHeader.ts mirrors this list; bidActionHeader.test.ts fails CI when the two disagree.
CREATE OR REPLACE FUNCTION public.bid_changes_app_actions()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT ARRAY['labor-sync', 'labor-rename', 'labor-park', 'labor-take-back', 'open-setup']::text[]
$$;

COMMENT ON FUNCTION public.bid_changes_app_actions() IS
  'The x-bid-action tags that are the app''s own writes (bid history, punch list #73): bid_changes.by_app is true for these, false for a tagged press of a person''s, null when no tag came. open-setup is what a tab sets up by itself on a first open (finding 1031): the Default takeoff book saved onto a bid, the estimate the hours hang on.';
