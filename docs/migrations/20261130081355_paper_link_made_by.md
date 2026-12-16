# 20261130081355_paper_link_made_by.sql (2026-11-30, v2.9054)

Punch list #458, step 2. Two nullable columns on `person_contract_documents`: `link_made_by`, the user who last made the paper's signing link by hand, and `link_made_at`, when.

When an outside company signs, `accept-contract` tells whoever pressed **Send email**, read from the kept copy of that email. A link made with **Show the signing link**, texted or shown as a code, kept nobody, so nobody on our side heard when it was signed. `send-contract-for-signature` now writes the maker when a link is made with nothing emailed, or when an email does not go, and takes the maker off when an email goes after. `accept-contract` reads the maker once the paper is signed and tells that person by push and by email.

Additive and idempotent: `ADD COLUMN IF NOT EXISTS`, nullable, no default, no rewrite of the table, nothing backfilled. No table is made, so no fence call, and no policy changes. `link_made_by` carries no foreign key on purpose: a reference to `public.users` would take a lock on `users`, and the reader already treats an account that is gone or archived as nobody to tell.

**Order on prod:** push this, then deploy `send-contract-for-signature` and `accept-contract`. Either order is safe. Each function writes or reads the columns by itself, best effort, and logs a refusal: on a database behind this push every link is still made and every signature still tells the email's sender, as before. Until all three are done, a paper signed off a link made by hand tells nobody, as today.

**Read back after the push:** both columns exist and are null on every row.

**Applied** to prod on 2026-11-30 at 09:04 UTC, by the pushing session's own report: the ledger held this version, under this file's name, on 2026-11-30 at 16:24 UTC, 1,541 versions applied against 1,541 files on `origin/main`, read through the dev seat's `check_migration_ledger` in the docs pass after #10453. `send-contract-for-signature` was deployed after it at 09:05 UTC (version 88) and `accept-contract` at 09:06 UTC (version 76), after #10469 merged at 08:54, by `supabase functions list` in the same pass, so all three halves of the order above are done; the two *Redeploy required* notes for v2.9054 in `EDGE_FUNCTIONS.md` are left as they stand, since two held PRs write beside them.
