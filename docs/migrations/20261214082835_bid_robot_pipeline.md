# 20261214082835_bid_robot_pipeline.sql (2026-12-14, v2.9747)

Extends astra_runs with pickup and completion times for the current turn, plus a priority ticket and its predecessor. The fleet and claim use identical ordering. Answers obtain a fresh ticket and clear promotion history. The assigned owner can move or undo a queued event. The change rotates the event and uses the claim lock. It never releases a running lease.

A saved, unsent, assigned plumbing bid with an active seat can use Beside me explicitly. Existing opt-outs, displaced runs, other robot claims, archived bids and personal exclusions still block new requests. No backfill or scheduler. Apply after the fleet migration. Exercise with scripts/astra/test-db.sh.
