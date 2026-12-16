SET lock_timeout = '3s';

-- Lien window (punch list #486, finding 873): whether the Lien desk's Retainage list holds one job, and why not.
--
-- The Lien window's Retainage tab (v2.9276) sent every one of its doors to the Lien desk's Retainage list. That list,
-- list_lien_retainage_windows, holds a job only with a general contractor over it, retainage held over 0, not marked
-- uncollectible, and a last day to send that is not set or between 7 days back and the days ahead the desk reads. On
-- any other job the desk answered that the job is not on the list and offered the job's Lien window, the window the
-- person had just left. The door led in a circle.
--
-- The owner's answer of 2026-12-03 was that the desk's list should be the one that knows, and then, asked how, "a
-- read for one job". Widening the list itself would put every job with no retainage on the office's list: over 400
-- jobs on that day, against 1 the list held.
--
-- So this is one read for one job. It asks the desk's own list function whether the job is on it, so the rule lives
-- in one place and this read cannot drift from the desk. When the list does not hold the job it says which of the
-- list's own tests the job fails first:
--
--   no_gc          no general contractor over the job
--   no_retainage   no retainage held is recorded
--   uncollectible  the job is marked uncollectible
--   past_window    the last day to send is more than 7 days back
--   not_listed     none of the above (a last day further ahead than the desk reads)
--
-- A notice mailed long ago is on the list by these tests and the desk's screen leaves it out by itself. The tab
-- knows a mailed notice from its filing and does not ask this read about one.
--
-- Who it answers: the office (is_office_staff: a dev, a leader, an assistant, a controller), the same four the list
-- answers. Anyone else gets no row, and so learns nothing about a job from its id.
--
-- What the push leaves on prod: one new function. It reads and writes nothing. No table, column, row, policy, index
-- or trigger is made or changed, and no lock is taken on a table. Safe to run twice.

CREATE OR REPLACE FUNCTION public.lien_retainage_standing(p_job_id uuid, p_within_days integer DEFAULT 180)
RETURNS TABLE (
  job_id uuid,
  on_desk boolean,
  why_off text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH j AS (
    SELECT j.id,
           j.gc_customer_id,
           j.lien_retainage_held,
           j.uncollectible_at,
           public.lien_retainage_deadline(j.lien_contract_ended_on) AS deadline
    FROM public.jobs_ledger j
    WHERE j.id = p_job_id
      AND public.is_office_staff()
  ),
  listed AS (
    SELECT EXISTS (
      SELECT 1 FROM public.list_lien_retainage_windows(p_within_days) w WHERE w.job_id = p_job_id
    ) AS yes
  )
  SELECT j.id AS job_id,
         l.yes AS on_desk,
         CASE
           WHEN l.yes THEN NULL
           WHEN j.gc_customer_id IS NULL THEN 'no_gc'
           WHEN COALESCE(j.lien_retainage_held, 0) <= 0 THEN 'no_retainage'
           WHEN j.uncollectible_at IS NOT NULL THEN 'uncollectible'
           WHEN j.deadline IS NOT NULL AND j.deadline < public.app_today() - 7 THEN 'past_window'
           ELSE 'not_listed'
         END AS why_off
  FROM j
  CROSS JOIN listed l;
$$;

REVOKE ALL ON FUNCTION public.lien_retainage_standing(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lien_retainage_standing(uuid, integer) TO authenticated;

COMMENT ON FUNCTION public.lien_retainage_standing(uuid, integer) IS
  'Lien window (punch list #486, finding 873): for one job, whether the Lien desk''s Retainage list holds it (asked of list_lien_retainage_windows itself, so the rule lives in one place) and, when it does not, the first of the list''s tests the job fails: no_gc, no_retainage, uncollectible, past_window or not_listed. Answers the office (is_office_staff); anyone else gets no row. Reads only.';
