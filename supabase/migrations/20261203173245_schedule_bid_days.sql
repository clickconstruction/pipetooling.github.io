SET lock_timeout = '3s';

-- The bids of the day, read from the Schedule (punch list #469, step 6: the Schedule and Dispatch pages).
--
-- An office block on a day whose bids were kept is to read "Bids · 9" where the office job stood, and a press on it
-- is to show the labels, to everyone who can open the Schedule. The person's answers of 2026-12-03: "Everyone who
-- opens the page" (V), "Bids · 9, labels on press" (S2), and "Count and labels" (S4) for a superintendent, who opens
-- the Schedule and reads no bid, so no row rule on bid_day_entries hands them a row and none on bids hands them a name.
--
-- So one read function. It answers, for the days asked, the kept bids of each person who has a schedule block on the
-- office job that day: the bid's number and name, whether the person changed it or added it by hand, and the tab it
-- spent the most on. It hands out no size, no time of day and no tab list: those stay with the kept row and its
-- own read rules. A bid taken off a list is not answered. A kept day with no office block is not answered, since
-- the pages draw blocks.
--
-- Who may call it: the roles the Schedule page opens for (ensure_office_schedule_blocks names the same five), and
-- never a person who has left. It runs as its owner, since the caller's own policies are what it stands in for.
-- It writes nothing.
--
-- Rollback: DROP FUNCTION IF EXISTS public.list_schedule_bid_days(date, date);

CREATE OR REPLACE FUNCTION public.list_schedule_bid_days(p_from date, p_to date)
RETURNS TABLE (
  user_id uuid,
  work_date date,
  bid_id uuid,
  bid_number text,
  project_name text,
  service_type_id uuid,
  source text,
  changed boolean,
  tab text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_office_job_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to read a schedule.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = v_uid
      AND u.archived_at IS NULL
      AND u.role IN ('dev', 'master_technician', 'assistant', 'controller', 'superintendent')
  ) THEN
    RAISE EXCEPTION 'The bids of a day on the Schedule are read by whoever can open the Schedule.' USING ERRCODE = '42501';
  END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 62 THEN
    RAISE EXCEPTION 'Ask for 1 to 63 days.' USING ERRCODE = '22023';
  END IF;

  -- The office job: the People → Overhead setting, else the ledger's own office job, as the office blocks are made.
  SELECT NULLIF(TRIM(s.value_text), '')::uuid INTO v_office_job_id
  FROM public.app_settings s
  WHERE s.key = 'overhead_office_job_ledger_id_v1'
    AND EXISTS (SELECT 1 FROM public.jobs_ledger jl WHERE jl.id::text = NULLIF(TRIM(s.value_text), ''));
  IF v_office_job_id IS NULL THEN
    SELECT o.id INTO v_office_job_id FROM public.get_jobs_ledger_office() o LIMIT 1;
  END IF;
  IF v_office_job_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT e.user_id, e.work_date, e.bid_id, b.bid_number::text, b.project_name::text, b.service_type_id,
         e.source, (e.source = 'app' AND e.changes > 0), e.tabs[1]
  FROM public.bid_day_entries e
  JOIN public.bids b ON b.id = e.bid_id
  WHERE e.state = 'kept'
    AND e.work_date BETWEEN p_from AND p_to
    AND EXISTS (
      SELECT 1 FROM public.job_schedule_blocks k
      WHERE k.assignee_user_id = e.user_id AND k.work_date = e.work_date AND k.job_id = v_office_job_id
    )
  ORDER BY e.work_date, e.user_id, (e.source = 'app' AND e.changes > 0) DESC, e.changes DESC, b.bid_number;
END;
$$;

COMMENT ON FUNCTION public.list_schedule_bid_days(date, date) IS
  'The bids of the day for the Schedule (punch list #469, step 6): for the days asked, the kept bids of each person with a schedule block on the office job that day, as a number, a name, whether it was changed and the tab it spent the most on. No size and no time of day. For the roles the Schedule page opens for, never a person who has left. Writes nothing.';

REVOKE ALL ON FUNCTION public.list_schedule_bid_days(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_schedule_bid_days(date, date) TO authenticated;
