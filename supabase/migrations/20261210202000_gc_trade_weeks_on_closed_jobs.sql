SET lock_timeout = '3s';

-- Punch list #505, PR 2: a trade's weeks done as planned on the jobs we have finished, for a likely finish.
--
-- The likely finish of a job being built reads each trade's verified look-ahead weeks on that job (PR 1, v2.9685).
-- A trade that starts on a job has no weeks there yet, and the company's record on the jobs it has finished for us
-- says how it keeps its dates. The marks of a finished job are rows of `gc_schedule_lookahead_marks`, read a job at
-- a time by the Schedule window. Nothing reads them across jobs.
--
-- This function answers that one count and nothing else. For each company that was awarded a trade on a closed GC
-- job (`gc_projects.stage = 'closed'`), and for our own crew as one row: the closed jobs it has a verified week on,
-- its weeks with a verified mark, and the weeks where every verified mark of its was done. A week is counted a job
-- and a company at a time, as the kernel counts it (`tradeWeeks`). A superintendent's correction is the mark that
-- counts (`verified_done`). It answers no job, no week, no bar, no reason, no name and no money.
--
-- It answers for the GC office team alone (`gc_office_team()`), the people the Schedule window opens to. Anyone
-- else gets no row, not an error. A trade partner holds no login, so no trade reads how its record compares.
--
-- The function is SECURITY DEFINER, so no restrictive row policy runs inside it. It says the two seals itself, as
-- `gc_crew_job_holds` does: an archived caller reads no row (`caller_is_archived()`), and a digital twin reads no
-- row (`is_digital_twin()`; a twin is an estimator, and the office team's rule would let it in). A training account
-- may read it: it writes nothing.
--
-- It creates no table, so the four fences have nothing to add. It is additive and can run again as written.

CREATE OR REPLACE FUNCTION public.gc_trade_weeks_on_closed_jobs()
RETURNS TABLE (company_id uuid, ours boolean, jobs integer, weeks integer, weeks_done integer)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  WITH trade_weeks AS (
    SELECT k.project_id,
           k.ours,
           CASE WHEN k.ours THEN NULL ELSE i.company_id END AS company_id,
           m.week_of,
           bool_and(COALESCE(m.verified_done, m.done)) AS done
    FROM public.gc_schedule_lookahead_marks m
    JOIN public.gc_schedule_activities a ON a.id = m.activity_id
    JOIN public.gc_trade_packages k ON k.id = a.package_id
    JOIN public.gc_projects p ON p.project_id = k.project_id
    LEFT JOIN public.gc_invites i ON i.id = k.awarded_invite_id
    WHERE (SELECT public.gc_office_team())
      AND NOT public.is_digital_twin()
      AND NOT public.caller_is_archived()
      AND p.stage = 'closed'
      AND m.verified_on IS NOT NULL
      AND (k.ours OR i.company_id IS NOT NULL)
    GROUP BY k.project_id, k.ours, CASE WHEN k.ours THEN NULL ELSE i.company_id END, m.week_of
  )
  SELECT t.company_id,
         t.ours,
         count(DISTINCT t.project_id)::integer AS jobs,
         count(*)::integer AS weeks,
         (count(*) FILTER (WHERE t.done))::integer AS weeks_done
  FROM trade_weeks t
  GROUP BY t.company_id, t.ours
  ORDER BY t.ours DESC, t.company_id
$fn$;

REVOKE ALL ON FUNCTION public.gc_trade_weeks_on_closed_jobs() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gc_trade_weeks_on_closed_jobs() FROM anon;
GRANT EXECUTE ON FUNCTION public.gc_trade_weeks_on_closed_jobs() TO authenticated;

COMMENT ON FUNCTION public.gc_trade_weeks_on_closed_jobs() IS 'Punch list #505, PR 2: for the GC office team (gc_office_team()), each company''s verified look-ahead weeks on closed GC jobs and how many were done as planned, with our own crew as one row (ours, company_id null). Counts only: no job, week, bar, reason, name or money. An archived caller and a digital twin read no row. Read by a likely finish (likelyFinish).';
