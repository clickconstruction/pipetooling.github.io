SET lock_timeout = '3s';

-- Punch list #494: a change on a GC project reaches the project's own people.
--
-- The GC desk's two kinds (a change order the owner signed, an answered RFI) told the people on the Pipeline job the
-- project bills. That job is billing-only: nobody joins its crew or is scheduled on it, so nobody was ever told, and
-- a project that has sent no pay application has no job at all. The person's pick of 2026-12-10: tell the project's
-- superintendents and its project manager, and the person of ours who asked the RFI.
--
-- A receipt's row hung on a job. Those people are on no job, so:
-- 1. job_id may be empty, and project_id names the project the change is on. A row names a job or a project.
-- 2. The papers fence passes a row with no job: no paper is owed to a project. Before this an empty job_id read as
--    unknown against the list of shut jobs, which a restrictive policy refuses.
--
-- Safe before and after for the client already live: its reader leaves out a row with no job, and no such row is
-- written until the sender deploys after this push. Every row in the table today names a job and keeps it.

ALTER TABLE public.job_change_receipts
  ALTER COLUMN job_id DROP NOT NULL;

ALTER TABLE public.job_change_receipts
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE;

COMMENT ON COLUMN public.job_change_receipts.project_id IS
  'Punch list #494: the GC project a change is on, for a person told as one of the project''s own people (a superintendent, the project manager, the person who asked the RFI) and on no job. Empty on a row that names a job.';
COMMENT ON COLUMN public.job_change_receipts.job_id IS
  'The job the change is on. Empty on a row kept for one of a GC project''s own people, which names project_id.';

ALTER TABLE public.job_change_receipts
  DROP CONSTRAINT IF EXISTS job_change_receipts_job_or_project;
ALTER TABLE public.job_change_receipts
  ADD CONSTRAINT job_change_receipts_job_or_project CHECK (job_id IS NOT NULL OR project_id IS NOT NULL);

CREATE INDEX IF NOT EXISTS job_change_receipts_project_idx
  ON public.job_change_receipts (project_id, told_at DESC) WHERE project_id IS NOT NULL;

-- The papers fence, restated to pass a row with no job. ALTER POLICY swaps the test in place, so the table is never
-- without its fence.
ALTER POLICY job_papers_fence ON public.job_change_receipts
  USING (job_id IS NULL OR job_id <> ALL ((SELECT public.jobs_shut_to_me())::uuid[]));
