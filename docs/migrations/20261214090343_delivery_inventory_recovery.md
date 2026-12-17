# 20261214090343_delivery_inventory_recovery.sql (2026-12-14, v2.9751)

**Applied**: the drift check CI ran on 2026-12-16 at 22:36 UTC found it in the ledger, with 1634 local files and 1634 remote versions.

Apply after merge before deploying the new client.
The existing arrival and landing calls keep their signatures and role checks.
No historical data is updated.

## Release order

Queue this PR when a database operator can run the repository push script right after merge.
Pages warns on replacement of an existing function and may publish first.
Until the new columns are present a newer client keeps the original arrival and first posting and offers no unverified recovery.
An older client can still record and post against the new schema.
Reload it to see recovery actions.
A receipt saved before the migration without a successful posting needs an office check, including one in flight at cutover.

After the push, check the migration ledger for this stamp and verify the live Pages revision with `npm run check:live -- 11363`.
Under the approved test account, use only a synthetic order on a test job.
Stop the inventory call after saving the arrival, reopen the card and retry.
Confirm one receipt, one movement per matched line, and no open retry after refresh.

## Recovery

A trigger on a new full order arrival saves the matched name in `pending_inventory` and a fingerprint of the PO, its usable lines, parts and quantities in `inventory_stamp`.
The original caller must still be able to take deliveries on this job.
The helper uses one explicit pick before a unique typed name.
A wait, short load, missing match, ambiguous match or empty order gets no marker.
The office still handles those cases from the bill where appropriate.

The inventory RPC locks the arrival, then takes a transaction lock for the pair of job and resolved PO.
Another call for the same receipt returns its saved result.
Another receipt for that pair clears its marker without writing movements.
Other jobs can receive the same PO independently.
Each movement and the success receipt commit together, so a write error leaves the pending marker intact.
A conflicting Unsorted box can be corrected before retry.
A changed order closes the request for office review.
An unmarked arrival cannot gain stock by acquiring a match later.
The manual invoice path has no shared receipt key and must be checked separately.

## Checks

Run `npm run test:pg:delivery-arrivals` against the disposable local database.
The scenario tests an interruption on the second movement, preserved delivery date, independent jobs, receipt replay, changed quantities, old unmatched receipts, access checks and an empty recovery list after success.
The app tests cover both entry points, reloading, repeat presses, lost replies and short loads.
