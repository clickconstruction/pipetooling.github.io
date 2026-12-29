# 20261229225952_bid_plumbing_labels.sql (2026-12-29, v2.9934)

Adds bid_plumbing_labels, an independent revisioned row for a visible human plumbing bid. Users who can research permits may read. Developers, the assigned estimator or account manager can save. Unassigned bids are open to the permit team. The table carries the normal training, twin and archive restrictions. A trigger stamps each write with the signed-in actor and a new revision. Existing prices, activities and outcomes remain untouched.

The developer-only security invoker seed_bid_plumbing_labels RPC previews counts by default. Its input is a JSON array of bid IDs, unchanged bid timestamps and reduced field evidence. Applying inserts only new rows. Conflicting, weak or absent clues supply no accepted label. The second field requires reviewed evidence. No filenames, bid names, plan text or customer details belong in the seed.

Push after merge before the Pages build, then regenerate the client and kernel types. Verify a preview, duplicate skips and stale revision handling. To roll back, revert the UI first and retain decisions.
