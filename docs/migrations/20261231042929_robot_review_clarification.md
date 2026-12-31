# Private second looks for current assisted questions

The private clarifications table denies all direct access. The existing astra_bid gate validates the current open question, actor, PDF digest and team visibility. The clarify action requires the waiting event and a per-request UUID. The clarifications action returns only the current reader’s exchange on that event.

An opted-in astra_round checker takes one pending request after queued estimate work. It rechecks eligibility on claim, input, pulse and finish. A separate lease expires after three minutes without a pulse. The response is advisory even when the concern was withdrawn. The original event, estimate, model thread, answer and bid remain untouched. An estimate answer invalidates the clarification. No new public signatures or grants.

After merge apply with the linked push, then atomically install the reviewed checker. Older checkers skip these requests. Test with scripts/astra/test-assisted.sh and the offline Python suite.
