# 20261204121600_robot_copy_seal_taken_back.sql (2026-12-04, v2.9339)

`20261204105800_robot_copy_seal.sql` is taken back, whole (punch list #468, `to-dos/robots-bid-alongside/README.md`, step 1). The three policies named `robot_copy_seal` and the function `sealed_robot_copy_ids()` are dropped.

**Not applied yet.** It is pushed at its merge by `bash scripts/db-push.sh` from a checkout at `origin/main`, and this line is amended then.

## Why

- **The seal's rule had a fault.** It closed a robot's copy of a bid while the estimator's bid had no `bid_date_sent`, which is the Audits tab's rule. The robot's envelope goes by another rule: it opens on a scored run, and a best effort recorded on the Cover Letter scores a run before the send. The envelope's line by line diff reads the copy's count rows and prices. Under the seal that diff would have come up empty.
- **It had not happened.** Prod held no scored run on a bid not sent, and no best effort on a bid not sent. 18 runs had been scored against a best effort before, so the next one would have met it.
- **The seal was a pick nobody made.** Taunya was away. The managing session wrote a hold on the mend before its merge, and the building thread did not read it in time. A change with a fault found forty minutes after its push is not one to leave on prod with nobody to look at the live screens.

## What it changes

Safe to run twice. It makes no table and writes no row.

- `DROP POLICY IF EXISTS robot_copy_seal` on `bids_count_rows`, `bid_pricing_assignments` and `bids_submission_entries`. The policies go first, since they read the function.
- `DROP FUNCTION IF EXISTS public.sealed_robot_copy_ids()`.

## What is true after it

The tables are as they were before 2026-12-04 at 11:34 UTC. No rule sets a robot's copy apart. An estimator, an assistant, a controller, a master technician and a dev read every copy's count rows, prices and notes, and a primary reads those inside their own scope. The screens alone hold the blind rule, as they had since the copies began. So what step 1 of the card found is open again.

The seal stood for under an hour. Two copies were sealed in that time, one with rows.

## What comes after

- **The corrected seal** is a PR of its own, not armed: the same function and policies, with a copy open once its bid is sent or a run of the copy is scored. It is Taunya's to arm, with someone signed in to look at the screens after its push.
- **The function's type and its line in the dev seat's catalog** come out in a small PR after this push.
- **The bed `robot-copy-seal`** is unlisted and its files removed here, since the policies it proves are gone. The corrected seal brings it back.

## To undo this

Run `20261204105800_robot_copy_seal.sql` again in a migration of its own. That would bring the fault back with it.
