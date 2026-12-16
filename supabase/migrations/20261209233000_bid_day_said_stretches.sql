SET lock_timeout = '3s';

-- The whole office day spread over its bids (punch list #475, to-dos/bid-hours-split.md, the owner's ask of
-- 2026-12-09, pick 3): what a person said of a quiet stretch of their day.
--
-- The day's window sizes a session's quiet time over its bids by a guess: a quiet stretch goes to the bid opened
-- next (v2.9630, the page alone). The owner picked that the person corrects the guess in My Time: a press on a
-- quiet stretch gives it to another bid of the day, or marks it *not on a bid*. So a day holds three kinds of time:
-- seen by the app, said by the person, guessed by the app. This file is where the second kind is kept.
--
--   bid_day_said_stretches        one row a stretch the person spoke for: from, to, and the bid it goes to. A NULL
--                                 bid says the stretch was on no bid. The rows of a person's day never overlap.
--   save_my_bid_day_stretch()     says one stretch: 'bid' gives it to a bid, 'none' puts it on no bid, 'guess' takes
--                                 the say back. What the day already held inside the stretch is cut away first.
--
-- It is a look only, as the guess is. Nothing that costs a bid or pays a person reads this table.
--
-- Order on prod: this file first, then the page. Nothing on the live page reads or writes the table, so the push
-- changes nothing a person can see.

CREATE TABLE IF NOT EXISTS public.bid_day_said_stretches (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  -- The company's day (public.app_today()), never the UTC day.
  work_date date NOT NULL,
  from_at timestamptz NOT NULL,
  to_at timestamptz NOT NULL,
  -- The bid the person gave the stretch to. NULL: the stretch was on no bid.
  bid_id uuid REFERENCES public.bids(id) ON DELETE CASCADE,
  saved_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bid_day_said_stretches_runs_forward CHECK (to_at > from_at),
  CONSTRAINT bid_day_said_stretches_inside_a_day CHECK (to_at - from_at <= interval '24 hours'),
  PRIMARY KEY (user_id, work_date, from_at)
);

COMMENT ON TABLE public.bid_day_said_stretches IS
  'The whole office day spread over its bids (punch list #475): a quiet stretch of a person''s day as the person said it, given to a bid of the day or, with no bid, marked as on no bid. One row a stretch, and a day''s rows never overlap. A person writes their own rows through save_my_bid_day_stretch(), for the last seven days. Read by whoever may read the person''s clock sessions. A look only: no cost and no pay reads it.';

ALTER TABLE public.bid_day_said_stretches ENABLE ROW LEVEL SECURITY;

-- The kept list's own read rule (bid_day_entries_select): what the person said rides with the list.
DROP POLICY IF EXISTS bid_day_said_stretches_select ON public.bid_day_said_stretches;
CREATE POLICY bid_day_said_stretches_select ON public.bid_day_said_stretches
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_dev())
    OR (SELECT public.has_payroll_access())
    OR (SELECT public.is_assistant())
  );

-- A person writes their own rows, for the last seven days by the company's day, on a bid they can read: the bids
-- subquery runs under the caller's own policies on bids.
DROP POLICY IF EXISTS bid_day_said_stretches_insert_own ON public.bid_day_said_stretches;
CREATE POLICY bid_day_said_stretches_insert_own ON public.bid_day_said_stretches
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND work_date BETWEEN (SELECT public.app_today()) - 7 AND (SELECT public.app_today())
    AND (bid_id IS NULL OR EXISTS (SELECT 1 FROM public.bids b WHERE b.id = bid_day_said_stretches.bid_id))
  );
DROP POLICY IF EXISTS bid_day_said_stretches_update_own ON public.bid_day_said_stretches;
CREATE POLICY bid_day_said_stretches_update_own ON public.bid_day_said_stretches
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND work_date BETWEEN (SELECT public.app_today()) - 7 AND (SELECT public.app_today())
    AND (bid_id IS NULL OR EXISTS (SELECT 1 FROM public.bids b WHERE b.id = bid_day_said_stretches.bid_id))
  );
-- Taking a say back removes its row: the stretch is the app's guess again, and no row says so.
DROP POLICY IF EXISTS bid_day_said_stretches_delete_own ON public.bid_day_said_stretches;
CREATE POLICY bid_day_said_stretches_delete_own ON public.bid_day_said_stretches
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND work_date BETWEEN (SELECT public.app_today()) - 7 AND (SELECT public.app_today())
  );

REVOKE ALL ON TABLE public.bid_day_said_stretches FROM anon;
REVOKE TRUNCATE ON TABLE public.bid_day_said_stretches FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bid_day_said_stretches TO authenticated;

-- Says one stretch of the caller's day.
--   p_say 'bid'    the stretch goes to p_bid, a bid the caller can read.
--   p_say 'none'   the stretch was on no bid: lunch, calls, a meeting.
--   p_say 'guess'  the say is taken back, and the stretch is the app's guess again.
-- What the day already held inside the stretch is cut away first, so a day's rows never overlap: a row wholly inside
-- goes, a row that reaches in from one side is shortened, and a row that spans the stretch is split in two.
-- Returns the rows the day holds afterwards.
-- SECURITY INVOKER: the rows are written under the table's own policies, and the bids subquery reads bids as the
-- caller, so the function can do nothing the caller's own rows could not.
CREATE OR REPLACE FUNCTION public.save_my_bid_day_stretch(
  p_work_date date,
  p_from timestamptz,
  p_to timestamptz,
  p_say text,
  p_bid uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := public.app_today();
  v_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to say where your time went.' USING ERRCODE = '42501';
  END IF;
  IF public.session_opened_by_imitation() THEN
    RAISE EXCEPTION 'The day is the person''s own. Nothing is said for them while you look as them.' USING ERRCODE = '42501';
  END IF;
  IF public.is_read_only() OR public.is_digital_twin() THEN
    RAISE EXCEPTION 'This account cannot say where its time went.' USING ERRCODE = '42501';
  END IF;
  IF p_work_date IS NULL OR p_work_date > v_today OR p_work_date < v_today - 7 THEN
    RAISE EXCEPTION 'Only the last seven days can be changed.' USING ERRCODE = '22023';
  END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to <= p_from OR p_to - p_from > interval '24 hours' THEN
    RAISE EXCEPTION 'The stretch needs a start and a later end, inside one day.' USING ERRCODE = '22023';
  END IF;
  -- The stretch sits on its day, give or take the hours a zone and a late night move it.
  IF p_from < (p_work_date - 1)::timestamp AT TIME ZONE 'UTC' OR p_to > (p_work_date + 2)::timestamp AT TIME ZONE 'UTC' THEN
    RAISE EXCEPTION 'The stretch is not on that day.' USING ERRCODE = '22023';
  END IF;
  IF p_say IS NULL OR p_say NOT IN ('bid', 'none', 'guess') THEN
    RAISE EXCEPTION 'Say a bid, no bid, or the app''s guess.' USING ERRCODE = '22023';
  END IF;
  IF p_say = 'bid' AND (p_bid IS NULL OR NOT EXISTS (SELECT 1 FROM public.bids b WHERE b.id = p_bid)) THEN
    RAISE EXCEPTION 'That bid is not one you can open.' USING ERRCODE = '22023';
  END IF;

  -- Cut away what the day held inside the stretch. A row that spans it keeps its left part and gains a right part.
  INSERT INTO public.bid_day_said_stretches (user_id, work_date, from_at, to_at, bid_id, saved_at)
  SELECT s.user_id, s.work_date, p_to, s.to_at, s.bid_id, s.saved_at
  FROM public.bid_day_said_stretches s
  WHERE s.user_id = v_uid AND s.work_date = p_work_date AND s.from_at < p_from AND s.to_at > p_to;

  UPDATE public.bid_day_said_stretches s
     SET to_at = p_from
   WHERE s.user_id = v_uid AND s.work_date = p_work_date AND s.from_at < p_from AND s.to_at > p_from;

  DELETE FROM public.bid_day_said_stretches s
   WHERE s.user_id = v_uid AND s.work_date = p_work_date AND s.from_at >= p_from AND s.to_at <= p_to;

  UPDATE public.bid_day_said_stretches s
     SET from_at = p_to
   WHERE s.user_id = v_uid AND s.work_date = p_work_date AND s.from_at >= p_from AND s.from_at < p_to AND s.to_at > p_to;

  IF p_say <> 'guess' THEN
    IF (SELECT count(*) FROM public.bid_day_said_stretches s WHERE s.user_id = v_uid AND s.work_date = p_work_date) >= 200 THEN
      RAISE EXCEPTION 'A day holds at most 200 stretches.' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.bid_day_said_stretches (user_id, work_date, from_at, to_at, bid_id, saved_at)
    VALUES (v_uid, p_work_date, p_from, p_to, CASE WHEN p_say = 'bid' THEN p_bid END, now());
  END IF;

  SELECT count(*) INTO v_count FROM public.bid_day_said_stretches s WHERE s.user_id = v_uid AND s.work_date = p_work_date;
  RETURN v_count;
END;
$$;

COMMENT ON FUNCTION public.save_my_bid_day_stretch(date, timestamptz, timestamptz, text, uuid) IS
  'The whole office day spread over its bids (punch list #475): says one quiet stretch of the caller''s day, for the last seven days (the company''s day). ''bid'' gives it to a bid the caller can read, ''none'' puts it on no bid, ''guess'' takes the say back. What the day held inside the stretch is cut away first, so a day''s rows never overlap. Returns the day''s rows afterwards. Refuses under View as, in training mode and for a digital twin.';

REVOKE ALL ON FUNCTION public.save_my_bid_day_stretch(date, timestamptz, timestamptz, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_my_bid_day_stretch(date, timestamptz, timestamptz, text, uuid) TO authenticated;

-- The fences every new table takes: training mode, a twin's own bids, and a teammate who left.
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
