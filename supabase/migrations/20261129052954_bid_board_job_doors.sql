SET lock_timeout = '3s';

-- The job a bid became, for the Bid Board (punch list #306, PR 6; the owner, 2026-11-10: keep the bid's pair and the
-- job's pair apart, lettered B and J, and let estimators see the job's photos).
--
-- The board draws a J camera and a J folder beside the bid's own pair once the bid has a job. For that it needs four
-- facts of the job: its id, its number, its Drive folder link and how many photos it holds. An estimator and a primary
-- read the board and read no jobs_ledger row, and no policy on jobs_ledger changes here. So the four facts leave
-- through one narrow door, and nothing else of the job does: no money, no customer, no name.
--
-- Who is answered: whoever can read the bid, as bids' own policies say it for that caller. That is the office, an
-- estimator, a primary on a bid they estimate, manage or made, and a digital twin on its own bid. A helper, a
-- subcontractor, a superintendent, an archived account and nobody signed in read no bid and are answered nothing.
--
--   1. caller_reads_bid(p_bid_id): whether the caller reads that bid. SECURITY INVOKER and plpgsql, so its read of
--      bids always runs as the caller under bids' policies and is never folded into a query that runs as someone else.
--   2. bid_job_doors: a view over jobs_ledger that runs with its owner's rights (it must, to read a job the caller
--      cannot) and keeps only the jobs of bids the caller reads, through (1). security_barrier, so no condition a
--      caller adds is tried on a row before that gate. One row a bid: the newest job wins, as the board's own index
--      does (indexJobsByBidId).
--   3. bid_board_job_doors(p_bid_ids): the board's read, the view for a list of bids. SECURITY INVOKER.
--
-- The photo count is the photos the app holds for the job from its four own sources, each counted as the
-- uploaded_photos view counts it: a saved report's photos, a box's photos, a checklist answer's own photo, and an
-- added job photo. A picture that came by text is not counted: its job is worked out through its conversation. The
-- count sets the J camera's colour and number. The Job photos window reads the photos themselves.
--
-- Idempotent: CREATE OR REPLACE throughout. No table is made and no lock is taken on jobs_ledger or bids.

CREATE OR REPLACE FUNCTION public.caller_reads_bid(p_bid_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM public.bids b WHERE b.id = p_bid_id);
END;
$$;

COMMENT ON FUNCTION public.caller_reads_bid(uuid) IS
  'Whether the caller reads this bid, as bids'' own policies answer them (punch list #306, PR 6). SECURITY INVOKER and plpgsql on purpose: the read of bids runs as the caller wherever the function is called from, a view that runs with its owner''s rights included. bid_job_doors gates on it.';

REVOKE ALL ON FUNCTION public.caller_reads_bid(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.caller_reads_bid(uuid) TO authenticated, service_role;

CREATE OR REPLACE VIEW public.bid_job_doors
WITH (security_invoker = false, security_barrier = true)
AS
SELECT DISTINCT ON (j.bid_id)
  j.bid_id,
  j.id AS job_id,
  j.hcp_number,
  j.google_drive_link AS drive_link,
  (
    (SELECT count(*) FROM public.report_photos p WHERE p.job_id = j.id AND p.report_id IS NOT NULL)
    + (SELECT count(*) FROM public.job_box_photos b WHERE b.job_id = j.id)
    + (SELECT count(*) FROM public.stage_checklist_answers a
       WHERE a.job_id = j.id AND a.report_photo_id IS NULL
         AND (a.photo_storage_path IS NOT NULL OR a.photo_drive_file_id IS NOT NULL))
    + (SELECT count(*) FROM public.job_photo_notes n WHERE n.job_id = j.id AND n.added_at IS NOT NULL)
  )::integer AS photo_count
FROM public.jobs_ledger j
WHERE j.bid_id IS NOT NULL
  AND public.caller_reads_bid(j.bid_id)
ORDER BY j.bid_id, j.created_at DESC, j.id;

COMMENT ON VIEW public.bid_job_doors IS
  'The job each bid became, for the Bid Board''s J camera and J folder (punch list #306, PR 6): the job''s id, number, Drive folder link and how many photos the app holds for it, and nothing else of the job. One row a bid, the newest job. It runs with its owner''s rights, since an estimator and a primary read no jobs_ledger row, and keeps only bids the caller reads (caller_reads_bid, which reads bids as the caller). security_barrier: no condition a caller adds is tried before that gate. No policy on jobs_ledger changes.';

-- A new view takes the schema's default grants. It is read, by the signed-in role and the service role alone.
REVOKE ALL ON public.bid_job_doors FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.bid_job_doors TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.bid_board_job_doors(p_bid_ids uuid[])
RETURNS TABLE (
  bid_id uuid,
  job_id uuid,
  hcp_number text,
  drive_link text,
  photo_count integer
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT d.bid_id, d.job_id, d.hcp_number, d.drive_link, d.photo_count
  FROM public.bid_job_doors d
  WHERE d.bid_id = ANY (COALESCE(p_bid_ids, '{}'::uuid[]))
$$;

COMMENT ON FUNCTION public.bid_board_job_doors(uuid[]) IS
  'The Bid Board''s read of the job each listed bid became (punch list #306, PR 6): bid_job_doors for a list of bids. It answers only for bids the caller reads, so an estimator and a primary learn their own bids'' jobs and nobody learns another''s. SECURITY INVOKER: every gate is the view''s.';

REVOKE ALL ON FUNCTION public.bid_board_job_doors(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bid_board_job_doors(uuid[]) TO authenticated, service_role;
