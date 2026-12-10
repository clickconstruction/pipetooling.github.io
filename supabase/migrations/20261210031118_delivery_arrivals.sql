SET lock_timeout = '3s';

-- Punch list #502, PR 3a: what an arrival keeps, and the functions the phone's press calls.
--
-- A delivery had a day and no arrival: when the truck came nothing kept the hour, where it was dropped, or whether
-- all of it came. The owner's picks of 2026-12-08: the person on the job says All of it is here or Some is missing,
-- the press keeps the time and where they stand, and the work the load held is free to start.
--
-- What this file makes:
--   1. delivery_arrivals: one row a press. A load comes from one of two places, a delivery wait on a GC project's
--      schedule or the ordered lines of a job's order log, so a row names its wait or its lines, and always its job.
--   2. delivery_can_touch_job(job): who may say a load came. The site ledger's rule for "anyone on the job", written
--      so that a function running as its owner can ask it (see the note above it).
--   3. delivery_loads_for_job(job): the job's loads due today or overdue and not in, for the Job Mode card.
--   4. delivery_arrive(...): the press. It keeps the arrival, and on All of it is here marks the wait in or the lines
--      delivered. On Some is missing it changes neither, so the work stays held.
--   5. delivery_arrival_set_ticket(arrival, ticket): the ticket's photo, tied to the arrival by the person who
--      pressed, the day they pressed.
--
-- What it does not do. It lands no row on the site's ledger: the card's call 5 (All of it is here lands the lines of
-- a purchase order of ours in Unsorted) needs the ledger's own landing path and is a later PR. It tells nobody.
--
-- Safe for the client already live: everything here is new, and the live client calls none of it. No row of any
-- table in use changes until a screen calls delivery_arrive, which is PR 3b. One table is made, so the four fence
-- calls close the file. The new foreign keys take a brief lock on jobs_ledger, users, projects, gc_schedule_waits
-- and counter_tickets. Idempotent: IF NOT EXISTS, OR REPLACE, DROP POLICY IF EXISTS.
-- Doc: docs/migrations/20261210031118_delivery_arrivals.md.

-- ───────────────────────────────────────────────────────────────────────────────────────────────────
-- 1) What an arrival keeps.
CREATE TABLE IF NOT EXISTS public.delivery_arrivals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Where the load is kept: a delivery wait on a GC project's schedule, or ordered lines of a job's order log.
  source text NOT NULL
    CONSTRAINT delivery_arrivals_source_known CHECK (source IN ('wait', 'order')),
  -- A wait's own row. Empty for an order.
  wait_id uuid REFERENCES public.gc_schedule_waits(id) ON DELETE CASCADE,
  -- An order's lines on the log (bid_procurement_items.id), in id order. Empty for a wait.
  line_ids uuid[] NOT NULL DEFAULT '{}',
  -- The GC project a wait is on. Empty for an order.
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  -- The job on the ledger, for both sources: a wait's is its project's billing job, an order's the job made from its bid.
  job_id uuid NOT NULL REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  -- The instant of the press, and the day it fell on in the company's calendar.
  arrived_at timestamptz NOT NULL DEFAULT now(),
  arrived_on date NOT NULL DEFAULT public.app_today(),
  -- All of it is here, or Some is missing.
  answer text NOT NULL
    CONSTRAINT delivery_arrivals_answer_known CHECK (answer IN ('all', 'short')),
  -- What is missing, in the person's words. Only on Some is missing, and it may be left empty there.
  missing text
    CONSTRAINT delivery_arrivals_missing_said CHECK (missing IS NULL OR (answer = 'short' AND length(btrim(missing)) BETWEEN 1 AND 300)),
  -- Where the person stood, as the phone gave it. All three empty when the phone gave no place.
  lat double precision,
  lng double precision,
  accuracy_m double precision,
  -- The ticket's photo, taken with the Ticket press's camera (counter_tickets). Empty until the photo.
  ticket_id uuid REFERENCES public.counter_tickets(id) ON DELETE SET NULL,
  -- Who pressed, and their name as it stood.
  by_user uuid REFERENCES public.users(id) ON DELETE SET NULL,
  by_name text NOT NULL DEFAULT ''
    CONSTRAINT delivery_arrivals_by_name_short CHECK (length(by_name) <= 120),
  created_at timestamptz NOT NULL DEFAULT now(),
  -- A wait names its row and its project and no lines. An order names its lines, 1 to 200 with none empty, and no wait.
  CONSTRAINT delivery_arrivals_source_shape CHECK (
    (source = 'wait' AND wait_id IS NOT NULL AND project_id IS NOT NULL AND cardinality(line_ids) = 0)
    OR (source = 'order' AND wait_id IS NULL AND project_id IS NULL AND cardinality(line_ids) BETWEEN 1 AND 200 AND array_position(line_ids, NULL) IS NULL)
  ),
  -- No place, or a whole one. Each branch names what is empty and what is not, so a half place never reads as unknown.
  CONSTRAINT delivery_arrivals_place_whole CHECK (
    (lat IS NULL AND lng IS NULL AND accuracy_m IS NULL)
    OR (lat IS NOT NULL AND lng IS NOT NULL AND lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180
        AND (accuracy_m IS NULL OR (accuracy_m >= 0 AND accuracy_m < 10000000)))
  )
);

COMMENT ON TABLE public.delivery_arrivals IS
  'Punch list #502: one row for each time a person on a job said a delivery came. The load is a delivery wait on a GC project''s schedule (wait_id, project_id) or ordered lines of the job''s order log (line_ids), and the row always names the job. It keeps the instant and the company''s day, All of it is here or Some is missing with the words for what is missing, where the person stood when the phone gave a place, the ticket''s photo and who pressed. Written only by delivery_arrive and delivery_arrival_set_ticket. The office and the estimators read every row, and a person reads the rows of a job they may take a delivery on.';
COMMENT ON COLUMN public.delivery_arrivals.line_ids IS
  'An order''s lines on the order log (bid_procurement_items.id), sorted and with no repeats, as delivery_arrive keeps them. Empty for a wait. No foreign key: a line deleted later leaves its id here.';
COMMENT ON COLUMN public.delivery_arrivals.arrived_on IS
  'The day the press fell on in the company''s calendar (app_today() at the press). The list reads this, never the first ten characters of arrived_at.';
COMMENT ON COLUMN public.delivery_arrivals.ticket_id IS
  'The supply house ticket photographed for this arrival (counter_tickets.id, the id the Ticket press mints on the phone). Set by delivery_arrival_set_ticket once the ticket''s row is sent.';

CREATE INDEX IF NOT EXISTS delivery_arrivals_job_idx ON public.delivery_arrivals (job_id, arrived_at DESC);
CREATE INDEX IF NOT EXISTS delivery_arrivals_wait_idx ON public.delivery_arrivals (wait_id, arrived_at DESC) WHERE wait_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS delivery_arrivals_day_idx ON public.delivery_arrivals (arrived_on DESC, arrived_at DESC);
CREATE INDEX IF NOT EXISTS delivery_arrivals_project_idx ON public.delivery_arrivals (project_id) WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS delivery_arrivals_ticket_idx ON public.delivery_arrivals (ticket_id) WHERE ticket_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS delivery_arrivals_by_user_idx ON public.delivery_arrivals (by_user) WHERE by_user IS NOT NULL;

-- ───────────────────────────────────────────────────────────────────────────────────────────────────
-- 2) Who may say a load came: anyone on the job, and the office (the card's call 2).
--
-- The site ledger asks on_site_can_touch_job(job), which is SECURITY INVOKER on purpose: its first branch reads
-- jobs_ledger under the caller's own row policies. The functions below must read the schedule's waits and the order
-- log, which a helper cannot, so they run as their owner, and inside one that branch says yes to every job
-- (20261207080600_box_reach.sql says the same). So the rule is written out here from the pieces jobs_ledger's own
-- policies are made of, each of which reads the caller from auth.uid() and none of which reads jobs_ledger as the
-- caller:
--   * the office (is_office_staff: a dev, a leader, an assistant, the controller) on every job;
--   * anyone on the job's team list, which is on_site_can_touch_job's second branch;
--   * a primary on a job they are the account manager of (primary_scope_jobs_ledger);
--   * anyone else on the job's crew or its schedule this week or last (helper_on_job), a helper or a subcontractor
--     with a block on it (subcontractor_can_read_jobs_ledger_row), or with a clock session of their own on it;
--   * and nobody who still owes the job a paper (job_shut_to_me), a digital twin or an archived account.
-- A change to who reads a job's row in jobs_ledger does not reach this function by itself: restate it with that change.
CREATE OR REPLACE FUNCTION public.delivery_can_touch_job(p_job_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
  SELECT auth.uid() IS NOT NULL
    AND p_job_id IS NOT NULL
    AND NOT public.is_digital_twin()
    AND NOT public.caller_is_archived()
    AND EXISTS (SELECT 1 FROM public.jobs_ledger j WHERE j.id = p_job_id)
    AND (
      public.is_office_staff()
      OR EXISTS (SELECT 1 FROM public.jobs_ledger_team_members m WHERE m.job_id = p_job_id AND m.user_id = auth.uid())
      OR CASE
           WHEN public.is_primary() THEN public.primary_can_access_job(p_job_id)
           ELSE public.helper_on_job(p_job_id)
             OR public.subcontractor_can_read_jobs_ledger_row(p_job_id)
             OR EXISTS (SELECT 1 FROM public.clock_sessions cs WHERE cs.job_ledger_id = p_job_id AND cs.user_id = auth.uid())
         END
    )
    AND NOT public.job_shut_to_me(p_job_id)
$fn$;

COMMENT ON FUNCTION public.delivery_can_touch_job(uuid) IS
  'Punch list #502: whether the signed-in user may say a delivery came on this job, and so read the job''s arrivals. The office on every job; anyone on the job''s team list; a primary on a job they are the account manager of; anyone else on its crew or schedule this week or last, or with a clock session of their own on it. Never someone who still owes the job a paper, a digital twin or an archived account. It is on_site_can_touch_job written for a function that runs as its owner, where that one says yes to every job.';
REVOKE EXECUTE ON FUNCTION public.delivery_can_touch_job(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delivery_can_touch_job(uuid) TO authenticated;

-- ───────────────────────────────────────────────────────────────────────────────────────────────────
-- 3) The table's rules. The office and the estimators read every row, which is the hour on the Deliveries tab. A
--    person reads the rows of a job they may take a delivery on. Nobody but a dev writes a row directly: the press
--    writes through delivery_arrive. A digital twin reads none.
ALTER TABLE public.delivery_arrivals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS delivery_arrivals_select ON public.delivery_arrivals;
CREATE POLICY delivery_arrivals_select ON public.delivery_arrivals FOR SELECT TO authenticated
  USING (
    (SELECT public.is_office_or_estimator() AND NOT public.is_digital_twin())
    OR public.delivery_can_touch_job(job_id)
  );

DROP POLICY IF EXISTS delivery_arrivals_dev_insert ON public.delivery_arrivals;
CREATE POLICY delivery_arrivals_dev_insert ON public.delivery_arrivals FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_dev()));
DROP POLICY IF EXISTS delivery_arrivals_dev_update ON public.delivery_arrivals;
CREATE POLICY delivery_arrivals_dev_update ON public.delivery_arrivals FOR UPDATE TO authenticated
  USING ((SELECT public.is_dev())) WITH CHECK ((SELECT public.is_dev()));
DROP POLICY IF EXISTS delivery_arrivals_dev_delete ON public.delivery_arrivals;
CREATE POLICY delivery_arrivals_dev_delete ON public.delivery_arrivals FOR DELETE TO authenticated
  USING ((SELECT public.is_dev()));

REVOKE ALL ON public.delivery_arrivals FROM anon;
REVOKE ALL ON public.delivery_arrivals FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.delivery_arrivals TO authenticated;

-- ───────────────────────────────────────────────────────────────────────────────────────────────────
-- 4) The bid whose order log is this job's. The office's list gives a bid's lines to the newest job made from the
--    bid (newestJobByBid, src/lib/materials/deliveryLoads.ts), so an older job of the same bid has no lines here.
--    Internal: the two functions below call it as their owner, and no signed-in caller may.
CREATE OR REPLACE FUNCTION public.delivery_order_bid_of_job(p_job_id uuid)
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
  SELECT j.bid_id
  FROM public.jobs_ledger j
  WHERE j.id = p_job_id
    AND j.bid_id IS NOT NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.jobs_ledger n
      WHERE n.bid_id = j.bid_id
        AND (COALESCE(n.created_at, '-infinity'::timestamptz), n.id) > (COALESCE(j.created_at, '-infinity'::timestamptz), j.id)
    )
$fn$;

COMMENT ON FUNCTION public.delivery_order_bid_of_job(uuid) IS
  'Punch list #502, internal: the bid whose order log is this job''s, which is the job''s bid when the job is the newest made from it. Null otherwise. Called by delivery_loads_for_job and delivery_arrive as their owner; no signed-in caller runs it.';
REVOKE EXECUTE ON FUNCTION public.delivery_order_bid_of_job(uuid) FROM PUBLIC, anon, authenticated;

-- ───────────────────────────────────────────────────────────────────────────────────────────────────
-- 5) The job's loads due today or overdue and not in, for the Job Mode card (arrivingToday in deliveriesByDay.ts).
--    Today is the company's day. An array, each element:
--      source       'wait' or 'order'
--      wait_id      the wait's row, or null
--      line_ids     an order's lines, or []
--      project_id   the GC project of a wait, or null
--      title        what is coming
--      from         who brings it: the name typed on the wait, or the one supply house an order's lines name. Null
--                   when none is named.
--      expected_on  the day it is due
--      short        null, or the last press on it when that press said Some is missing: { missing, at, by }
--    It hands back no money, no other job's rows, and [] to anyone who may not take a delivery on the job.
--
--    A load is left out once it is in: the wait's done_on or the lines' delivered_on, which All of it is here sets in
--    the same transaction as its row. So a load the office puts back to not in is asked about again.
CREATE OR REPLACE FUNCTION public.delivery_loads_for_job(p_job_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
DECLARE
  v_today date := public.app_today();
  v_bid uuid;
  v_out jsonb;
BEGIN
  IF p_job_id IS NULL OR NOT public.delivery_can_touch_job(p_job_id) THEN
    RETURN '[]'::jsonb;
  END IF;
  v_bid := public.delivery_order_bid_of_job(p_job_id);

  WITH wait_loads AS (
    -- A delivery wait of the GC project this job bills. A project that closed or was lost is left out, as on the list.
    SELECT 'wait'::text AS source,
           w.id AS wait_id,
           '{}'::uuid[] AS line_ids,
           w.project_id,
           btrim(w.title) AS title,
           NULLIF(btrim(w.who), '') AS who,
           w.expected_on,
           w.id AS sort_id
    FROM public.gc_projects g
    JOIN public.gc_schedule_waits w ON w.project_id = g.project_id
    WHERE g.billing_job_id = p_job_id
      AND g.closed_on IS NULL
      AND g.lost_on IS NULL
      AND w.kind = 'delivery'
      AND w.done_on IS NULL
      AND w.expected_on <= v_today
  ),
  lines AS (
    -- The ordered lines of the job's order log, each named as the list names it (lineName): the words typed on the
    -- log, else its product from the bid's submittals, else its tag. A line with words of its own is not looked up,
    -- so it names no house, as on the list (orderLineFacts reads the lines with no words alone).
    SELECT l.id,
           l.expected_on,
           l.sort_order,
           l.created_at,
           NULLIF(lower(btrim(l.po_ref, E' \t\n\r')), '') AS po,
           COALESCE(
             NULLIF(btrim(l.label), ''),
             CASE WHEN l.part_key IS NOT NULL THEN part.name ELSE item.name END,
             NULLIF(btrim(l.tag), ''),
             'A line on the order log'
           ) AS name,
           CASE WHEN l.part_key IS NOT NULL THEN part.house ELSE item.house END AS house
    FROM public.bid_procurement_items l
    LEFT JOIN LATERAL (
      -- A part's line: the part with its key, the one on the newest revision.
      SELECT NULLIF(btrim(p.label), '') AS name, NULLIF(btrim(h.name), '') AS house
      FROM public.bid_submittal_item_parts p
      LEFT JOIN public.bid_submittal_items i ON i.id = p.item_id
      LEFT JOIN public.bid_submittals s ON s.id = i.submittal_id
      LEFT JOIN public.supply_houses h ON h.id = p.supply_house_id
      WHERE btrim(l.label) = ''
        AND l.part_key IS NOT NULL
        AND p.bid_id = l.bid_id
        AND p.procure_key = l.part_key
      ORDER BY COALESCE(s.rev_number, -1) DESC, p.id
      LIMIT 1
    ) part ON true
    LEFT JOIN LATERAL (
      -- A tag's line: the newest revision that carries the tag. What was submitted, else what was specified.
      SELECT COALESCE(
               NULLIF(concat_ws(' ', NULLIF(btrim(i.submitted_manufacturer), ''), NULLIF(btrim(i.submitted_model), '')), ''),
               NULLIF(btrim(i.submitted_label), ''),
               NULLIF(concat_ws(' ', NULLIF(btrim(i.specified_manufacturer), ''), NULLIF(btrim(i.specified_model), '')), ''),
               NULLIF(btrim(i.specified_description), '')
             ) AS name,
             NULLIF(btrim(h.name), '') AS house
      FROM public.bid_submittal_items i
      JOIN public.bid_submittals s ON s.id = i.submittal_id
      LEFT JOIN public.supply_houses h ON h.id = i.supply_house_id
      WHERE btrim(l.label) = ''
        AND l.part_key IS NULL
        AND NULLIF(btrim(l.tag), '') IS NOT NULL
        AND s.bid_id = l.bid_id
        AND btrim(i.tag) = btrim(l.tag)
      ORDER BY s.rev_number DESC, i.id
      LIMIT 1
    ) item ON true
    WHERE v_bid IS NOT NULL
      AND l.bid_id = v_bid
      AND l.ordered_on IS NOT NULL
      AND l.delivered_on IS NULL
      AND l.expected_on <= v_today
  ),
  order_loads AS (
    -- One load is one purchase order's lines due the same day, and a line with no number is a load of its own
    -- (orderLoads). The first line names it, and the house is named only when every line that names one names the same.
    SELECT 'order'::text AS source,
           NULL::uuid AS wait_id,
           array_agg(l.id ORDER BY l.id) AS line_ids,
           NULL::uuid AS project_id,
           (array_agg(l.name ORDER BY l.sort_order, l.created_at, l.id))[1]
             || CASE WHEN count(*) > 1 THEN ' and ' || (count(*) - 1)::text || ' more' ELSE '' END AS title,
           CASE WHEN count(DISTINCT l.house) = 1 THEN min(l.house) END AS who,
           l.expected_on,
           (array_agg(l.id ORDER BY l.sort_order, l.created_at, l.id))[1] AS sort_id
    FROM lines l
    GROUP BY COALESCE('po:' || l.po, 'line:' || l.id::text), l.expected_on
  ),
  loads AS (
    SELECT * FROM wait_loads
    UNION ALL
    SELECT * FROM order_loads
  )
  SELECT COALESCE(
           jsonb_agg(
             jsonb_build_object(
               'source', o.source,
               'wait_id', o.wait_id,
               'line_ids', to_jsonb(o.line_ids),
               'project_id', o.project_id,
               'title', o.title,
               'from', o.who,
               'expected_on', o.expected_on,
               'short', said.short
             )
             ORDER BY o.expected_on, o.title, o.sort_id
           ),
           '[]'::jsonb
         )
  INTO v_out
  FROM loads o
  LEFT JOIN LATERAL (
    -- The last press on this load, when it said Some is missing.
    SELECT CASE WHEN a.answer = 'short'
                THEN jsonb_build_object('missing', a.missing, 'at', a.arrived_at, 'by', NULLIF(a.by_name, ''))
           END AS short
    FROM public.delivery_arrivals a
    WHERE a.job_id = p_job_id
      AND (
        (o.source = 'wait' AND a.wait_id = o.wait_id)
        OR (o.source = 'order' AND a.source = 'order' AND a.line_ids && o.line_ids)
      )
    ORDER BY a.arrived_at DESC, a.id DESC
    LIMIT 1
  ) said ON true;

  RETURN v_out;
END
$fn$;

COMMENT ON FUNCTION public.delivery_loads_for_job(uuid) IS
  'Punch list #502: one job''s deliveries due today or overdue and not in, on the company''s day, as a JSON array for the Job Mode card. From the delivery waits of the GC project the job bills and from the ordered lines of the job''s order log, one load a purchase order and day. Each has source, wait_id or line_ids, project_id, title, from, expected_on, and short (the last press when it said Some is missing: missing, at, by). No money and no other job''s rows. Answers [] to anyone who may not take a delivery on the job (delivery_can_touch_job), a digital twin and an archived account among them.';
REVOKE EXECUTE ON FUNCTION public.delivery_loads_for_job(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delivery_loads_for_job(uuid) TO authenticated;

-- ───────────────────────────────────────────────────────────────────────────────────────────────────
-- 6) The press. It keeps the arrival under the caller's own id and name, and on All of it is here marks the wait in
--    (done_on, which frees the work it held) or the lines delivered (delivered_on), on the company's day. On Some is
--    missing it changes neither.
--
--    The same press sent twice answers the row it made the first time: All of it is here by the same person the same
--    day, or Some is missing with the same words within ten minutes. A phone that lost the answer asks again safely.
--    A place that is not a whole one (a latitude with no longitude, a number off the globe) is kept as no place, so a
--    bad reading never stops the press.
CREATE OR REPLACE FUNCTION public.delivery_arrive(
  p_job_id uuid,
  p_source text,
  p_wait_id uuid,
  p_line_ids uuid[],
  p_answer text,
  p_missing text DEFAULT NULL,
  p_lat double precision DEFAULT NULL,
  p_lng double precision DEFAULT NULL,
  p_accuracy_m double precision DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := public.app_today();
  v_id uuid;
  v_name text;
  v_project uuid;
  v_done date;
  v_bid uuid;
  v_lines uuid[] := '{}';
  v_found integer;
  v_in integer;
  v_unordered integer;
  v_missing text;
  v_lat double precision;
  v_lng double precision;
  v_accuracy double precision;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to say a delivery is here.' USING ERRCODE = 'P0001';
  END IF;
  -- A definer passes the read-only blocks, the twin fence and the archived seal, so each is said here before the write.
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'A training account cannot say a delivery is here.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot say a delivery is here.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'An archived account cannot say a delivery is here.' USING ERRCODE = '42501';
  END IF;
  IF p_job_id IS NULL OR NOT public.delivery_can_touch_job(p_job_id) THEN
    RAISE EXCEPTION 'You are not on this job, so its delivery is not yours to take in.' USING ERRCODE = '42501';
  END IF;
  IF p_answer IS NULL OR p_answer NOT IN ('all', 'short') THEN
    RAISE EXCEPTION 'Say that all of it is here, or that some is missing.' USING ERRCODE = '22023';
  END IF;
  v_missing := CASE WHEN p_answer = 'short' THEN NULLIF(left(btrim(COALESCE(p_missing, '')), 300), '') END;

  IF p_source = 'wait' THEN
    IF p_wait_id IS NULL THEN
      RAISE EXCEPTION 'Name the delivery that came.' USING ERRCODE = '22023';
    END IF;
    SELECT w.project_id, w.done_on INTO v_project, v_done
    FROM public.gc_schedule_waits w
    JOIN public.gc_projects g ON g.project_id = w.project_id
    WHERE w.id = p_wait_id AND w.kind = 'delivery' AND g.billing_job_id = p_job_id
    FOR UPDATE OF w;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'That delivery is not on this job.' USING ERRCODE = 'P0002';
    END IF;
    IF v_done IS NOT NULL THEN
      IF p_answer = 'all' THEN
        SELECT a.id INTO v_id
        FROM public.delivery_arrivals a
        WHERE a.wait_id = p_wait_id AND a.by_user = v_uid AND a.answer = 'all' AND a.arrived_on = v_today
        ORDER BY a.arrived_at DESC
        LIMIT 1;
        IF v_id IS NOT NULL THEN
          RETURN v_id;
        END IF;
      END IF;
      RAISE EXCEPTION 'That delivery is already in.' USING ERRCODE = 'P0001';
    END IF;
    IF p_answer = 'short' THEN
      SELECT a.id INTO v_id
      FROM public.delivery_arrivals a
      WHERE a.wait_id = p_wait_id AND a.by_user = v_uid AND a.answer = 'short'
        AND a.missing IS NOT DISTINCT FROM v_missing AND a.arrived_at > now() - interval '10 minutes'
      ORDER BY a.arrived_at DESC
      LIMIT 1;
      IF v_id IS NOT NULL THEN
        RETURN v_id;
      END IF;
    END IF;
  ELSIF p_source = 'order' THEN
    SELECT COALESCE(array_agg(DISTINCT x.id ORDER BY x.id), '{}'::uuid[]) INTO v_lines
    FROM unnest(COALESCE(p_line_ids, '{}'::uuid[])) AS x(id)
    WHERE x.id IS NOT NULL;
    IF cardinality(v_lines) = 0 THEN
      RAISE EXCEPTION 'Name the lines that came.' USING ERRCODE = '22023';
    END IF;
    IF cardinality(v_lines) > 200 THEN
      RAISE EXCEPTION 'That is more lines than one delivery takes. Take it in as two.' USING ERRCODE = '22023';
    END IF;
    v_bid := public.delivery_order_bid_of_job(p_job_id);
    IF v_bid IS NULL THEN
      RAISE EXCEPTION 'That order is not on this job.' USING ERRCODE = 'P0002';
    END IF;
    -- The lines are locked in id order, so two presses on one order wait on each other and never deadlock.
    PERFORM 1 FROM public.bid_procurement_items i WHERE i.id = ANY (v_lines) AND i.bid_id = v_bid ORDER BY i.id FOR UPDATE;
    SELECT count(*), count(*) FILTER (WHERE i.delivered_on IS NOT NULL), count(*) FILTER (WHERE i.ordered_on IS NULL)
    INTO v_found, v_in, v_unordered
    FROM public.bid_procurement_items i
    WHERE i.id = ANY (v_lines) AND i.bid_id = v_bid;
    IF v_found <> cardinality(v_lines) THEN
      RAISE EXCEPTION 'A line of that order is not on this job.' USING ERRCODE = 'P0002';
    END IF;
    IF v_unordered > 0 THEN
      RAISE EXCEPTION 'A line of that delivery is not ordered yet.' USING ERRCODE = 'P0001';
    END IF;
    IF v_in > 0 THEN
      IF p_answer = 'all' THEN
        SELECT a.id INTO v_id
        FROM public.delivery_arrivals a
        WHERE a.job_id = p_job_id AND a.source = 'order' AND a.line_ids = v_lines
          AND a.by_user = v_uid AND a.answer = 'all' AND a.arrived_on = v_today
        ORDER BY a.arrived_at DESC
        LIMIT 1;
        IF v_id IS NOT NULL THEN
          RETURN v_id;
        END IF;
      END IF;
      RAISE EXCEPTION 'A line of that order is already in. Read the list again.' USING ERRCODE = 'P0001';
    END IF;
    IF p_answer = 'short' THEN
      SELECT a.id INTO v_id
      FROM public.delivery_arrivals a
      WHERE a.job_id = p_job_id AND a.source = 'order' AND a.line_ids = v_lines
        AND a.by_user = v_uid AND a.answer = 'short'
        AND a.missing IS NOT DISTINCT FROM v_missing AND a.arrived_at > now() - interval '10 minutes'
      ORDER BY a.arrived_at DESC
      LIMIT 1;
      IF v_id IS NOT NULL THEN
        RETURN v_id;
      END IF;
    END IF;
  ELSE
    RAISE EXCEPTION 'A delivery is on the schedule or on the order log. Say which.' USING ERRCODE = '22023';
  END IF;

  -- A whole place or none. NaN fails each range test, so it is kept as no place too.
  IF p_lat IS NOT NULL AND p_lng IS NOT NULL AND p_lat BETWEEN -90 AND 90 AND p_lng BETWEEN -180 AND 180 THEN
    v_lat := p_lat;
    v_lng := p_lng;
    IF p_accuracy_m >= 0 AND p_accuracy_m < 10000000 THEN
      v_accuracy := p_accuracy_m;
    END IF;
  END IF;

  SELECT left(btrim(COALESCE(u.name, '')), 120) INTO v_name FROM public.users u WHERE u.id = v_uid;

  -- The instant is the clock's, not the transaction's start, so two presses in one transaction keep their order.
  INSERT INTO public.delivery_arrivals (source, wait_id, line_ids, project_id, job_id, arrived_at, arrived_on, answer, missing, lat, lng, accuracy_m, by_user, by_name)
  VALUES (
    p_source,
    CASE WHEN p_source = 'wait' THEN p_wait_id END,
    CASE WHEN p_source = 'order' THEN v_lines ELSE '{}'::uuid[] END,
    CASE WHEN p_source = 'wait' THEN v_project END,
    p_job_id, clock_timestamp(), v_today, p_answer, v_missing, v_lat, v_lng, v_accuracy, v_uid, COALESCE(v_name, '')
  )
  RETURNING id INTO v_id;

  IF p_answer = 'all' THEN
    IF p_source = 'wait' THEN
      UPDATE public.gc_schedule_waits SET done_on = v_today WHERE id = p_wait_id;
    ELSE
      UPDATE public.bid_procurement_items SET delivered_on = v_today, updated_at = now() WHERE id = ANY (v_lines) AND bid_id = v_bid;
    END IF;
  END IF;

  RETURN v_id;
END
$fn$;

COMMENT ON FUNCTION public.delivery_arrive(uuid, text, uuid, uuid[], text, text, double precision, double precision, double precision) IS
  'Punch list #502, the press on a delivery: keeps one delivery_arrivals row under the caller''s id and name with the instant, the company''s day, the answer (all or short), the words for what is missing and the place the phone gave, and hands back the row''s id. On all it marks the wait in (gc_schedule_waits.done_on) or the lines delivered (bid_procurement_items.delivered_on) on the company''s day; on short it changes neither. For anyone who may take a delivery on the job (delivery_can_touch_job); never a training account, a digital twin or an archived one, and never a wait or lines of another job. The same press sent twice answers the first row. It lands nothing on the site''s ledger.';
REVOKE EXECUTE ON FUNCTION public.delivery_arrive(uuid, text, uuid, uuid[], text, text, double precision, double precision, double precision) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delivery_arrive(uuid, text, uuid, uuid[], text, text, double precision, double precision, double precision) TO authenticated;

-- ───────────────────────────────────────────────────────────────────────────────────────────────────
-- 7) The ticket's photo. The Ticket press mints the ticket's id on the phone and sends its row to counter_tickets
--    (sendTicketRow, src/lib/tickets/ticketsIo.ts); that id is the reference kept here. The same person, the same
--    company day, and a ticket they took themselves that is not removed. A second photo takes the first one's place.
CREATE OR REPLACE FUNCTION public.delivery_arrival_set_ticket(p_arrival_id uuid, p_ticket_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_by uuid;
  v_on date;
  v_job uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to add a delivery''s ticket.' USING ERRCODE = 'P0001';
  END IF;
  IF public.is_read_only() THEN
    RAISE EXCEPTION 'A training account cannot add a delivery''s ticket.' USING ERRCODE = '42501';
  END IF;
  IF public.is_digital_twin() THEN
    RAISE EXCEPTION 'A digital twin cannot add a delivery''s ticket.' USING ERRCODE = '42501';
  END IF;
  IF public.caller_is_archived() THEN
    RAISE EXCEPTION 'An archived account cannot add a delivery''s ticket.' USING ERRCODE = '42501';
  END IF;
  IF p_arrival_id IS NULL OR p_ticket_id IS NULL THEN
    RAISE EXCEPTION 'Name the delivery and its ticket.' USING ERRCODE = '22023';
  END IF;

  SELECT a.by_user, a.arrived_on, a.job_id INTO v_by, v_on, v_job
  FROM public.delivery_arrivals a
  WHERE a.id = p_arrival_id
  FOR UPDATE;
  -- One answer for a row that is not there and a row that is someone else's, so the id of another person's press
  -- says nothing.
  IF NOT FOUND OR v_by IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'That delivery is not one you took in.' USING ERRCODE = '42501';
  END IF;
  IF NOT public.delivery_can_touch_job(v_job) THEN
    RAISE EXCEPTION 'You are not on this job, so its delivery is not yours to take in.' USING ERRCODE = '42501';
  END IF;
  IF v_on <> public.app_today() THEN
    RAISE EXCEPTION 'A ticket is added the day the delivery came. Hand this one to the office.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.counter_tickets t
    WHERE t.id = p_ticket_id AND t.taken_by = v_uid AND t.removed_at IS NULL
  ) THEN
    RAISE EXCEPTION 'That ticket is not one you took. Take its photo again.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.delivery_arrivals SET ticket_id = p_ticket_id WHERE id = p_arrival_id;
  RETURN p_arrival_id;
END
$fn$;

COMMENT ON FUNCTION public.delivery_arrival_set_ticket(uuid, uuid) IS
  'Punch list #502: ties a supply house ticket''s photo (counter_tickets.id) to an arrival. Only the person who pressed, only on the company''s day of the press, only a ticket they took that is not removed, and only while they may still take a delivery on the job. Never a training account, a digital twin or an archived one. Hands back the arrival''s id.';
REVOKE EXECUTE ON FUNCTION public.delivery_arrival_set_ticket(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delivery_arrival_set_ticket(uuid, uuid) TO authenticated;

-- House rules for every CREATE TABLE: the training-mode blocks, the digital-twin fence and the archived seal.
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
