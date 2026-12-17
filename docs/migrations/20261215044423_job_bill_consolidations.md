# Consolidated Stripe collections

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

One service-only reservation per job holds the original bill IDs, amounts, bank payment references, developer, replacement ID and plan hash. No customer URL is stored. All nine application roles have no direct table or settlement privileges.

Prepared means the draft passed validation and original links may be in the process of being retired. Collecting locks changes to payment allocations and the underlying invoice amounts while a card payment can arrive. Paid commits atomically with allocation. A second signed success event returns paid without more allocations.

Deploy the migration and stripe-webhook before enabling the developer verbs. If a payment races a void, inspect Stripe and the ledger before recovery. Never delete a reservation to retry a charge. A voided or externally modified replacement requires manual reconciliation. This version supports one consolidation per job.
