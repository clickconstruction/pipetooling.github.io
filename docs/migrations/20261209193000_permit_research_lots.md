# 20261209193000_permit_research_lots.sql (2026-12-09, v2.9607)

What a morning's run did at the county ([v2.9607](../recent-features/v2.9607.md), punch list #464, step 4, the lots read ahead).

## Why

Since v2.9607 the `permit-research` function asks the county for the lots nobody has opened, before it writes its notes. Each answer is kept in `permit_lookups`, which needs no change: `looked_up_by` is already nullable, and a row a robot asked names no person. The run's own log had nowhere to say what the run did at the county, so the screen could not say how many lots wait.

## What it adds

Three counts on `permit_research_runs`, each `integer NOT NULL DEFAULT 0` and never negative:

- **`lots_asked`**: how many lots the run asked the county for.
- **`lots_found`**: how many of them the county held.
- **`lots_waiting`**: how many lots nobody has opened still wait for a later run. They are past the run's cap, past its time, or their asking failed.

No new table, so no fence call. No policy changes: the people who read the log read the new columns, and only the function writes them, as the service role.

## What a reader should know

- **A row kept before this migration reads 0, 0 and 0.** The screen says nothing about lots for such a row.
- **A dry run keeps no row**, so it counts nothing here.
- **Safe to run twice.** Each column is added only if it is missing.

## Which way the push is safe

- **The migration before the function.** The function live before v2.9607 names none of the three columns. Nothing changes.
- **The function before the migration.** The notes are written, and the run's row is refused for a column the table does not hold. So the push comes before the deploy.
- **The client** reads none of the three columns in v2.9607.

So the order is the merge, then the push, then the deploy of `permit-research` and `permit-lookup` and what `check:edge-drift` names.

## Applied

2026-12-09 at 20:40 UTC, by `bash scripts/db-push.sh` after #11185 merged at 20:39 UTC. It was the only pending migration. Read back: 1,586 files and 1,586 ledger rows, fully applied, and the regenerated types name the three columns. The six functions the drift check named were deployed between 20:40 and 20:43 UTC, and `check:edge-drift` read all 208 current.
