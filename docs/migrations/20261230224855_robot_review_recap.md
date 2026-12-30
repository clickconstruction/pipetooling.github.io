# Private Robot Review list comparisons

The existing astra_bid RPC dispatches review_recap before any bid locks or assignment.
The first bid and up to eleven additional IDs are checked independently.
The private stable helper requires an authorized active human with the current eligible assigned assisted run and history under the same actor.
Unseen work returns a first-visit marker only.
Comparable snapshots and recent decisions stay off the shared fleet and out of browser storage.
The picker reads current visit data without writing a visit or claiming a run.
The existing review_visit action still advances the baseline only in the full review.
The migration changes no grants on the app RPC and writes no data.
Apply with the standard linked push after merge and before the client deploy.
Test both passes and compare the read with the following visit in scripts/astra/test-assisted.sh.
