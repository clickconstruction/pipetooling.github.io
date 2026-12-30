# Shared Astra questions

The existing authenticated astra_fleet snapshot adds teamQuestions for eligible estimating readers.
Each item contains only a bid ID, its assigned estimator ID and the open question text.
The projection uses the latest current waiting run, its unchanged owner and the assisted revision and training gates.
The caller may have no personal rows. The existing personal rows and operational totals keep their meaning.
No new grants, tables, run mutations or changes to astra_bid. Clients accept the previous snapshot shape.
The migration checks the installed function anchors, preserves grants and is safe to replay.
Run bash scripts/astra/test-assisted.sh on a disposable local cluster for the nine-role and stale-source checks.
