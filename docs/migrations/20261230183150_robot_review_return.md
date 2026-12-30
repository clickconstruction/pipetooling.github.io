# Return to an assisted estimate

The visits and decisions tables in robot_review_private have RLS enabled and no client grants.
Only the existing astra_bid function can reach the private helper from the app.
It verifies the current actor, assignment, visible assisted result, event and revision under the existing locks.
The client requests a visit after the visible tab receives an eligible response.
A visit stores only that estimator’s released work and bid dates and mileage.
The previous distinct snapshot survives a refresh.
Earlier run answers are restricted to the same bid and author.
An explicit decision appends an entry with the prior ID, run, revision, subject, timestamp and actor.
A stale version or mismatched predecessor refuses the save.
No historical snapshots are populated in bulk.
The client falls back to the existing view before the migration.
Exercise both migration passes and synthetic repeat visits with bash scripts/astra/test-assisted.sh.
