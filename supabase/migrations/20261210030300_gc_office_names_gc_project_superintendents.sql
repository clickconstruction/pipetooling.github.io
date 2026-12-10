SET lock_timeout = '3s';

-- Finding 1084 (punch list #494, the walker's look at v2.9638): nobody could be named a GC project's superintendent.
--
-- A GC project made the app's way (gc_create_project) has no owning master: projects.master_user_id is empty.
-- can_access_project_row answers no for such a project, and the three policies on project_superintendents all ask it,
-- so Add superintendent on Projects was refused for every role. v2.9638 tells a GC project's superintendents of a
-- signed change order and an answered RFI, and with nobody to name it told nobody.
--
-- The person's pick of 2026-12-10 (A): the GC office team may read, add and remove a superintendent on a project that
-- has a gc_projects row. Three policies on this table alone, each beside the one that stands. can_access_project_row
-- is not touched, so who reads a project, a job or a bid is as it was.
--
-- What a row here gives its superintendent is as it was too: no rule that reads this table is touched, and
-- can_access_project_row still answers no on a GC project for the person named, because the project has no master.
--
-- The team is public.gc_office_team(): dev, the leaders, the assistants, the controller and estimators. It already
-- reads and writes the project's own GC tables. The page shows the press to dev, the leaders and the assistants.
--
-- Safe before and after for the client already live: it sends the same insert and delete, and the database now takes
-- them on a GC project. No row changes. The restrictive fences on the table (read-only, twins, archived) stand, and
-- a permissive policy cannot pass them.

DROP POLICY IF EXISTS gc_office_reads_gc_project_superintendents ON public.project_superintendents;
CREATE POLICY gc_office_reads_gc_project_superintendents ON public.project_superintendents
  FOR SELECT TO authenticated
  USING (
    (SELECT public.gc_office_team())
    AND EXISTS (SELECT 1 FROM public.gc_projects g WHERE g.project_id = project_superintendents.project_id)
  );

DROP POLICY IF EXISTS gc_office_adds_gc_project_superintendents ON public.project_superintendents;
CREATE POLICY gc_office_adds_gc_project_superintendents ON public.project_superintendents
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.gc_office_team())
    AND EXISTS (SELECT 1 FROM public.gc_projects g WHERE g.project_id = project_superintendents.project_id)
  );

DROP POLICY IF EXISTS gc_office_removes_gc_project_superintendents ON public.project_superintendents;
CREATE POLICY gc_office_removes_gc_project_superintendents ON public.project_superintendents
  FOR DELETE TO authenticated
  USING (
    (SELECT public.gc_office_team())
    AND EXISTS (SELECT 1 FROM public.gc_projects g WHERE g.project_id = project_superintendents.project_id)
  );

COMMENT ON POLICY gc_office_reads_gc_project_superintendents ON public.project_superintendents IS
  'Finding 1084 (punch list #494): the GC office team reads the superintendents of a project that has a gc_projects row. A GC project has no owning master, so can_access_project_row answers no for it.';
COMMENT ON POLICY gc_office_adds_gc_project_superintendents ON public.project_superintendents IS
  'Finding 1084 (punch list #494): the GC office team names a superintendent on a project that has a gc_projects row.';
COMMENT ON POLICY gc_office_removes_gc_project_superintendents ON public.project_superintendents IS
  'Finding 1084 (punch list #494): the GC office team removes a superintendent from a project that has a gc_projects row.';
