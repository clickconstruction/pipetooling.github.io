# 20261231045404_independent_fable_estimator.sql (2026-12-30, v2.9972)

Adds private fable_estimates receipts, indexed by Astra run, bid and owner. Row security blocks direct client reads and writes. The fable_bid RPC checks the current user, assignment, revision, mode and existing Astra release. Server-only fable_packet seals the current rates, mileage and plan digest. Server-only fable_complete finalizes a pending job once. The public review never receives the catalog. Records follow their original bid on deletion.

Push after merge and refresh database types and catalog. No backfill. The existing Astra credential and automatic pickup behavior are unchanged.
