SET lock_timeout = '3s';

-- The job IS the case. Opening it is a read, even before the first entry.
CREATE TABLE IF NOT EXISTS public.job_issue_entries (
  id uuid PRIMARY KEY,
  entry_no bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  job_id uuid NOT NULL REFERENCES public.jobs_ledger(id) ON DELETE RESTRICT,
  author_id uuid DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  kind text NOT NULL CHECK (kind IN ('note','decision','follow_up','resolved','reopened')),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 6000 AND body ~ '[^[:space:]]')
);
CREATE INDEX IF NOT EXISTS job_issue_history_by_job ON public.job_issue_entries (job_id, entry_no DESC);
COMMENT ON TABLE public.job_issue_entries IS 'Office case log for one job, separate from job activity, shared documents and counsel packets. Correct an entry by appending another.';

ALTER TABLE public.job_issue_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.job_issue_entries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT (id, job_id, kind, body) ON public.job_issue_entries TO authenticated;
DROP POLICY IF EXISTS job_issue_read ON public.job_issue_entries;
CREATE POLICY job_issue_read ON public.job_issue_entries FOR SELECT TO authenticated
  USING ((SELECT public.is_office_staff()) AND public.can_read_job_activity(job_id, true));
DROP POLICY IF EXISTS job_issue_append ON public.job_issue_entries;
CREATE POLICY job_issue_append ON public.job_issue_entries FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_office_staff()) AND public.can_read_job_activity(job_id, true)
    AND author_id = (SELECT auth.uid()));
-- No UPDATE or DELETE grant or permissive policy for app users.

-- Keep both histories when an authorized combine retires the source UUID.
DO $carry$
DECLARE
  definition text := pg_get_functiondef('public.migrate_job_ledger_costs_and_delete(uuid,uuid,boolean)'::regprocedure);
  anchor text := 'UPDATE public.jobs_ledger_thread_notes SET job_id = p_to WHERE job_id = p_from;';
  move_entries text := 'UPDATE public.job_issue_entries SET job_id = p_to WHERE job_id = p_from;';
BEGIN
  IF strpos(definition, move_entries) = 0 THEN
    IF array_length(string_to_array(definition, anchor), 1) IS DISTINCT FROM 2 THEN
      RAISE EXCEPTION 'Check where the job combine now moves thread notes before carrying case history.';
    END IF;
    EXECUTE replace(definition, anchor, anchor || E'\n    ' || move_entries);
  END IF;
END
$carry$;

SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
