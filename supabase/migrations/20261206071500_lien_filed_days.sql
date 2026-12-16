SET lock_timeout = '3s';

-- The Lien desk reads a filed lien's filing day at any age (v2.9393, run 23's finding 902, card #472 step 8).
--
-- A lien in place carries its suit day, § 53.158: a year from the last day its affidavit could have been filed. The
-- desk took that day from its two list reads. list_lien_affidavit_windows keeps a job only while its day is no more
-- than seven days past, and list_lien_closed_days keeps an older day only where nothing was filed. So from the eighth
-- day after its filing day a filed lien had no day on the desk: no suit day, no *Lien in place* row with Call counsel,
-- no red chip and no place in the lapsed bin, for any real lien.
--
-- lien_affidavit_days() already works the day out for every billed, unpaid, collectible job, whatever its day and
-- filed or not, and checks its own reader. This adds one read of it: the jobs with a live filed affidavit. No table,
-- and no existing function changes: the windows and the closed days answer what they answered.
--
-- The day follows the job's last month of work as it stands today, the rule the job's own Liens window reads by.
-- Whether a filed lien's suit day should hang on the day as it stood at filing is a separate question, left open.

CREATE OR REPLACE FUNCTION public.list_lien_filed_days()
RETURNS TABLE (
  job_id uuid,
  deadline date,
  last_month text,
  month_source text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.job_id, d.deadline, d.last_month, d.month_source
  FROM public.lien_affidavit_days() d
  WHERE d.filed
  ORDER BY d.deadline, d.job_id;
$$;

COMMENT ON FUNCTION public.list_lien_filed_days() IS
  'Lien desk (v2.9393): the last day to file, at any age, of each billed, unpaid, collectible job with a live filed lien affidavit, from lien_affidavit_days(). The desk works a lien''s § 53.158 suit day out of it where its windows and closed days have no row. Readers: dev, assistant, master_technician, service role (checked in lien_affidavit_days).';

-- Supabase's default privileges hand a new function to anon, authenticated and service_role; this one is the signed-in readers' and the service role's, as the two list reads are.
REVOKE ALL ON FUNCTION public.list_lien_filed_days() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_lien_filed_days() TO authenticated, service_role;
