SET lock_timeout = '3s';

-- The takeoff tool's time as seen time (punch list #475, to-dos/bid-hours-split.md, the owner's ask of 2026-12-09,
-- pick 6: before anything of a day is guessed, read what was seen elsewhere).
--
-- The app sees a bid only while it is open on its own Bids page (bump_user_bid_activity, punch list #445). A lot of
-- a bid is worked in the takeoff tool, which is another app with its own database and its own accounts, so that
-- time was quiet time here. This is the door's database half: one function that takes the takeoff tool's own name
-- for a person and for a project, finds the person and the bid here, and adds the seconds to the same five-minute
-- bucket the Bids page fills, under the tab 'counttooling'.
--
--   * The person is the one whose users.counttooling_user_id is the takeoff tool's account.
--   * The bid is the one that holds the project's view link: bid_count_sources.token, the t=<uuid> of the link a bid
--     keeps once its counts were copied in, or the older link on the bid itself. A project on two bids counts for
--     the one whose counts were copied last.
--   * Only the service role may call it. The edge function takeoff-beat does, after it has checked the bridge
--     secret. No signed-in person can write another person's time, or their own, through it.
--   * It never raises, and answers in a word why nothing was counted, so the other side can be tested with one call.
--   * A twin, a person in training mode and an archived person are not counted, as on the Bids page.
--   * A call adds 60 seconds at most, always to the bucket of now, and a person's seen time in one bucket stops at
--     five minutes over every bid and tab. So a day can gain no more than the time that passed in it.
--
-- Additive: one new function. No table changes, so no fence is added or needed.

CREATE OR REPLACE FUNCTION public.bump_takeoff_tool_activity(p_ct_user uuid, p_tokens text[], p_seconds integer DEFAULT 60)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_bid uuid;
  v_sec integer;
  v_tokens text[];
  v_bucket timestamptz;
  v_used integer;
BEGIN
  v_sec := LEAST(GREATEST(COALESCE(p_seconds, 0), 0), 60);
  IF v_sec = 0 THEN
    RETURN 'nothing to count';
  END IF;
  IF p_ct_user IS NULL THEN
    RETURN 'no person linked';
  END IF;

  -- The account's person here. An archived person keeps the link, so an active one is read first.
  SELECT u.* INTO v_user
    FROM public.users u
   WHERE u.counttooling_user_id = p_ct_user
   ORDER BY (u.archived_at IS NULL) DESC, u.id
   LIMIT 1;
  IF NOT FOUND THEN
    RETURN 'no person linked';
  END IF;
  IF v_user.archived_at IS NOT NULL OR v_user.read_only OR v_user.is_digital_twin THEN
    RETURN 'this person is not counted';
  END IF;

  -- Only a token shaped like one is read, and at most twenty of them.
  SELECT array_agg(t) INTO v_tokens
    FROM (
      SELECT DISTINCT lower(x) AS t
        FROM unnest(COALESCE(p_tokens, '{}'::text[])) AS x
       WHERE x ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
       LIMIT 20
    ) AS shaped;
  IF v_tokens IS NULL THEN
    RETURN 'no bid holds this project';
  END IF;

  SELECT s.bid_id INTO v_bid
    FROM public.bid_count_sources s
   WHERE lower(s.token) = ANY (v_tokens)
   ORDER BY s.last_imported_at DESC, s.id
   LIMIT 1;
  IF v_bid IS NULL THEN
    -- A bid from before the sources table, or one the twin pipeline stamped, keeps the link on the bid itself.
    SELECT b.id INTO v_bid
      FROM public.bids b
     WHERE EXISTS (
             SELECT 1
               FROM unnest(v_tokens) AS t
              WHERE position('t=' || t IN lower(COALESCE(b.count_tooling_plans_link, ''))) > 0
                 OR position('t=' || t IN lower(COALESCE(b.count_tooling_link, ''))) > 0
           )
     ORDER BY b.created_at DESC, b.id
     LIMIT 1;
  END IF;
  IF v_bid IS NULL THEN
    RETURN 'no bid holds this project';
  END IF;

  -- One person, one clock: all a person's seen time in a five-minute bucket, on every bid and every tab, stops at
  -- the five minutes. So this door can never add more to a day than the day held, whatever it is sent, and since the
  -- bucket is always the one of now it can never write a day that has passed. Two beats at once wait their turn.
  v_bucket := date_bin('5 minutes', now(), TIMESTAMPTZ '2000-01-01 00:00:00+00');
  PERFORM pg_advisory_xact_lock(hashtext('takeoff-beat'), hashtext(v_user.id::text));
  SELECT COALESCE(sum(a.active_seconds), 0) INTO v_used
    FROM public.user_bid_activity a
   WHERE a.user_id = v_user.id AND a.bucket_at = v_bucket;
  v_sec := LEAST(v_sec, 300 - v_used);
  IF v_sec <= 0 THEN
    RETURN 'these five minutes are full';
  END IF;

  BEGIN
    INSERT INTO public.user_bid_activity (user_id, bid_id, tab, bucket_at, active_seconds)
    VALUES (v_user.id, v_bid, 'counttooling', v_bucket, v_sec)
    ON CONFLICT (user_id, bucket_at, bid_id, tab) DO UPDATE
      SET active_seconds = LEAST(public.user_bid_activity.active_seconds + EXCLUDED.active_seconds, 300);
  EXCEPTION WHEN OTHERS THEN
    -- A bid that is gone, a person who is gone: the beat is dropped.
    RETURN 'not counted';
  END;
  RETURN 'counted';
END;
$$;

COMMENT ON FUNCTION public.bump_takeoff_tool_activity(uuid, text[], integer) IS
  'The takeoff tool''s time as seen time (punch list #475): adds up to 60 seconds to a person''s five-minute bucket for the bid that holds one of the given CountTooling view-link tokens, under the tab counttooling. The person is found by users.counttooling_user_id. Service role only, called by the edge function takeoff-beat. Never raises: answers counted, or in a word why not. A call adds 60 seconds at most to the bucket of now, and a person''s seen time in one bucket stops at five minutes over every bid and tab. Counts nothing for a twin, a person in training mode or an archived person.';

REVOKE ALL ON FUNCTION public.bump_takeoff_tool_activity(uuid, text[], integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bump_takeoff_tool_activity(uuid, text[], integer) TO service_role;
