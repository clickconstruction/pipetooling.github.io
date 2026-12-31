# Check the plan used for a Robot Review question

The question_plan action of astra_bid runs before any locks, run claim or visit.
The caller supplies the question and the digest of the PDF retrieved independently through plan-fetch.
The action returns true only for a matching current file and either an exact open question visible in the team projection or the current assisted owner’s own recorded answer.
It returns null on mismatch and exposes no digest, history or plan address.
The migration preserves the RPC signature and grants and writes no rows.
Apply on main before the client goes live. The disposable test-assisted.sh scenarios exercise both passes and all roles.
