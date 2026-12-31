# 20261231061051_fable_automatic_extra.sql (2026-12-31, v2.9974)

Extends the existing private Fable receipts with automatic origin, batch handle, page count and next poll time.
A scheduler invokes fable-estimate when work is ready.
Service-only functions serialize pickup against interactive requests, attach an acknowledged batch once and lease result polling.
Only the active owner sees progress through the existing review RPC.
A receipt without a batch times out in four minutes.
An accepted batch gets 25 hours, with normal release checks repeated on completion.

Deploy fable-estimate alongside the migration and verify both cron and provider status.
Pausing the fable-estimate cron stops new pickup and polling.
