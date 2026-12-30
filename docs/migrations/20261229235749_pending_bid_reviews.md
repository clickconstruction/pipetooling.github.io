# 20261229235749_pending_bid_reviews.sql (2026-12-29, v2.9936)

Replaces two invoker trigger functions on bids. The first send, clearing a send, adoption and final outcomes retire old decisions. A routine edit preserves a pending review. Sent archives and restores use the review path, including its assignment checks. Existing bid policies, history and schema stay in place. No backfill.

Push after merge. Test a pending bid through park, extend, archive, restore and final outcome. Check the sent date, value and notes at each step. To roll back, remove client actions first and reconcile pending holds before reverting the functions, since the older triggers clear pending decisions on edits.
