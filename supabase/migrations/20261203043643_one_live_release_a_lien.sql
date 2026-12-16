SET lock_timeout = '3s';

-- One live release a lien (punch list #479 step 8, finding 817).
--
-- A release of record names the affidavit it releases in fields ->> 'releasesFilingId'. Nothing tied one release to
-- one lien: two presses of Save release record around the window's reload, or two windows, could each write a row.
-- The index refuses the second live row for the same affidavit. A voided release does not count, so a release made
-- again after a void is taken. A release from before the key was kept (no releasesFilingId) is left out.
--
-- The build reads a small table once. It fails, and changes nothing, if two live releases already name one lien:
-- void the extra one in the app, then push again.
CREATE UNIQUE INDEX IF NOT EXISTS job_lien_filings_one_live_release_idx
  ON public.job_lien_filings ((fields ->> 'releasesFilingId'))
  WHERE kind = 'release_of_record'
    AND voided_at IS NULL
    AND (fields ->> 'releasesFilingId') IS NOT NULL
    AND (fields ->> 'releasesFilingId') <> '';
