SET lock_timeout = '3s';

-- Punch list #439, finding 513's row half (the person's pick of 2026-11-30: one new column, so a paper's line reads
-- *made, email did not go*).
--
-- What was there: send-contract-for-signature marks a paper's row `sent` once its signing link is made, then hands the
-- email to the mail service. When the service refuses the email, the function answers `emailed: false` and the window
-- says so since v2.8921. The row keeps no word of it. So the paper's line on Documents → Agreements reads
-- *Sent · never opened* for a paper nobody was written to, and an office person waits on a vendor who was never asked.
--
-- What this adds: one nullable column on the paper's row, the moment its *Please sign* email last did not go.
--   * The function sets it when the mail service refuses the email, or when no mail key is set.
--   * The function clears it when a later email goes, and when a signing link is made to hand over by hand.
--   * Null on every row today, and on every paper whose email went: nothing is backfilled, since no row kept the fact.
--
-- Additive and idempotent: ADD COLUMN IF NOT EXISTS, nullable, no default, no rewrite of the table. No table is made,
-- so no fence call. No policy changes: the column is read and written under the table's own row security. The view
-- `agreements_on_file` is not touched: the list reads the column beside it, and reads its lines as before on a
-- database behind this push.

ALTER TABLE public.person_contract_documents
  ADD COLUMN IF NOT EXISTS email_failed_at timestamptz;

COMMENT ON COLUMN public.person_contract_documents.email_failed_at IS
  'Punch list #439, finding 513: the moment this paper''s Please sign email last did not go (the mail service refused it, or no mail key was set). Set and cleared by send-contract-for-signature: cleared when a later email goes or a link is made to hand over. Null when the email went, and on every paper sent before this column.';
