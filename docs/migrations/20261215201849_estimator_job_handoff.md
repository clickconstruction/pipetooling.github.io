# Estimator jobs and temporary site access

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

`estimator_jobs` returns 25 jobs plus one lookahead, filtered by role, bid, accepted estimate, job account manager or temporary coverage. It skips billing-only and ZZ jobs. `job_handoff` checks the current actor, job, paperwork, active status and operation on each call. Scope and notes never grant entry-code reveal permission. The existing ledger and thread policies and the money predicate stay unchanged.

Three tables under `job_handoff_private` hold office links, entry metadata and actor/request audit events. No direct client access. Values go to Supabase Vault. The regular thread receives a fixed notice. The shared view joins note IDs to the same job. Repeated requests are deduplicated per actor. A replacement, removal or reveal requires the current revision. A change of site, customer or departure from active work clears entries and links. Delete cascades dispose of Vault values. Expired entries immediately fail reads. The hourly cron task removes expired rows. Confirm Vault, pg_cron and the execution grants on the target before activation. Review existing plaintext instructions separately.

## Release and verification

Push this migration through the normal post-merge database workflow before serving the new client. Regenerate both type files through the normal type refresh. Check an assigned worker on a phone, an unassigned worker, another estimator, removal and a reassignment using synthetic records. Confirm the code never appears in the regular thread or push payload. Verify office links expire. If the client needs to be rolled back, keep cleanup running and revoke the two new RPC grants until the issue is resolved.

## Local test

From the repository root, make `@electric-sql/pglite@0.3.7` available to Node via a temporary NODE_PATH, with Playwright Chromium installed. Run `node scripts/jobHandoff/check.cjs` and `node scripts/jobHandoff/browser.cjs`. Set ARTIFACTS to an existing local directory for screenshots. Never run the fixture file against a shared database.

The scripts apply the migration twice in memory, with the existing job relationship function. The browser mounts the application estimator page, Job Mode details with its original notes hook and panel, and the office handoff controls. It uses the real Supabase client against a Playwright fixture transport. Session identity, unrelated reads, the notes policy wrapper, paperwork flags, Vault and realtime delivery are test doubles. The existing helper predicate runs for crew reads. An insert signal exercises the mounted crew thread listener. The browser clock advances one minute to verify updates, draft retention and revocation while both screens stay open. The database test runs the scheduled cleanup statement directly. This does not test production sign-in, Supabase Vault encryption, hosted policies, push delivery or cron execution.
