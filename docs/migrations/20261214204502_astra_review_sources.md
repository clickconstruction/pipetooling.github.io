# Astra review timing and PDF sources

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

This migration adds fields to two existing JSON responses.
The fleet query returns the request time and the original review timestamp for early drafts without either worker stamp.
Only the review state has a reliable legacy transition time.
Approvals, heartbeats and unrelated updates never serve as a finish time.
The bid query adds the worker's plan digest only inside an already visible draft.
The browser verifies the bytes returned by plan-fetch against that digest before rendering a cited page.
Changed or partially served PDFs never show as the source of a quantity.
The migration guards each projection and preserves the installed functions' authorization checks, signatures, grants and queue behavior.
It creates no new RPC or table and writes no bid or run records.
The local scripts/astra/test-db.sh exercises migration replay, hidden results and legacy timing.
