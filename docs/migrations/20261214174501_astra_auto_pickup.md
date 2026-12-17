# Automatic Astra pickup · 20261214174501

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

Apply after merge. No new worker process, schedule or edge deploy is required. A fresh seat starts with automatic pickup off. The dev-only switch writes the current seat with a version check. It shares the claim lock with the dispatcher. The seat stop and bid opt-out continue to take precedence.

The idle claim uses the existing bid and live shadow locks. Unassigned automatic runs may have a null owner. The first assigned estimator to read the bid takes ownership under the run lock. The revision covers the plan link, set records, drawing date, plan pages, selected version and robot book. Bump the counting rule version for new scope logic. Automatic retries skip unchanged drafts, failures and cancellations. A new revision supersedes the old automatic run without copying a private answer or changing Counts.

Use bash scripts/astra/test-db.sh or bash scripts/astra/test-auto-full.sh to check disposable cases. For rollback turn off Automatic Astra pickup before reverting the client. Keep the fields and saved work.
