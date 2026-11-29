SET lock_timeout = '3s';

-- A paper no attorney has read is warned about, never refused (punch lists #389 and #439).
--
-- The read-revision rule of 20261120163000_settings_on_the_job.sql held a job that is not a ZZ Test job to the
-- revision an attorney read: where a paper built from settings is required, where its settings change, and where it
-- is read or signed. Asked on 2026-11-29 whether to lift it, the owner said: "yes lift it, replace with a warning".
-- The warning is the client's (readRuleWarning, v2.8842). Here the refusal goes.
--
-- One function is restated, job_paper_read_problem, the one place the rule lives. Its two other answers stand: a paper
-- that is not in the Contract Book, and a paper with no clause published, which has no words to sign. Its callers are
-- not restated. No table, no column, no row, no trigger and no grant changes. CREATE OR REPLACE takes no lock on a
-- table. A second run changes nothing.

CREATE OR REPLACE FUNCTION public.job_paper_read_problem(p_job_id uuid, p_paper_id uuid)
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
DECLARE
  v_name text;
  v_rev integer;
BEGIN
  SELECT btrim(d.document_name), d.revision INTO v_name, v_rev
  FROM public.contract_template_documents d WHERE d.id = p_paper_id;
  IF NOT FOUND THEN
    RETURN 'That paper is not in the Contract Book.';
  END IF;
  IF coalesce(v_rev, 0) < 1 THEN
    RETURN v_name || ' has no clause yet. Write it in Contracts and clauses first.';
  END IF;
  -- An unread revision is no longer a problem here, on any job. The office is warned on the settings page.
  RETURN NULL;
END;
$$;

COMMENT ON FUNCTION public.job_paper_read_problem(uuid, uuid) IS
  'Punch list #389: why a job cannot take a paper built from settings as it reads today, or null. A paper that is not in the Contract Book, or one with no clause published. Until 20261129050000 it also held a job that is not a ZZ Test job to the revision an attorney read; the owner lifted that for a warning on 2026-11-29, and the job is no longer read here. Internal: asked where a paper is required, where its settings change, and where it is read or signed.';
REVOKE ALL ON FUNCTION public.job_paper_read_problem(uuid, uuid) FROM PUBLIC, anon, authenticated;
