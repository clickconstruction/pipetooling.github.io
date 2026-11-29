SET lock_timeout = '3s';

-- The job a bid became also answers its Click number (punch list #306, findings 501 and 502 of 2026-11-29).
--
-- 20261129052954 gave the Bid Board one narrow door to the job a bid became: bid_job_doors and
-- bid_board_job_doors answer the job's id, its HCP number, its Drive folder link and its photo count. A job made in
-- the app has a Click number and no HCP number, so for such a job the door answered an empty number, and the J camera
-- and the J folder said "the job" where the row's own chip reads a number. An estimator and a primary, whom the pair
-- is drawn for, read no jobs_ledger row, so only this door can name the job for them.
--
-- What changes: the view and the function answer click_number too, as the last column. Nothing else: the same gate
-- (caller_reads_bid, untouched), the same one row a bid, the same grants. Still no money, no customer and no name.
--
--   1. bid_job_doors: CREATE OR REPLACE with click_number added at the end, which is the one place a view takes a
--      new column without being dropped. Its options are written again, since a replace keeps none it is not given.
--   2. bid_board_job_doors(p_bid_ids): its answer gains a column, which CREATE OR REPLACE refuses, so it is dropped
--      and made again in this one transaction, with its comment and its grants. Nothing depends on it.
--
-- The client on main reads hcp_number alone and ignores a column it does not know, so this goes before the client.
--
-- Idempotent: a second run replaces the view with the same columns and drops and makes the same function. No table
-- is made and no lock is taken on jobs_ledger or bids.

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
  )::integer AS photo_count,
  j.click_number
FROM public.jobs_ledger j
WHERE j.bid_id IS NOT NULL
  AND public.caller_reads_bid(j.bid_id)
ORDER BY j.bid_id, j.created_at DESC, j.id;

COMMENT ON VIEW public.bid_job_doors IS
  'The job each bid became, for the Bid Board''s J camera and J folder (punch list #306, PR 6): the job''s id, its HCP number and its Click number, its Drive folder link and how many photos the app holds for it, and nothing else of the job. One row a bid, the newest job. It runs with its owner''s rights, since an estimator and a primary read no jobs_ledger row, and keeps only bids the caller reads (caller_reads_bid, which reads bids as the caller). security_barrier: no condition a caller adds is tried before that gate. No policy on jobs_ledger changes.';

-- A replaced view keeps its grants. They are written again so this file alone says who reads it.
REVOKE ALL ON public.bid_job_doors FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.bid_job_doors TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.bid_board_job_doors(uuid[]);
CREATE FUNCTION public.bid_board_job_doors(p_bid_ids uuid[])
RETURNS TABLE (
  bid_id uuid,
  job_id uuid,
  hcp_number text,
  drive_link text,
  photo_count integer,
  click_number text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT d.bid_id, d.job_id, d.hcp_number, d.drive_link, d.photo_count, d.click_number
  FROM public.bid_job_doors d
  WHERE d.bid_id = ANY (COALESCE(p_bid_ids, '{}'::uuid[]))
$$;

COMMENT ON FUNCTION public.bid_board_job_doors(uuid[]) IS
  'The Bid Board''s read of the job each listed bid became (punch list #306, PR 6): bid_job_doors for a list of bids, the job''s Click number with it since findings 501 and 502. It answers only for bids the caller reads, so an estimator and a primary learn their own bids'' jobs and nobody learns another''s. SECURITY INVOKER: every gate is the view''s.';

REVOKE ALL ON FUNCTION public.bid_board_job_doors(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bid_board_job_doors(uuid[]) TO authenticated, service_role;
