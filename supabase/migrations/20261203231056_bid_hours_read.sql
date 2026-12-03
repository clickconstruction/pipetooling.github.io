SET lock_timeout = '3s';

-- A day's office hours split onto its bids (punch list #475, to-dos/bid-hours-split.md), the second of two
-- migrations: the read that answers a bid's hours, a person a day, to whoever can open the bid.
--
-- The person's answers (2026-12-03): the bid in hand keeps the clock, to the clock's stop (P1, P2); a jump is a bid
-- opened and not changed (P3); a bid added by hand takes the time the person said, out of every unseen minute of the
-- day alike (P4, Q2), 15 minutes where none was said (Q4); days kept before the times of day were kept give seen
-- time only (P5); nothing is written, the split is worked out when it is read (P6); the read is a function, and it
-- shows a bid's hours without dollars to whoever can open the bid (Q1); it answers both kinds of hours, the ones
-- split from office days and the ones clocked straight onto the bid (R2).
--
-- Two functions, so that nothing about who can open a bid is restated here:
--
--   public.list_bid_hours(uuid[])        SECURITY INVOKER. Keeps, of the ids asked, the bids the caller can read
--                                        under their own policies on bids, and hands those to the core.
--   app_private.bid_hours_core(uuid[])   SECURITY DEFINER. Reads the kept lists, the clock sessions, the crew rows
--                                        and the day's hours, which the caller may not read, and answers hours.
--
-- app_private is a schema the API does not serve (config.toml serves public and graphql_public), so a client can
-- reach the core only through the public function. NEVER add app_private to the API's schemas: the core does not
-- ask who its caller is. As a second lock it refuses a request whose path names it, which is what a call through
-- the API would look like if the schema were ever served.
--
-- The rules of the schema, for whoever adds to it: no table (the read-only, twin and archived fences are written
-- for tables in public), every function there has EXECUTE revoked from PUBLIC and anon by name (a new function is
-- open to PUBLIC until it is), and every SECURITY DEFINER function sets its search_path.
--
-- It writes no row and makes no table, so it ends with no fence call. Safe to run twice.
-- Rollback: DROP FUNCTION IF EXISTS public.list_bid_hours(uuid[]); DROP FUNCTION IF EXISTS app_private.bid_hours_core(uuid[]);

CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC;
GRANT USAGE ON SCHEMA app_private TO authenticated, service_role;

COMMENT ON SCHEMA app_private IS
  'Functions the app''s own public functions call and no client calls: the API serves public and graphql_public only. Never add this schema to the API. No table here, EXECUTE revoked from PUBLIC and anon on every function by name, a search_path on every definer function (punch list #475).';

CREATE OR REPLACE FUNCTION app_private.bid_hours_core(p_bid_ids uuid[])
RETURNS TABLE (
  kind text,
  bid_id uuid,
  user_id uuid,
  person_id uuid,
  person_name text,
  work_date date,
  seconds integer,
  basis text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_office uuid;
BEGIN
  -- The second lock: PostgREST names the function it was asked for in request.path. A request that asks for this
  -- one by name did not come through public.list_bid_hours().
  IF COALESCE(current_setting('request.path', true), '') ~ '/bid_hours_core/?$' THEN
    RAISE EXCEPTION 'Read a bid''s hours through list_bid_hours.' USING ERRCODE = '42501';
  END IF;
  IF p_bid_ids IS NULL OR cardinality(p_bid_ids) = 0 THEN
    RETURN;
  END IF;

  -- The office job, as list_schedule_bid_days() and the pay rule read it.
  SELECT NULLIF(btrim(s.value_text), '')::uuid INTO v_office
  FROM public.app_settings s WHERE s.key = 'overhead_office_job_ledger_id_v1';
  IF v_office IS NULL THEN
    SELECT o.id INTO v_office FROM public.get_jobs_ledger_office() o LIMIT 1;
  END IF;

  RETURN QUERY
  WITH
  -- The person-days that kept one of the bids asked.
  days AS (
    SELECT DISTINCT e.user_id, e.work_date
    FROM public.bid_day_entries e
    WHERE e.state = 'kept' AND e.bid_id = ANY (p_bid_ids)
  ),
  -- Who each login is on the roster, and whether they are salaried. A salaried person's office day is split in a
  -- later step (the person's call 5), so it gives nothing here.
  folk AS (
    SELECT f.user_id, pe.id AS person_id,
           COALESCE(NULLIF(btrim(pe.name), ''), NULLIF(btrim(u.name), ''), 'Someone') AS person_name,
           COALESCE(cfg.is_salary, false) AS is_salary
    FROM (SELECT DISTINCT d.user_id FROM days d) f
    LEFT JOIN public.users u ON u.id = f.user_id
    LEFT JOIN LATERAL (
      SELECT p.id, p.name FROM public.people p WHERE p.account_user_id = f.user_id ORDER BY p.id LIMIT 1
    ) pe ON true
    LEFT JOIN LATERAL (
      SELECT c.is_salary
      FROM public.people_pay_config c
      WHERE (pe.id IS NOT NULL AND c.person_id = pe.id)
         OR c.person_name = COALESCE(NULLIF(btrim(pe.name), ''), NULLIF(btrim(u.name), ''))
      ORDER BY (pe.id IS NOT NULL AND c.person_id IS NOT DISTINCT FROM pe.id) DESC
      LIMIT 1
    ) cfg ON true
  ),
  -- Every bid those days kept: a day is split over all of its bids, asked for or not.
  kept AS (
    SELECT e.user_id, e.work_date, e.bid_id,
           COALESCE(e.changes, 0) > 0 AS changed,
           t.timed,
           (e.source = 'person' AND NOT t.timed) AS by_hand,
           GREATEST(COALESCE(e.seen_seconds, 0), 0)::numeric AS seen_seconds,
           COALESCE(e.said_seconds, 900)::numeric AS said_seconds,
           e.seen
    FROM public.bid_day_entries e
    JOIN days d ON d.user_id = e.user_id AND d.work_date = e.work_date
    JOIN folk f ON f.user_id = e.user_id AND NOT f.is_salary
    CROSS JOIN LATERAL (
      SELECT CASE WHEN jsonb_typeof(e.seen) = 'array' THEN jsonb_array_length(e.seen) > 0 ELSE false END AS timed
    ) t
    WHERE e.state = 'kept'
  ),
  -- A day whose rows hold no times of day was kept before 2 Dec 2026: it gives seen time only (P5).
  mode AS (
    SELECT k.user_id, k.work_date, bool_or(k.timed) AS has_times,
           COALESCE(SUM(k.seen_seconds) FILTER (WHERE NOT k.by_hand), 0) AS seen_only,
           COALESCE(SUM(k.said_seconds) FILTER (WHERE k.by_hand), 0) AS said
    FROM kept k GROUP BY k.user_id, k.work_date
  ),
  -- The office hours on the clock: approved, closed sessions on the office job or on no job.
  sess AS (
    SELECT s.user_id, s.work_date,
           extract(epoch FROM s.clocked_in_at)::numeric AS t_in,
           extract(epoch FROM s.clocked_out_at)::numeric AS t_out
    FROM public.clock_sessions s
    JOIN mode m ON m.user_id = s.user_id AND m.work_date = s.work_date
    WHERE s.approved_at IS NOT NULL AND s.rejected_at IS NULL AND s.revoked_at IS NULL
      AND s.clocked_out_at IS NOT NULL AND s.clocked_out_at > s.clocked_in_at
      AND s.bid_id IS NULL
      AND (s.job_ledger_id IS NULL OR s.job_ledger_id = v_office)
  ),
  -- Five-minute stretches of those sessions, on the grid the kept times use. A stretch that holds a clock in
  -- starts a new run, so a clock stop empties the hand.
  slot AS (
    SELECT x.user_id, x.work_date, x.slot_at,
           LEAST(300, SUM(x.on_clock)) AS on_clock,
           bool_or(x.starts) AS starts
    FROM (
      SELECT s.user_id, s.work_date, g.slot_at,
             LEAST(s.t_out, g.slot_at + 300) - GREATEST(s.t_in, g.slot_at) AS on_clock,
             s.t_in >= g.slot_at AS starts
      FROM sess s
      CROSS JOIN LATERAL generate_series(
        (floor(s.t_in / 300) * 300)::bigint, (floor((s.t_out - 0.001) / 300) * 300)::bigint, 300
      ) AS g(slot_at)
    ) x
    WHERE x.on_clock > 0
    GROUP BY x.user_id, x.work_date, x.slot_at
  ),
  -- Where each kept bid was seen, a stretch at a time.
  pairs AS (
    SELECT k.user_id, k.work_date, k.bid_id, k.changed,
           CASE WHEN jsonb_typeof(p.value -> 0) = 'number' AND jsonb_typeof(p.value -> 1) = 'number'
                THEN (floor((p.value ->> 0)::numeric / 300) * 300)::bigint END AS slot_at,
           CASE WHEN jsonb_typeof(p.value -> 0) = 'number' AND jsonb_typeof(p.value -> 1) = 'number'
                THEN LEAST(300, GREATEST(0, (p.value ->> 1)::numeric)) END AS secs
    FROM kept k
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN k.timed THEN k.seen ELSE '[]'::jsonb END) AS p(value)
  ),
  seen_one AS (
    SELECT pr.user_id, pr.work_date, pr.bid_id, bool_or(pr.changed) AS changed, pr.slot_at,
           LEAST(300, SUM(pr.secs)) AS secs
    FROM pairs pr
    WHERE pr.slot_at IS NOT NULL AND pr.secs > 0
    GROUP BY pr.user_id, pr.work_date, pr.bid_id, pr.slot_at
  ),
  -- Held to the stretches on the clock: a stretch never gives out more than it holds.
  seen_fit AS (
    SELECT q.user_id, q.work_date, q.bid_id, q.changed, q.slot_at,
           q.secs * LEAST(1, s.on_clock / SUM(q.secs) OVER (PARTITION BY q.user_id, q.work_date, q.slot_at)) AS secs
    FROM seen_one q
    JOIN slot s ON s.user_id = q.user_id AND s.work_date = q.work_date AND s.slot_at = q.slot_at
  ),
  slot_tot AS (
    SELECT f.user_id, f.work_date, f.slot_at, SUM(f.secs) AS seen
    FROM seen_fit f GROUP BY f.user_id, f.work_date, f.slot_at
  ),
  -- The bid that takes the hand in a stretch: a changed bid seen in it, the one seen longest where there are two.
  slot_hand AS (
    SELECT DISTINCT ON (f.user_id, f.work_date, f.slot_at) f.user_id, f.work_date, f.slot_at, f.bid_id
    FROM seen_fit f
    WHERE f.changed
    ORDER BY f.user_id, f.work_date, f.slot_at, f.secs DESC, f.bid_id
  ),
  -- The bid in hand, stretch by stretch: it holds the hand until another changed bid is seen or the clock stops
  -- (P1 to P3). The unseen seconds of a stretch go to the hand at its end.
  runs AS (
    SELECT s.user_id, s.work_date, s.slot_at,
           GREATEST(0, s.on_clock - COALESCE(t.seen, 0)) AS unseen,
           h.bid_id AS seen_hand,
           SUM(CASE WHEN s.starts THEN 1 ELSE 0 END) OVER (PARTITION BY s.user_id, s.work_date ORDER BY s.slot_at) AS run
    FROM slot s
    LEFT JOIN slot_tot t ON t.user_id = s.user_id AND t.work_date = s.work_date AND t.slot_at = s.slot_at
    LEFT JOIN slot_hand h ON h.user_id = s.user_id AND h.work_date = s.work_date AND h.slot_at = s.slot_at
  ),
  holds AS (
    SELECT r.user_id, r.work_date, r.slot_at, r.unseen, r.seen_hand, r.run,
           COUNT(r.seen_hand) OVER (PARTITION BY r.user_id, r.work_date, r.run ORDER BY r.slot_at) AS hold
    FROM runs r
  ),
  held AS (
    SELECT h.user_id, h.work_date, h.unseen,
           first_value(h.seen_hand) OVER (PARTITION BY h.user_id, h.work_date, h.run, h.hold ORDER BY h.slot_at) AS hand
    FROM holds h
  ),
  on_tot AS (
    SELECT s.user_id, s.work_date, SUM(s.on_clock) AS on_clock FROM slot s GROUP BY s.user_id, s.work_date
  ),
  un_tot AS (
    SELECT h.user_id, h.work_date, SUM(h.unseen) AS unseen FROM held h GROUP BY h.user_id, h.work_date
  ),
  -- What the bids added by hand take: on a day with times, out of every unseen second alike (Q2). On an older
  -- day, out of what the seen time leaves of the hours on the clock.
  room AS (
    SELECT m.user_id, m.work_date, m.has_times, m.seen_only, m.said,
           COALESCE(o.on_clock, 0) AS on_clock,
           CASE WHEN m.has_times THEN COALESCE(u.unseen, 0)
                ELSE GREATEST(0, COALESCE(o.on_clock, 0) - LEAST(m.seen_only, COALESCE(o.on_clock, 0))) END AS free
    FROM mode m
    LEFT JOIN on_tot o ON o.user_id = m.user_id AND o.work_date = m.work_date
    LEFT JOIN un_tot u ON u.user_id = m.user_id AND u.work_date = m.work_date
  ),
  share AS (
    SELECT r.user_id, r.work_date, r.has_times, r.seen_only, r.on_clock,
           CASE WHEN r.said > 0 THEN LEAST(1, r.free / r.said) ELSE 0 END AS said_fit,
           CASE WHEN r.free > 0 THEN LEAST(1, r.said / r.free) ELSE 0 END AS taken
    FROM room r
  ),
  parts AS (
    -- Seen on the clock, on a day with times.
    SELECT f.user_id, f.work_date, f.bid_id, f.secs AS secs FROM seen_fit f
    UNION ALL
    -- Held by the hand, less the share the added bids took.
    SELECT h.user_id, h.work_date, h.hand, h.unseen * (1 - sh.taken)
    FROM held h JOIN share sh ON sh.user_id = h.user_id AND sh.work_date = h.work_date
    WHERE h.hand IS NOT NULL
    UNION ALL
    -- Said by the person, cut to the room the day has.
    SELECT k.user_id, k.work_date, k.bid_id, k.said_seconds * sh.said_fit
    FROM kept k JOIN share sh ON sh.user_id = k.user_id AND sh.work_date = k.work_date
    WHERE k.by_hand
    UNION ALL
    -- An older day: the seconds the app saw, held to the hours on the clock.
    SELECT k.user_id, k.work_date, k.bid_id,
           k.seen_seconds * LEAST(1, sh.on_clock / NULLIF(sh.seen_only, 0))
    FROM kept k JOIN share sh ON sh.user_id = k.user_id AND sh.work_date = k.work_date
    WHERE NOT sh.has_times AND NOT k.by_hand AND k.seen_seconds > 0
  ),
  split AS (
    SELECT pt.user_id, pt.work_date, pt.bid_id, round(SUM(pt.secs))::integer AS seconds
    FROM parts pt
    WHERE pt.bid_id = ANY (p_bid_ids)
    GROUP BY pt.user_id, pt.work_date, pt.bid_id
  ),
  -- The other kind: hours clocked straight onto a bid, as Bid Costs reads them today (loadTeamLaborDataForBids).
  -- A crew row's percent of the day, times the day's hours: a salaried person's own week, else the recorded hours
  -- of the last two years, by the person's id first and by the name after.
  crew AS (
    SELECT c.bid_id, pb.person_id, pb.person_name, pb.work_date::date AS work_date,
           CASE WHEN jsonb_typeof(a.value -> 'pct') = 'number' THEN (a.value ->> 'pct')::numeric ELSE 0 END AS pct
    FROM public.people_crew_bids pb
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(pb.bid_assignments) = 'array' THEN pb.bid_assignments ELSE '[]'::jsonb END
    ) AS a(value)
    CROSS JOIN LATERAL (
      SELECT CASE WHEN (a.value ->> 'bid_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                  THEN (a.value ->> 'bid_id')::uuid END AS bid_id
    ) c
    WHERE c.bid_id = ANY (p_bid_ids)
  ),
  hrs AS MATERIALIZED (
    SELECT r.person_id, r.person_name, r.work_date::date AS work_date, r.hours
    FROM public.people_hours_recorded r
    WHERE EXISTS (SELECT 1 FROM crew)
      AND r.work_date >= (public.app_today() - interval '2 years')::date
  ),
  hrs_id AS (
    SELECT DISTINCT ON (h.person_id, h.work_date) h.person_id, h.work_date, h.hours
    FROM hrs h WHERE h.person_id IS NOT NULL
    ORDER BY h.person_id, h.work_date, h.person_name DESC
  ),
  hrs_name AS (
    SELECT DISTINCT ON (h.person_name, h.work_date) h.person_name, h.work_date, h.hours
    FROM hrs h WHERE h.person_name IS NOT NULL
    ORDER BY h.person_name, h.work_date, h.hours DESC
  ),
  clocked AS (
    SELECT cr.bid_id, cr.person_id, cr.person_name, cr.work_date,
           (CASE WHEN COALESCE(cfg.is_salary, false)
                 THEN public.salaried_hours_on(cfg.salaried_week_hours, cr.work_date)
                 ELSE COALESCE(hi.hours, hn.hours, 0) END) * cr.pct / 100.0 AS hours
    FROM crew cr
    LEFT JOIN LATERAL (
      SELECT c.is_salary, c.salaried_week_hours
      FROM public.people_pay_config c
      WHERE (cr.person_id IS NOT NULL AND c.person_id = cr.person_id) OR c.person_name = cr.person_name
      ORDER BY (cr.person_id IS NOT NULL AND c.person_id IS NOT DISTINCT FROM cr.person_id) DESC
      LIMIT 1
    ) cfg ON true
    LEFT JOIN hrs_id hi ON cr.person_id IS NOT NULL AND hi.person_id = cr.person_id AND hi.work_date = cr.work_date
    LEFT JOIN hrs_name hn ON hn.person_name = cr.person_name AND hn.work_date = cr.work_date
  )
  SELECT 'split'::text, sp.bid_id, sp.user_id, f.person_id, f.person_name, sp.work_date, sp.seconds,
         CASE WHEN m.has_times THEN 'timed' ELSE 'seen_only' END
  FROM split sp
  JOIN folk f ON f.user_id = sp.user_id
  JOIN mode m ON m.user_id = sp.user_id AND m.work_date = sp.work_date
  WHERE sp.seconds > 0
  UNION ALL
  SELECT 'clocked'::text, c.bid_id, max(pe.account_user_id::text)::uuid, c.person_id, c.person_name, c.work_date,
         round(SUM(c.hours) * 3600)::integer, 'clocked'::text
  FROM clocked c
  LEFT JOIN public.people pe ON pe.id = c.person_id
  GROUP BY c.bid_id, c.person_id, c.person_name, c.work_date
  HAVING round(SUM(c.hours) * 3600) > 0;
END;
$$;

COMMENT ON FUNCTION app_private.bid_hours_core(uuid[]) IS
  'The hours of the bids asked, a person a day (punch list #475): kind split is a day''s office hours shared over the bids the person kept (the bid in hand keeps the clock), kind clocked is the hours clocked straight onto the bid. No dollars. It does not ask who its caller is: only public.list_bid_hours() calls it, the API does not serve this schema, and a request that names it in its path is refused.';

REVOKE ALL ON FUNCTION app_private.bid_hours_core(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_private.bid_hours_core(uuid[]) TO authenticated, service_role;

-- The door. SECURITY INVOKER: the read of bids runs under the caller's own policies, so a person gets hours only
-- for a bid they can open, by whatever the rules on bids say that day.
CREATE OR REPLACE FUNCTION public.list_bid_hours(p_bid_ids uuid[])
RETURNS TABLE (
  kind text,
  bid_id uuid,
  user_id uuid,
  person_id uuid,
  person_name text,
  work_date date,
  seconds integer,
  basis text
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_ids uuid[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in to read a bid''s hours.' USING ERRCODE = '42501';
  END IF;
  -- A digital twin reads bids as its role does, and is answered nothing about a person's time.
  IF public.is_digital_twin() THEN
    RETURN;
  END IF;
  IF p_bid_ids IS NULL OR cardinality(p_bid_ids) = 0 THEN
    RETURN;
  END IF;
  IF cardinality(p_bid_ids) > 500 THEN
    RAISE EXCEPTION 'Ask for 500 bids at most.' USING ERRCODE = '22023';
  END IF;
  SELECT array_agg(b.id) INTO v_ids FROM public.bids b WHERE b.id = ANY (p_bid_ids);
  IF v_ids IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY SELECT c.kind, c.bid_id, c.user_id, c.person_id, c.person_name, c.work_date, c.seconds, c.basis
               FROM app_private.bid_hours_core(v_ids) c;
END;
$$;

COMMENT ON FUNCTION public.list_bid_hours(uuid[]) IS
  'A bid''s hours, a person a day, for the bids the caller can open (punch list #475): the office hours split onto the bid (kind split, basis timed or seen_only) and the hours clocked straight onto it (kind clocked). Hours only, no dollars and no wage. A digital twin is answered nothing. At most 500 bids a call.';

REVOKE ALL ON FUNCTION public.list_bid_hours(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_bid_hours(uuid[]) TO authenticated;
