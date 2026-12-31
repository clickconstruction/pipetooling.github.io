# 20261231070921_fable_large_plan_recovery.sql (2026-12-31, v2.9976)

A service-only probe and guarded claim recover an interrupted first automatic upload after provider reconciliation.
The old receipt stays on file.
Existing eligibility, per-owner locking and daily caps apply.
A manual retry disqualifies the interrupted request.
The scheduler wakes for eligible interrupted uploads as well as new bids and receipt polls.

A private partial column retains unpriced lines following the same release checks.
The total stays null and the existing history and completed comparison exclude those rows.
The migration reopens result polling only for current unpriced or incomplete responses under 23 hours old.
The worker distinguishes output limits, declined requests and batch failures without storing raw provider errors.
It never requests another paid estimate for those responses.
