SET lock_timeout = '3s';

-- Materials on site, finding 991 (run 25's walk): a box's own address, opened by someone who may not read the box.
--
-- The phone reads job_containers under its row policies (on_site_can_touch_job). For a box on a job the caller is
-- not on they answer no row, the same as for a box that is gone, so the screen said "That container is not on this
-- job any more" to a Helper whose box was sitting on a job they were never put on. The owner's call of 2026-12-07:
-- say in plain words that the box is on a job they are not on, and show nothing of the job.
--
-- Two functions, keyed by the box's id alone. Each answers ONE WORD and nothing else: no job id, name, number or
-- address, no label, kind, place, pin or retired state.
--
--   box_reach(box)        what the phone calls. SECURITY INVOKER: it reads the box under the caller's own policies
--                         first, and only when they answer no row does it ask the second function.
--                           'open'          the caller can read this box
--                           'out_of_reach'  a box has this id, on a job the caller's policies do not open
--                           'shut'          a box has this id, on a job the caller is on the team of and still owes
--                                           a paper on ("a job you are not on" would be untrue there)
--                           'none'          no box has this id, or nobody is signed in
--   box_hidden_kind(box)  SECURITY DEFINER, the one read past the policies: 'none', 'shut' or 'out_of_reach'. By
--                         itself it does not know whether the caller can read the box; box_reach asks that first.
--
-- Why two: a definer runs as its owner, so it cannot ask the caller's jobs_ledger policies (inside one,
-- on_site_can_touch_job says yes to every job), and an invoker cannot see the hidden row at all.
--
-- 'shut' is answered to the job's team alone. job_shut_to_me is true for ANY job with a live required paper the
-- caller has not signed, on its team or not, so without the team test a stranger would learn that the box's job
-- requires a paper. A team member already meets that job's prompt.
--
-- Safety. No table, no policy, no trigger: two CREATE OR REPLACE FUNCTION, which take no lock on a table in use.
-- No CREATE TABLE, so no fence is called. A digital twin and an archived caller are answered 'none' (the archived
-- caller is refused at the pre-request gate before this runs; the test here is the second lock). Idempotent.

CREATE OR REPLACE FUNCTION public.box_hidden_kind(p_container_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $fn$
  SELECT CASE
    WHEN auth.uid() IS NULL OR p_container_id IS NULL THEN 'none'
    WHEN public.is_digital_twin() OR public.caller_is_archived() THEN 'none'
    ELSE COALESCE((
      SELECT CASE
        WHEN EXISTS (SELECT 1 FROM public.jobs_ledger_team_members m WHERE m.job_id = c.job_id AND m.user_id = auth.uid())
          AND public.job_shut_to_me(c.job_id) THEN 'shut'
        ELSE 'out_of_reach'
      END
      FROM public.job_containers c
      WHERE c.id = p_container_id
    ), 'none')
  END
$fn$;

COMMENT ON FUNCTION public.box_hidden_kind(uuid) IS
  'Materials on site (finding 991): one word about a box by its id, read past the row policies, and nothing of its job. none when no box has the id (or no login, a digital twin, an archived caller); shut when the caller is on the job''s team and still owes it a paper; out_of_reach otherwise. It does not know whether the caller can read the box: box_reach asks that first, and is what a screen calls.';
REVOKE EXECUTE ON FUNCTION public.box_hidden_kind(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.box_hidden_kind(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.box_hidden_kind(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.box_reach(p_container_id uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public
AS $fn$
  SELECT CASE
    WHEN auth.uid() IS NULL OR p_container_id IS NULL THEN 'none'
    WHEN EXISTS (SELECT 1 FROM public.job_containers c WHERE c.id = p_container_id) THEN 'open'
    ELSE public.box_hidden_kind(p_container_id)
  END
$fn$;

COMMENT ON FUNCTION public.box_reach(uuid) IS
  'Materials on site (finding 991): what a box''s own address may say to the person who opened it, in one word. open when the caller can read the box under their own row policies; out_of_reach when a box has this id on a job they are not on; shut when it is on a job they are on the team of with a paper still to sign; none when no box has the id. It never answers the job, the box''s name or anything else. SECURITY INVOKER; the read past the policies is box_hidden_kind.';
REVOKE EXECUTE ON FUNCTION public.box_reach(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.box_reach(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.box_reach(uuid) TO authenticated, service_role;
