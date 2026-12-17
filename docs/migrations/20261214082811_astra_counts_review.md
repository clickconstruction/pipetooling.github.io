# 20261214082811_astra_counts_review.sql (2026-12-14, v2.9746)

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

Apply once from main after Astra request rounds and fleet.
The trigger on astra_runs captures row IDs, normalized names and revision fingerprints at request time.
Older drafts with an existing worksheet stay manual.
For a completely empty worksheet the first explicit choice can establish an empty baseline.
A read never backfills a run.
The private count_log records decisions, actor, event, row, version, previous and resulting quantity and time.
The worker, fleet and other estimators receive neither field.

Only the assigned human can call astra_counts successfully.
It checks astra_bid status, current event, active seat, selected version and editable scope inside the transaction.
The server selects both fixture and quantity from the stored draft.
An explicit choice must include the latest stamp for that line.
Undo checks the row fingerprint and refuses to remove a new row with any referencing record.
Every other choice leaves rates, takeoff assignments, customer communication and the original result alone.

Verify in a disposable database with `bash scripts/astra/test-counts.sh`.
For rollback, revoke authenticated execute on public.astra_counts(uuid,uuid,uuid,text,integer,text) and revert the UI through a follow-up release.
Preserve the private log and any reviewed worksheet edits.
