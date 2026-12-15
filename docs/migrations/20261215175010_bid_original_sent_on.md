# 20261215175010_bid_original_sent_on.sql (2026-12-15, v2.9802)

Edit Bid records a bid-wide historical first date separately from individual GC sends.
The migration preserves an existing date strictly earlier than all packet sends.
An equal date is treated as derived. No historical sender, version or recipient is guessed.
A missing or later parent date alongside an existing ledger is inconsistent. The migration leaves that board date unchanged to avoid triggering unrelated bid actions.
Edit Bid holds these records for review. A subsequent authorized ledger change or parent date write recomputes the date from recorded sends.
Before rollout, review discrepancies separately. A missing or later date is never copied into the original field.
Bids with no sends keep their hand stamp until a first packet captures it under lock.
After the final packet is removed, the saved original becomes the board date again.
Without an original the date clears and a delayed mirror from an older client cannot revive it while the bid still has versions.
Cover Letter and the old panel keep their existing ledger writes. Old interfaces can still display stale or ambiguous recipient information until refreshed and upgraded.

The authenticated invoker RPC locks the bid, verifies the exact set of versions and the expected ledger, and applies the change under existing policies.
The new panel waits for a matching parent, membership and ledger readback.
An uncertain result requires checking the saved dates before another attempt.
The migration does not reconstruct dates that were already overwritten.

This draft does not apply the migration.
After a separately approved merge, the database change must precede the updated client.
If the client needs to be rolled back, retain the stored dates and triggers.
See the [standalone synthetic bed](../../supabase/tests/bid_original_sent_on/standalone.sql).
