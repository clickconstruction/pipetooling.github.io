SET lock_timeout = '3s';

-- Punch list #501, step 2: one link to a few of a job's photos.
--
-- 1. job_photo_shares: a link, by its SHA-256, to up to ten photos of one job (job_photo_notes rows). Whoever may add
--    a photo to the job makes one, from the Job photos window. The page /ph/<link> shows those photos and their words
--    with no sign-in, through the photo-share function, which reads with the service role. A link ends 30 days after
--    it is made and can be turned off before that; turned off stays off. The function counts each outside open.
-- 2. job_site_is_secret(job): whether a job's site has secrecy on (#439), for a caller who may open the job. A field
--    login cannot read site_secrecy, and both share presses hold on a secret site, so the client asks this.
-- 3. A link is refused on a secret site by the insert policy itself, and the open door reads the same core, so a link
--    made before secrecy was turned on opens nothing while it is on.

CREATE TABLE IF NOT EXISTS public.job_photo_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- The link's SHA-256 in hex. The link itself is with whoever it was sent to, never here.
  token_hash text NOT NULL
    CONSTRAINT job_photo_shares_hash_shape CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  job_id uuid NOT NULL REFERENCES public.jobs_ledger(id) ON DELETE CASCADE,
  -- The photos, in the order they are shown: job_photo_notes ids of this job. A photo since deleted is skipped.
  photo_ids uuid[] NOT NULL
    CONSTRAINT job_photo_shares_some_photos CHECK (cardinality(photo_ids) BETWEEN 1 AND 10),
  made_by uuid DEFAULT auth.uid() REFERENCES public.users(id) ON DELETE SET NULL,
  made_at timestamptz NOT NULL DEFAULT now(),
  -- From the same now() as made_at, so a link ends exactly 30 days after it is made.
  ends_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  cut_at timestamptz,
  cut_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  opens integer NOT NULL DEFAULT 0
    CONSTRAINT job_photo_shares_opens_counted CHECK (opens >= 0),
  first_opened_at timestamptz,
  last_opened_at timestamptz
);

COMMENT ON TABLE public.job_photo_shares IS
  'Punch list #501: a link to up to ten photos of one job, by the link''s SHA-256. Made from the Job photos window by whoever may add a photo to the job, opened with no sign-in at /ph/<link> through the photo-share function. Ends 30 days after it is made, or when cut_at is set, which stays set.';

CREATE UNIQUE INDEX IF NOT EXISTS job_photo_shares_token_idx ON public.job_photo_shares (token_hash);
CREATE INDEX IF NOT EXISTS job_photo_shares_job_idx ON public.job_photo_shares (job_id, made_at DESC);

-- Whether a job's site has secrecy on, with no check of the caller. The open door and the wrapper below read it.
CREATE OR REPLACE FUNCTION public.job_site_secret_core(p_job_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.job_required_papers r
    JOIN public.site_secrecy s ON s.id = r.site_secrecy_id
    WHERE r.job_id = p_job_id AND s.turned_off_at IS NULL
  );
$$;

COMMENT ON FUNCTION public.job_site_secret_core(uuid) IS
  'Punch list #501, internal: true while a job carries a paper of a site whose secrecy is on (#439). No check of the caller. The service role alone.';
REVOKE ALL ON FUNCTION public.job_site_secret_core(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.job_site_secret_core(uuid) TO service_role;

-- The same, for a signed-in caller who may open the job. Anyone else is told false, so the answer says nothing of a
-- job they cannot open.
CREATE OR REPLACE FUNCTION public.job_site_is_secret(p_job_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
  SELECT public.can_report_stage_progress(p_job_id) AND public.job_site_secret_core(p_job_id);
$$;

COMMENT ON FUNCTION public.job_site_is_secret(uuid) IS
  'Punch list #501: true when the caller may open the job and its site has secrecy on (#439). The Job photos window asks it before it offers to share a photo.';
REVOKE ALL ON FUNCTION public.job_site_is_secret(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.job_site_is_secret(uuid) TO authenticated;

-- One outside open of a link, counted by the photo-share function.
CREATE OR REPLACE FUNCTION public.job_photo_share_opened(p_id uuid)
RETURNS void
LANGUAGE sql SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.job_photo_shares
  SET opens = opens + 1, first_opened_at = coalesce(first_opened_at, now()), last_opened_at = now()
  WHERE id = p_id;
$$;

COMMENT ON FUNCTION public.job_photo_share_opened(uuid) IS
  'Punch list #501, internal: counts one outside open of a photo link. The service role alone, from the photo-share function.';
REVOKE ALL ON FUNCTION public.job_photo_share_opened(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.job_photo_share_opened(uuid) TO service_role;

-- A cut is stamped here and stays: a signed-in caller cannot set its time, name someone else, or take it back.
CREATE OR REPLACE FUNCTION public.job_photo_shares_stamp_cut()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF OLD.cut_at IS NOT NULL THEN
    NEW.cut_at := OLD.cut_at;
    NEW.cut_by := OLD.cut_by;
  ELSIF NEW.cut_at IS NOT NULL THEN
    NEW.cut_at := now();
    NEW.cut_by := auth.uid();
  ELSE
    NEW.cut_by := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS job_photo_shares_stamp_cut ON public.job_photo_shares;
CREATE TRIGGER job_photo_shares_stamp_cut
  BEFORE UPDATE ON public.job_photo_shares
  FOR EACH ROW EXECUTE FUNCTION public.job_photo_shares_stamp_cut();

ALTER TABLE public.job_photo_shares ENABLE ROW LEVEL SECURITY;

-- A link is read by its maker and by the office and the estimators, on a job they may open.
DROP POLICY IF EXISTS job_photo_shares_select ON public.job_photo_shares;
CREATE POLICY job_photo_shares_select ON public.job_photo_shares FOR SELECT TO authenticated
  USING (public.can_report_stage_progress(job_id) AND (made_by = auth.uid() OR public.is_office_or_estimator()));

-- Made by whoever may add a photo to the job, as themselves, of that job's own added photos, never on a secret site.
-- The photos are counted under the caller's own read of job_photo_notes, so a photo they cannot read cannot be shared.
DROP POLICY IF EXISTS job_photo_shares_insert_own ON public.job_photo_shares;
CREATE POLICY job_photo_shares_insert_own ON public.job_photo_shares FOR INSERT TO authenticated
  WITH CHECK (
    made_by = auth.uid()
    AND public.can_report_stage_progress(job_id)
    AND NOT public.job_site_is_secret(job_id)
    AND (
      SELECT count(*) FROM public.job_photo_notes n
      WHERE n.id = ANY (job_photo_shares.photo_ids) AND n.job_id = job_photo_shares.job_id AND n.added_at IS NOT NULL
    ) = cardinality(photo_ids)
  );

-- Turned off by its maker or the office. The trigger above holds the change to the cut alone.
DROP POLICY IF EXISTS job_photo_shares_cut ON public.job_photo_shares;
CREATE POLICY job_photo_shares_cut ON public.job_photo_shares FOR UPDATE TO authenticated
  USING (public.can_report_stage_progress(job_id) AND (made_by = auth.uid() OR public.is_office_or_estimator()))
  WITH CHECK (public.can_report_stage_progress(job_id) AND (made_by = auth.uid() OR public.is_office_or_estimator()));

-- A signed-in caller writes only what a new link needs and what a cut needs; the count and the end are the table's.
REVOKE ALL ON public.job_photo_shares FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.job_photo_shares FROM authenticated;
GRANT SELECT ON public.job_photo_shares TO authenticated;
GRANT INSERT (token_hash, job_id, photo_ids, made_by) ON public.job_photo_shares TO authenticated;
GRANT UPDATE (cut_at) ON public.job_photo_shares TO authenticated;

-- House rules for every CREATE TABLE: the training-mode blocks, the digital-twin fence and the archived seal.
SELECT public.apply_read_only_write_blocks();
SELECT public.apply_read_only_stmt_blocks();
SELECT public.apply_digital_twin_write_blocks();
SELECT public.apply_archived_read_blocks();
