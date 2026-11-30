SET lock_timeout = '3s';

-- Punch list #458, step 2 (a paper signed off a signing link or a code: whoever made the link is told).
--
-- What was there: when an outside company signs, accept-contract tells whoever pressed Send email on the paper, read
-- from the kept copy of the Please sign email (punch list #439). A paper handed over as a link has no such copy: the
-- office made the link with Show the signing link, texted it or showed it as a code, and nobody on our side heard when
-- it was signed.
--
-- What this adds: two nullable columns on the paper's row, who made its signing link by hand and when.
--   * send-contract-for-signature sets them when a link is made with nothing emailed (link mode).
--   * It clears them when the paper is emailed after that, since the newest send is then the email's.
--   * accept-contract reads them once the paper is signed, and tells that person by push and by email.
--   * Null on every row today: nothing is backfilled, since no row kept who made a link.
--
-- No foreign key on purpose: a reference to public.users would take a lock on users, the busiest table there is, and
-- the reader already treats an account that is gone or archived as nobody to tell.
--
-- Additive and idempotent: ADD COLUMN IF NOT EXISTS, nullable, no default, no rewrite of the table. No table is made,
-- so no fence call. No policy changes: the columns are read and written under the table's own row security, and the
-- functions write them with the service role.

ALTER TABLE public.person_contract_documents
  ADD COLUMN IF NOT EXISTS link_made_by uuid,
  ADD COLUMN IF NOT EXISTS link_made_at timestamptz;

COMMENT ON COLUMN public.person_contract_documents.link_made_by IS
  'Punch list #458: the user who last made this paper''s signing link by hand (Show the signing link, nothing emailed). Set by send-contract-for-signature in link mode and cleared when the paper is emailed after. accept-contract tells this person when the paper is signed. No foreign key: users is not locked for it. Null on a paper that only ever went by email.';

COMMENT ON COLUMN public.person_contract_documents.link_made_at IS
  'Punch list #458: when link_made_by made the signing link. Null with link_made_by.';
