# Edit Job Collections routing

Apply with the linked database push after merge and before the client rolls out. Refresh generated types. Existing rows keep a null collections_process and the billed flag behavior. There is no backfill.

job_collections_resolution supports preview, queue, lien, dispute, resume and return. It compares the financial snapshot under locks, checks office and job permissions, uses the existing flag writer for payment follow-up and preserves any earlier queue during a dispute. A trigger protects the process column and clears it with the flag on payment or release. A dispute opens or joins an internal case for the job’s payer under the existing claim and release guards. The two automatic membership predicates in legal_claim_jobs now include explicit disputes and exclude lien-only reviews. The migration fails if the known predicates have changed. The private scope balance mirrors Legal Desk and excludes unbilled work on explicit reviews.

Verify role denial, stale payments, a working job with drafts, paid history, a referred matter and manual scope. Roll back the client first if necessary. Keep the additive data and history intact and review any open pre-billing processes before reverting the membership rules.
