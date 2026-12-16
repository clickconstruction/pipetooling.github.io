SET lock_timeout = '3s';

-- A day's office hours split onto its bids (punch list #475, to-dos/bid-hours-split.md), the first of two
-- migrations: about how long a bid added by hand took, as the person says it on the clock-out list.
--
-- The app never saw a bid the person adds by hand, so the row holds no time. The person answered (P4) that the list
-- asks *About how long?* of such a bid, with four presses starting on 15 minutes, and (sheet 2, R3) that the answer is
-- kept as whole seconds in a column of its own. An older row holds none and reads as 15 minutes when the hours are
-- split (Q4). Nothing reads the column yet but the day's own read.
--
--   bid_day_entries.said_seconds   whole seconds, 1 to 86400, only on a row the person added. NULL on a bid the app
--                                  saw and on a row kept before the column.
--   save_my_bid_day()              takes "said_seconds" on an entry whose source is "person". A page loaded before
--                                  this file names none, and the save then leaves what the row holds.
--   get_my_bid_day()               hands "said_seconds" back on each kept row, so a second clock out of the day
--                                  opens the list on what was said.
--
-- Order on prod: this file first, then the page. The page that is live today sends no said time, and both functions
-- answer it as before. A new page against the old save would lose the said time without a word, so the page's PR
-- merges only after this file is pushed.

-- A new nullable column with no default: a catalog change only, no rewrite. The lock on this small table is brief
-- and bounded by the lock timeout above.
ALTER TABLE public.bid_day_entries ADD COLUMN IF NOT EXISTS said_seconds integer;

COMMENT ON COLUMN public.bid_day_entries.said_seconds IS
  'About how long the bid took, as the person said on the clock-out list, in whole seconds (punch list #475). Only on a bid the person added by hand, which the app never saw. NULL on a bid the app saw and on a row kept before the column, which reads as 900 when a day''s hours are split.';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bid_day_entries_said_by_the_person' AND conrelid = 'public.bid_day_entries'::regclass
  ) THEN
    ALTER TABLE public.bid_day_entries
      ADD CONSTRAINT bid_day_entries_said_by_the_person
      CHECK (said_seconds IS NULL OR (source = 'person' AND said_seconds BETWEEN 1 AND 86400));
  END IF;
END;
$$;

-- The same function as 20261202123544, with one more thing read from each entry. Everything it refused it still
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
      -- About how long, said by the person for a bid they added by hand (punch list #475). NULL when the entry
      -- names none (a page loaded before this file) and on a bid the app saw.
      CASE WHEN e.value ->> 'source' = 'person' AND jsonb_typeof(e.value -> 'said_seconds') = 'number'
           THEN LEAST(GREATEST(round((e.value ->> 'said_seconds')::numeric), 1), 86400)::integer END AS said_seconds,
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
    INSERT INTO public.bid_day_entries (user_id, work_date, bid_id, state, source, seen_seconds, tabs, changes, seen, said_seconds, saved_at)
    SELECT v_uid, p_work_date, g.bid_id, g.state, g.source, g.seen_seconds, g.tabs, g.changes, g.seen, g.said_seconds, now()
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
          -- The same for the said time: a page that names none leaves the one a newer page kept. A bid the app
          -- has since seen holds none.
          said_seconds = CASE WHEN EXCLUDED.source = 'person'
                              THEN COALESCE(EXCLUDED.said_seconds, public.bid_day_entries.said_seconds) END,
          saved_at = EXCLUDED.saved_at
    RETURNING 1
  )
  SELECT count(*) INTO v_count FROM kept;
  RETURN v_count;
END;
$$;

COMMENT ON FUNCTION public.save_my_bid_day(date, jsonb) IS
  'The bids of the day (punch list #445): keeps the caller''s list of bids for today or yesterday (the company''s day), one row a bid, kept or taken off, with where in the day each was seen (punch list #469) and, for a bid added by hand, about how long the person said (punch list #475). Returns the rows kept. Refuses under View as, in training mode and for a digital twin.';

REVOKE ALL ON FUNCTION public.save_my_bid_day(date, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_my_bid_day(date, jsonb) TO authenticated;

-- The same function as 20261125223610, with the said time on each kept row. SECURITY INVOKER as before.
CREATE OR REPLACE FUNCTION public.get_my_bid_day(p_work_date date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_day date := COALESCE(p_work_date, public.app_today());
  v_from timestamptz;
  v_to timestamptz;
  v_floor bigint;
  v_changes jsonb;
  v_beats jsonb;
  v_kept jsonb;
  v_sessions jsonb;
  v_bids jsonb;
  v_ids uuid[];
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;
  v_from := v_day::timestamp AT TIME ZONE 'America/Chicago';
  v_to := (v_day + 1)::timestamp AT TIME ZONE 'America/Chicago';

  SELECT c.id INTO v_floor FROM public.bid_changes c WHERE c.changed_at < v_from ORDER BY c.id DESC LIMIT 1;
  v_floor := COALESCE(v_floor, 0);

  SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.at, x.bid_id), '[]'::jsonb) INTO v_changes
  FROM (
    SELECT t.bid_id,
           date_bin('5 minutes', t.at, TIMESTAMPTZ '2000-01-01 00:00:00+00') AS at,
           (count(*) FILTER (WHERE NOT t.by_app))::integer AS own,
           (count(*) FILTER (WHERE t.by_app))::integer AS app,
           array_agg(DISTINCT t.table_name ORDER BY t.table_name) AS tables
    FROM (
      SELECT c.bid_id, c.changed_at AS at, COALESCE(c.by_app, false) AS by_app, c.table_name
      FROM public.bid_changes c
      WHERE c.id > v_floor AND c.changed_by = v_uid AND c.changed_at >= v_from AND c.changed_at < v_to
      UNION ALL
      SELECT e.bid_id, e.created_at, false, 'bids_submission_entries'
      FROM public.bids_submission_entries e
      WHERE e.created_by = v_uid AND e.created_at >= v_from AND e.created_at < v_to
      UNION ALL
      SELECT r.bid_id, r.created_at, false, 'bid_rfqs'
      FROM public.bid_rfqs r
      WHERE r.created_by = v_uid AND r.created_at >= v_from AND r.created_at < v_to
    ) t
    WHERE t.bid_id IS NOT NULL
    GROUP BY 1, 2
  ) x;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('bid_id', a.bid_id, 'tab', a.tab, 'at', a.bucket_at, 'seconds', a.active_seconds)
                            ORDER BY a.bucket_at, a.bid_id, a.tab), '[]'::jsonb) INTO v_beats
  FROM public.user_bid_activity a
  WHERE a.user_id = v_uid AND a.bucket_at >= v_from AND a.bucket_at < v_to;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('bid_id', k.bid_id, 'state', k.state, 'source', k.source, 'saved_at', k.saved_at,
                                               'said_seconds', k.said_seconds)
                            ORDER BY k.saved_at, k.bid_id), '[]'::jsonb) INTO v_kept
  FROM public.bid_day_entries k
  WHERE k.user_id = v_uid AND k.work_date = v_day;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('in', s.clocked_in_at, 'out', s.clocked_out_at) ORDER BY s.clocked_in_at), '[]'::jsonb)
    INTO v_sessions
  FROM public.clock_sessions s
  WHERE s.user_id = v_uid AND s.work_date = v_day AND s.revoked_at IS NULL AND s.rejected_at IS NULL;

  SELECT array_agg(DISTINCT i.bid_id) INTO v_ids
  FROM (
    SELECT (j ->> 'bid_id')::uuid AS bid_id FROM jsonb_array_elements(v_changes) AS j
    UNION ALL SELECT (j ->> 'bid_id')::uuid FROM jsonb_array_elements(v_beats) AS j
    UNION ALL SELECT (j ->> 'bid_id')::uuid FROM jsonb_array_elements(v_kept) AS j
  ) i;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', b.id, 'bid_number', b.bid_number, 'project_name', b.project_name,
                                               'service_type_id', b.service_type_id) ORDER BY b.id), '[]'::jsonb) INTO v_bids
  FROM public.bids b
  WHERE b.id = ANY (COALESCE(v_ids, '{}'::uuid[]));

  RETURN jsonb_build_object(
    'day', v_day, 'from', v_from, 'to', v_to, 'now', now(),
    'changes', v_changes, 'beats', v_beats, 'kept', v_kept, 'sessions', v_sessions, 'bids', v_bids
  );
END;
$$;

COMMENT ON FUNCTION public.get_my_bid_day(date) IS
  'The bids of the day (punch list #445): the caller''s own day on bids, read under the caller''s own row policies. Their changes from bid_changes, notes and price requests in five-minute buckets (the person''s own and the app''s counted apart), their beats from user_bid_activity, the list they kept (with the time said for a bid added by hand, punch list #475), the bids'' names and the day''s clock sessions. The day is the company''s day, today when none is given.';

REVOKE ALL ON FUNCTION public.get_my_bid_day(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_bid_day(date) TO authenticated;
