# 20261130035956_paper_email_did_not_go.sql (2026-11-29, v2.9015)

Punch list #439, finding 513's row half. One nullable column, `person_contract_documents.email_failed_at`: the moment a paper's *Please sign* email last did not go.

`send-contract-for-signature` marks a row `sent` once its signing link is made, then hands the email to the mail service. When the service refused the email the row kept no word of it, so the paper's line on Documents → Agreements read *Sent · never opened* for a paper nobody was written to. The function now sets the column when the email does not go, and clears it when a later email goes or a link is made to hand over. The list reads the column beside the `agreements_on_file` view, which is not touched.

Additive and idempotent: `ADD COLUMN IF NOT EXISTS`, nullable, no default, no rewrite of the table, nothing backfilled. No table is made, so no fence call, and no policy changes.

**Order on prod:** push this first, then deploy `send-contract-for-signature`. Either order is safe: the function writes the column by itself after the send and logs a refusal, and the client reads the column by itself and reads its list as before when the database has none. Until both are done, a line reads *Sent* as it does today.

**Read back after the push:** the column exists and is null on every row.

**Applied** to prod: the ledger held this version, under this file's name, on 2026-11-30 at 06:20 UTC, 1,539 versions applied against 1,539 files on `origin/main`, read through the dev seat's `check_migration_ledger` in the docs pass after #10416 (`npm run check:migration-drift` was not run: the worktree is not linked). `send-contract-for-signature` was deployed after it, on 2026-11-30 at 04:54 UTC (version 87, by `supabase functions list` in the same pass), so both halves of the order above are done.
