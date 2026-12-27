-- v2.9913 — Boxes and materials: who may touch a job is worked out once per read, and a crew's job sets are cheap.
--
-- Two things, one cause. A policy that calls `on_site_can_touch_job(job)` runs it for every row, and each run looks
-- the job up in `jobs_ledger` under the caller's own policies: a whole small read of its own, about 1.7 ms a row for
-- the office. Since v2.9912 (20261227011500_job_reads_once) that small read also works out the caller's two job
-- sets, `helper_on_jobs()` and `subcontractor_readable_jobs()`, and for a helper on eighty jobs those took 2 ms and
-- 5 ms, so a helper's row went from 1.7 ms to 6.6 ms. Read on prod under each role's own policies (2026-12-27):
-- `job_material_movements`, 342 rows, took 567 ms for a dev and 2,259 ms for a helper, where a helper's took 589 ms
-- before v2.9912; `job_containers`, 119 rows, 204 ms and 760 ms, where a helper's took 202 ms. v2.9912 made a
-- helper's reads of these tables about four times slower, and this file takes that back and more.
--
--   1. `helper_on_jobs()` and `subcontractor_readable_jobs()` are restated to ask who the caller is once and which
--      jobs are shut to them once (`jobs_shut_to_me()`, the set the fence on `jobs_ledger` already asks), where they
--      asked `job_shut_to_me(job)` for every team row and every schedule block. The same jobs come back. For that
--      helper the larger set's new body ran in 0.6 ms.
--   2. A new function, `on_site_jobs()`, answers `on_site_can_touch_job(job)` for every job at once, under the
--      caller's own policies as that function runs. The row function stands: every write policy still uses it.
--   3. The twelve read policies that call `on_site_can_touch_job(x)` ask instead whether x is in that set, once per
--      statement: `x = ANY ((SELECT on_site_jobs())::uuid[])`. Nothing else in their wording changes, so each is
--      rewritten from the wording the database holds, and one that no longer names the call is left alone.
--
-- Who reads what does not change, for anyone: docs/migrations/20261227063000_on_site_reads_once.md has the checks
-- run on prod, read-only, for each of the 93 people. No write policy, no restrictive policy, no grant on a table
-- and no column changes.
SET lock_timeout = '3s';

-- 1) The crew's two sets, each asking its questions once -------------------------------------------------------

-- helper_on_job(job), from 20261118010000, for every job at once: the caller is on the job's team, or is scheduled
-- on it in the two weeks around today, and the job is not shut to them for a paper they owe. A job is in
-- jobs_shut_to_me() exactly when job_shut_to_me(job) is true.
CREATE OR REPLACE FUNCTION public.helper_on_jobs()
RETURNS uuid[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
SET row_security TO 'off'
AS $$
  WITH me AS (SELECT auth.uid() AS id),
  span AS (
    SELECT date_trunc('week', now() AT TIME ZONE 'America/Chicago')::date - 7 AS first_day,
           date_trunc('week', now() AT TIME ZONE 'America/Chicago')::date + 6 AS last_day
  )
  SELECT CASE
    WHEN (SELECT id FROM me) IS NULL THEN '{}'::uuid[]
    ELSE coalesce((
      SELECT array_agg(j.job_id)
      FROM (
        SELECT m.job_id FROM public.jobs_ledger_team_members m WHERE m.user_id = (SELECT id FROM me)
        UNION
        SELECT b.job_id FROM public.job_schedule_blocks b
        WHERE b.assignee_user_id = (SELECT id FROM me)
          AND b.work_date BETWEEN (SELECT first_day FROM span) AND (SELECT last_day FROM span)
      ) j
      WHERE j.job_id IS NOT NULL AND j.job_id <> ALL ((SELECT public.jobs_shut_to_me())::uuid[])
    ), '{}'::uuid[])
  END;
$$;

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
  WITH me AS (SELECT auth.uid() AS id)
  SELECT CASE
    WHEN (SELECT id FROM me) IS NULL THEN '{}'::uuid[]
    WHEN NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = (SELECT id FROM me) AND u.role IN ('helpers', 'subcontractor')) THEN '{}'::uuid[]
    ELSE coalesce((
      SELECT array_agg(j.job_id)
      FROM (
        SELECT m.job_id FROM public.jobs_ledger_team_members m WHERE m.user_id = (SELECT id FROM me)
        UNION
        SELECT b.job_id FROM public.job_schedule_blocks b WHERE b.assignee_user_id = (SELECT id FROM me)
      ) j
      WHERE j.job_id IS NOT NULL AND j.job_id <> ALL ((SELECT public.jobs_shut_to_me())::uuid[])
    ), '{}'::uuid[])
  END;
$$;

REVOKE EXECUTE ON FUNCTION public.subcontractor_readable_jobs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.subcontractor_readable_jobs() TO authenticated, service_role;

-- 2) on_site_can_touch_job(job), for every job at once ----------------------------------------------------------

-- Every job on_site_can_touch_job(job), from 20261118010000, says yes to: a job the caller reads, or one whose team
-- holds a row of theirs that they read, and not shut to them. It runs as its caller, as that function does, so the
-- two reads inside it meet the caller's own policies.
CREATE OR REPLACE FUNCTION public.on_site_jobs()
RETURNS uuid[]
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  WITH me AS (SELECT auth.uid() AS id)
  SELECT CASE
    WHEN (SELECT id FROM me) IS NULL THEN '{}'::uuid[]
    ELSE coalesce((
      SELECT array_agg(x.job_id)
      FROM (
        SELECT j.id AS job_id FROM public.jobs_ledger j
        UNION
        SELECT m.job_id FROM public.jobs_ledger_team_members m WHERE m.user_id = (SELECT id FROM me)
      ) x
      WHERE x.job_id IS NOT NULL AND x.job_id <> ALL ((SELECT public.jobs_shut_to_me())::uuid[])
    ), '{}'::uuid[])
  END;
$$;

COMMENT ON FUNCTION public.on_site_jobs() IS
  'Every job on_site_can_touch_job(job) says yes to, as one array, so a read policy asks once per statement: job_id = ANY ((SELECT on_site_jobs())::uuid[]). It runs as its caller. Keep the two in step: a change to one is a change to both.';

REVOKE EXECUTE ON FUNCTION public.on_site_jobs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.on_site_jobs() TO authenticated, service_role;

-- 3) The twelve read policies -----------------------------------------------------------------------------------

-- Each policy's wording is read back from the database and one thing in it is replaced: the call
-- on_site_can_touch_job(x), where x is job_id or an alias's job_id, becomes x = ANY ((SELECT on_site_jobs())::uuid[]).
-- A policy that does not exist, or no longer names the call, is passed over, so a second run changes nothing.
DO $do$
DECLARE
  r record;
  was text;
  now_reads text;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('job_containers',         'job_containers_select'),
      ('job_material_movements', 'job_material_movements_select'),
      ('job_box_photos',         'job_box_photos_select'),
      ('job_places',             'job_places_select'),
      ('job_part_renames',       'job_part_renames_select'),
      ('sticker_runs',           'sticker_runs_select'),
      ('plan_parts',             'plan_parts_select'),
      -- These five reach the job through its box or its sticker run.
      ('box_stickers',           'box_stickers_select'),
      ('box_sticker_events',     'box_sticker_events_select'),
      ('job_container_changes',  'job_container_changes_select'),
      ('job_container_moves',    'job_container_moves_select'),
      ('job_container_names',    'job_container_names_select')
    ) AS t(tbl, pol)
  LOOP
    SELECT pg_get_expr(p.polqual, p.polrelid) INTO was
    FROM pg_policy p
    WHERE p.polrelid = to_regclass('public.' || quote_ident(r.tbl)) AND p.polname = r.pol AND p.polcmd = 'r';
    CONTINUE WHEN was IS NULL;
    now_reads := regexp_replace(was, '(?:public\.)?on_site_can_touch_job\(((?:[a-z_]+\.)?job_id)\)', '(\1 = ANY ((SELECT public.on_site_jobs())::uuid[]))', 'g');
    CONTINUE WHEN now_reads = was;
    EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)', r.pol, r.tbl, now_reads);
  END LOOP;
END $do$;
