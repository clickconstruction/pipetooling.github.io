# Verified job closeout

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

The service-only dev_closeout_step RPC checks an active developer and keeps the plan, actor, revision, credit ID and transition times in job_closeout_runs. All application roles are denied direct access. The reservation and ledger commits lock job rows and compare the reviewed revision. Only an identical operation can resume. The final mark keeps paid history and clears only its own new paid email queue entry. A stale operation stays visible for manual review.

The office and service role may call lien_dispatch_blocks for waiver and hold reasons. Deploy before dev-mcp, mail-send-docsmit and send-lien-filing-email. If a provider step is uncertain, pause writes and reconcile its status before reverting software. Retain the journal. Exercise with scripts/pgtest-verified-job-closeout.sh against a throwaway database.
