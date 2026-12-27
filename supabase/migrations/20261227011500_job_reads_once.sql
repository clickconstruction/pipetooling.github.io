-- v2.9912 — Jobs: who may read a job is worked out once per read, not once per row.
--
-- A policy's expression is evaluated for every row a statement touches. The read policies on `jobs_ledger` and its
-- five child tables named their role helpers bare, so each helper ran again per row, and each run looks the caller
-- up in `users`: `is_office_staff()` runs two lookups, and on `jobs_ledger` the crew's test, `helper_on_job(id)`,
-- sorts first and ran its two lookups on every row for everyone, the office included. Read on prod under each role
-- (2026-12-26, 955 jobs): a plain read of `jobs_ledger` took 160 ms as a dev, 265 ms in the office and 300 ms as a
-- helper, and of `jobs_ledger_team_members` 167 to 332 ms, against under 1 ms with no policy at all.
--
-- Inside a scalar subquery the planner runs a call once per statement, as an InitPlan. Every helper here is STABLE
-- and reads only who the caller is, so once per statement gives the answer once per row gave. `archived_fence`,
-- `job_papers_fence` and `primary_scope_*` on these same tables are already written that way.
--
--   1. Two new functions answer the crew's two tests as a set of job ids, so each runs once per statement:
--      `helper_on_jobs()` is every job `helper_on_job(job)` says yes to, and `subcontractor_readable_jobs()` every
--      job `subcontractor_can_read_jobs_ledger_row(job)` says yes to. Same rule, same owner's rights, same grants.
--      The two row functions stand: seven other policies and the app's own calls still use them.
--   2. Eight policies are reworded, and only in this: `is_office_staff()` and `is_dev()` are called inside a
--      subquery, and the two crew policies on `jobs_ledger` ask whether the row's id is in the set.
--
-- Who reads what does not change, for anyone. Checked on prod, read-only, before this file was written: for each of
-- the 93 people, archived ones included, and for nobody signed in, the old and the new wording passed exactly the
-- same rows of all six tables (docs/migrations/20261227011500_job_reads_once.md has the numbers). The same reads then
-- took 2.4 ms, 2.6 ms and 9 ms on `jobs_ledger` and about 1 ms on the child tables.
--
-- No write policy, no restrictive policy, no grant on a table and no column changes. A policy is altered only where
-- it exists.
SET lock_timeout = '3s';

-- 1) The crew's two tests, as sets ------------------------------------------------------------------------------

-- helper_on_job(job), from 20261118010000, for every job at once: the caller is on the job's team, or is scheduled
-- on it in the two weeks around today, and the job is not shut to them for a paper they owe.
CREATE OR REPLACE FUNCTION public.helper_on_jobs()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
SET row_security TO 'off'
AS $$
  WITH span AS (
    SELECT date_trunc('week', now() AT TIME ZONE 'America/Chicago')::date - 7 AS first_day,
           date_trunc('week', now() AT TIME ZONE 'America/Chicago')::date + 6 AS last_day
  )
  SELECT CASE
    WHEN auth.uid() IS NULL THEN '{}'::uuid[]
    ELSE coalesce((
      SELECT array_agg(j.job_id)
      FROM (
        SELECT m.job_id FROM public.jobs_ledger_team_members m WHERE m.user_id = auth.uid()
        UNION
        SELECT b.job_id FROM public.job_schedule_blocks b, span s
        WHERE b.assignee_user_id = auth.uid() AND b.work_date BETWEEN s.first_day AND s.last_day
      ) j
      WHERE j.job_id IS NOT NULL AND NOT public.job_shut_to_me(j.job_id)
    ), '{}'::uuid[])
  END;
$$;

COMMENT ON FUNCTION public.helper_on_jobs() IS
  'Every job helper_on_job(job) says yes to, as one array, so a policy asks once per statement: id = ANY ((SELECT helper_on_jobs())::uuid[]). Keep the two in step: a change to one is a change to both.';

REVOKE EXECUTE ON FUNCTION public.helper_on_jobs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.helper_on_jobs() TO authenticated, service_role;

-- subcontractor_can_read_jobs_ledger_row(job), from 20261118010000, for every job at once: the caller is a helper
-- or a subcontractor, is on the job's team or was ever scheduled on it, and the job is not shut to them.
CREATE OR REPLACE FUNCTION public.subcontractor_readable_jobs()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
SET row_security TO 'off'
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN '{}'::uuid[]
    WHEN NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.role IN ('helpers', 'subcontractor')) THEN '{}'::uuid[]
    ELSE coalesce((
      SELECT array_agg(j.job_id)
      FROM (
        SELECT m.job_id FROM public.jobs_ledger_team_members m WHERE m.user_id = auth.uid()
        UNION
        SELECT b.job_id FROM public.job_schedule_blocks b WHERE b.assignee_user_id = auth.uid()
      ) j
      WHERE j.job_id IS NOT NULL AND NOT public.job_shut_to_me(j.job_id)
    ), '{}'::uuid[])
  END;
$$;

COMMENT ON FUNCTION public.subcontractor_readable_jobs() IS
  'Every job subcontractor_can_read_jobs_ledger_row(job) says yes to, as one array, so a policy asks once per statement: id = ANY ((SELECT subcontractor_readable_jobs())::uuid[]). Keep the two in step: a change to one is a change to both.';

REVOKE EXECUTE ON FUNCTION public.subcontractor_readable_jobs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.subcontractor_readable_jobs() TO authenticated, service_role;

-- 2) The eight read policies ------------------------------------------------------------------------------------

DO $do$
DECLARE
  r record;
  -- The caller holds an office role. Unchanged: it was already a subquery over auth.uid().
  office_role constant text := $q$EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = (SELECT auth.uid())
        AND users.role = ANY (ARRAY['dev'::public.user_role, 'master_technician'::public.user_role, 'assistant'::public.user_role, 'controller'::public.user_role, 'primary'::public.user_role]))$q$;
  -- The job is the caller's to read. %1$s is the job's master: the row's own on jobs_ledger, j's on a child table.
  -- Unchanged but for is_dev(), which is now called inside a subquery.
  job_is_mine constant text := $q$(%1$s = (SELECT auth.uid())
      OR (SELECT public.is_dev())
      OR EXISTS (SELECT 1 FROM public.users WHERE users.id = (SELECT auth.uid()) AND users.role = 'primary'::public.user_role)
      OR EXISTS (SELECT 1 FROM public.master_assistants WHERE master_assistants.master_id = (SELECT auth.uid()) AND master_assistants.assistant_id = %1$s)
      OR EXISTS (SELECT 1 FROM public.master_assistants WHERE master_assistants.master_id = %1$s AND master_assistants.assistant_id = (SELECT auth.uid()))
      OR public.assistants_share_master((SELECT auth.uid()), %1$s))$q$;
  -- A child table's rule: the office, or an office role whose job it is. %1$s is the child table.
  child_rule constant text := '(SELECT public.is_office_staff()) OR (' || office_role
    || ' AND EXISTS (SELECT 1 FROM public.jobs_ledger j WHERE j.id = %1$s.job_id AND ' || format(job_is_mine, 'j.master_user_id') || '))';
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      -- The job's own row.
      ('jobs_ledger', 'Crew can read jobs ledger for team or schedule',
        'id = ANY ((SELECT public.helper_on_jobs())::uuid[])'),
      ('jobs_ledger', 'Subcontractors can read jobs ledger for team or schedule',
        'id = ANY ((SELECT public.subcontractor_readable_jobs())::uuid[])'),
      ('jobs_ledger', 'Devs, masters, assistants, primary can read jobs ledger',
        '(SELECT public.is_office_staff()) OR (' || office_role || ' AND ' || format(job_is_mine, 'jobs_ledger.master_user_id') || ')'),
      -- Its child tables. A policy's name stops at 63 characters, so these are the names as the database holds them.
      ('jobs_ledger_invoices',     'Devs, masters, assistants, primary can read jobs ledger invoice', format(child_rule, 'jobs_ledger_invoices')),
      ('jobs_ledger_payments',     'Devs, masters, assistants, primary can read jobs ledger payment', format(child_rule, 'jobs_ledger_payments')),
      ('jobs_ledger_fixtures',     'Devs, masters, assistants, primary can read jobs ledger fixture', format(child_rule, 'jobs_ledger_fixtures')),
      ('jobs_ledger_materials',    'Devs, masters, assistants, primary can read jobs ledger materia', format(child_rule, 'jobs_ledger_materials')),
      ('jobs_ledger_team_members', 'Devs, masters, assistants, primary can read jobs ledger team me', format(child_rule, 'jobs_ledger_team_members'))
    ) AS t(tbl, pol, using_expr)
  LOOP
    IF EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = r.tbl AND p.policyname = r.pol AND p.cmd = 'SELECT') THEN
      EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)', r.pol, r.tbl, r.using_expr);
    END IF;
  END LOOP;
END $do$;
