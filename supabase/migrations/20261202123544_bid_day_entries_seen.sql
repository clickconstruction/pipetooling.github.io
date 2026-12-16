SET lock_timeout = '3s';

-- The bids of a day as labels (punch list #469, to-dos/bids-on-my-time), step 2a: where in the day each bid was seen,
-- kept with the list. People -> Hours is to draw a bar of the day under a session, a block a bid, and to show on each
-- of a day's sessions the bids seen inside its own hours. bid_day_entries holds a bid's rough seconds, its tabs and
-- its count of changes, and no times. The times are in user_bid_activity, which the office does not read (the owner's
-- answer on punch list #445) and this file leaves alone. So the person hands the stretches in with the list, at clock
-- out, the same way the seconds and the tabs are handed in: what the sheet showed when the list was kept.
--
--   bid_day_entries.seen   a JSON list of pairs [start, seconds]: the start of a five-minute stretch as seconds since
--                          1970, and the seconds the bid was seen in it (1 to 300). NULL on a row kept before this
--                          file, or by a page loaded before it: that row draws its label and no block.
--   save_my_bid_day()      takes "seen" on each entry, keeps the pairs that fall inside the day it is keeping, and at
--                          most 288 of them (a whole day of five minutes).
--
-- Who reads the column: whoever reads the row, unchanged (the person, a dev, payroll access, the office). Nothing on
-- screen changes with this file, and no client call fails without it: an entry's "seen" is one more key of the JSON
-- the function already takes, and the function before this file ignores it.

-- A new nullable column with no default: a catalog change only, no rewrite. The lock on this small table is brief
-- and bounded by the lock timeout above.
ALTER TABLE public.bid_day_entries ADD COLUMN IF NOT EXISTS seen jsonb;

COMMENT ON COLUMN public.bid_day_entries.seen IS
  'Where in the day the bid was seen, as the clock-out list showed it (punch list #469): a JSON list of [start of a five-minute stretch in seconds since 1970, seconds seen in it]. NULL on a row kept before the column. Rough, never a figure to bill by.';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bid_day_entries_seen_is_a_short_list' AND conrelid = 'public.bid_day_entries'::regclass
  ) THEN
    ALTER TABLE public.bid_day_entries
      ADD CONSTRAINT bid_day_entries_seen_is_a_short_list
      CHECK (seen IS NULL OR (jsonb_typeof(seen) = 'array' AND jsonb_array_length(seen) <= 288));
  END IF;
END;
$$;

-- The same function as 20261125223610, with one more thing read from each entry. Everything it refused it still
-- refuses. SECURITY INVOKER as before: the rows are written under bid_day_entries' own policies.
CREATE OR REPLACE FUNCTION public.save_my_bid_day(p_work_date date, p_entries jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := public.app_today();
  v_count integer := 0;
  v_from bigint;
  v_to bigint;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to keep your list.' USING ERRCODE = '42501';
  END IF;
  IF public.session_opened_by_imitation() THEN
    RAISE EXCEPTION 'The list is the person''s own. It is not kept while you look as them.' USING ERRCODE = '42501';
  END IF;
  IF public.is_read_only() OR public.is_digital_twin() THEN
    RAISE EXCEPTION 'This account cannot keep a list of bids.' USING ERRCODE = '42501';
  END IF;
  IF p_work_date IS NULL OR p_work_date > v_today OR p_work_date < v_today - 1 THEN
    RAISE EXCEPTION 'Only today''s list and yesterday''s can be kept.' USING ERRCODE = '22023';
  END IF;
  IF p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' THEN
    RAISE EXCEPTION 'The list did not arrive as a list.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_entries) > 200 THEN
    RAISE EXCEPTION 'A day holds at most 200 bids.' USING ERRCODE = '22023';
  END IF;

  -- The company's day, as get_my_bid_day() reads it. A stretch outside it is not of this day and is left out.
  v_from := extract(epoch FROM (p_work_date::timestamp AT TIME ZONE 'America/Chicago'))::bigint;
  v_to := extract(epoch FROM ((p_work_date + 1)::timestamp AT TIME ZONE 'America/Chicago'))::bigint;

  WITH given AS (
    SELECT DISTINCT ON ((e.value ->> 'bid_id')::uuid)
      (e.value ->> 'bid_id')::uuid AS bid_id,
      CASE WHEN e.value ->> 'state' = 'off' THEN 'off' ELSE 'kept' END AS state,
      CASE WHEN e.value ->> 'source' = 'person' THEN 'person' ELSE 'app' END AS source,
      CASE WHEN jsonb_typeof(e.value -> 'seen_seconds') = 'number'
           THEN LEAST(GREATEST((e.value ->> 'seen_seconds')::numeric, 0), 86400)::integer END AS seen_seconds,
      CASE WHEN jsonb_typeof(e.value -> 'tabs') = 'array'
           THEN ARRAY(SELECT LEFT(t, 40) FROM jsonb_array_elements_text(e.value -> 'tabs') AS t LIMIT 12)
           ELSE '{}'::text[] END AS tabs,
      CASE WHEN jsonb_typeof(e.value -> 'changes') = 'number'
           THEN LEAST(GREATEST((e.value ->> 'changes')::numeric, 0), 100000)::integer ELSE 0 END AS changes,
      -- NULL when the entry names no "seen" at all (a page loaded before this file), so the row reads as kept
      -- before the stretches were saved. A list that names none is '[]': the app saw nothing of that bid.
      CASE WHEN jsonb_typeof(e.value -> 'seen') = 'array' THEN (
        SELECT COALESCE(jsonb_agg(jsonb_build_array(p.at, p.seconds) ORDER BY p.at), '[]'::jsonb)
        FROM (
          SELECT r.at, r.seconds
          FROM (
            -- A CASE runs its tests in order, so a pair that is not two numbers is never cast. A WHERE gives no
            -- such promise.
            SELECT CASE WHEN jsonb_typeof(q.value -> 0) = 'number' THEN
                     CASE WHEN (q.value ->> 0)::numeric BETWEEN 0 AND 99999999999
                          THEN floor((q.value ->> 0)::numeric)::bigint END
                   END AS at,
                   CASE WHEN jsonb_typeof(q.value -> 1) = 'number'
                        THEN LEAST(GREATEST(round((q.value ->> 1)::numeric), 0), 300)::integer END AS seconds
            FROM jsonb_array_elements(e.value -> 'seen') AS q(value)
          ) r
          WHERE r.at >= v_from AND r.at < v_to AND r.seconds >= 1
          ORDER BY r.at
          LIMIT 288
        ) p
      ) END AS seen
    FROM jsonb_array_elements(p_entries) WITH ORDINALITY AS e(value, ord)
    WHERE jsonb_typeof(e.value) = 'object'
      AND (e.value ->> 'bid_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    ORDER BY (e.value ->> 'bid_id')::uuid, e.ord DESC
  ),
  kept AS (
    INSERT INTO public.bid_day_entries (user_id, work_date, bid_id, state, source, seen_seconds, tabs, changes, seen, saved_at)
    SELECT v_uid, p_work_date, g.bid_id, g.state, g.source, g.seen_seconds, g.tabs, g.changes, g.seen, now()
    FROM given g
    WHERE EXISTS (SELECT 1 FROM public.bids b WHERE b.id = g.bid_id)
    ON CONFLICT (user_id, work_date, bid_id) DO UPDATE
      SET state = EXCLUDED.state,
          source = EXCLUDED.source,
          seen_seconds = EXCLUDED.seen_seconds,
          tabs = EXCLUDED.tabs,
          changes = EXCLUDED.changes,
          -- A page loaded before this file names no stretches. It does not wipe the ones a newer page kept.
          seen = COALESCE(EXCLUDED.seen, public.bid_day_entries.seen),
          saved_at = EXCLUDED.saved_at
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM kept;
  RETURN v_count;
END;
$$;

COMMENT ON FUNCTION public.save_my_bid_day(date, jsonb) IS
  'The bids of the day (punch list #445): keeps the caller''s list of bids for today or yesterday (the company''s day), one row a bid, kept or taken off, with where in the day each was seen (punch list #469). Returns the rows kept. Refuses under View as, in training mode and for a digital twin.';

REVOKE ALL ON FUNCTION public.save_my_bid_day(date, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_my_bid_day(date, jsonb) TO authenticated;
