SET lock_timeout = '3s';

-- A form's answers, beside what we sent (punch list #452; to-dos/signer-fields/). Since v2.8887 the office fills a
-- form in ahead for an outside party: Send a paper writes what it knows of them onto the unsent row's form_values, and
-- the signing page opens those values. When the signer signs, accept-contract writes their answers over form_values,
-- so what we sent is gone and the signed record cannot say which answers the signer changed.
--
--   person_contract_documents.form_sent_values   What the paper opened with, as the send wrote it: the same shape as
--                                                form_values, a box's key to its value. Null on a paper that was sent
--                                                with nothing filled in ahead, and on every paper before this.
--
-- The send writes it beside form_values, in the browser, under the row's own policies. Nothing else writes it, and no
-- function reads it: accept-contract leaves it as it is, which is the point. A sensitive box is never filled in ahead,
-- so no sensitive answer can land here.
--
-- Who reads is who reads the row. The table's policies and its fences are per row, so a new column needs none.
--
-- One statement, one short lock. A nullable column with no default rewrites nothing. Additive and idempotent.

ALTER TABLE public.person_contract_documents
  ADD COLUMN IF NOT EXISTS form_sent_values jsonb;

COMMENT ON COLUMN public.person_contract_documents.form_sent_values IS
  'Punch list #452: what a form opened with when it was sent, a box''s key to its value, written by the send beside form_values and never by a signing. Null when nothing was filled in ahead.';
