# 20261204121400_robot_copy_seal_opens_on_score.sql (2026-12-04, v2.9338)

A mend of `20261204105800_robot_copy_seal.sql` (punch list #468, `to-dos/robots-bid-alongside/README.md`, step 1). A robot's copy of a bid now opens when its run is scored, as well as when the estimator's bid is sent.

**Not applied yet.** It is pushed after its merge by `bash scripts/db-push.sh` from a checkout at `origin/main`, and this line is amended then.

## The fault it mends

- **The first migration read one rule, the Audits tab's.** A copy was sealed while the bid it was made from had no `bid_date_sent`.
- **A best effort opens the robot's work before the send.** An estimator records a best effort on the Cover Letter, with the press *Record best effort · open the robot's envelope*. `score_locked_shadows()` scores the run against it at once, and the robot's envelope opens to her with a line by line diff. The diff reads the copy's count rows and prices.
- **So the first rule would have emptied that diff.** The envelope would have said that the robot's takeoff rows are not in PipeTooling yet. The same holds for *Compare counts and pricing* on the robot's sheet, which is offered once a run is scored or the bid is sent.
- **It had not happened.** When this was written prod held no scored run on a bid not sent, and no best effort on a bid not sent. 18 runs had been scored against a best effort before, so the next one would have met it.
- **Found on 2026-12-04**, about forty minutes after the first migration was pushed, while naming each screen that reads a copy.

## What it changes

One statement, safe to run twice. It makes no table, so it ends with no fence call. It writes no row.

- **`public.sealed_robot_copy_ids()` is replaced.** A copy is sealed while the bid it was made from has no `bid_date_sent` **and** no run names the copy with `status = 'scored'`. Everything else in the function is as it was: plpgsql, `SECURITY DEFINER`, `STABLE`, `search_path = public`, empty for a dev, and a robot's own copies left out for that robot. The grants are stated again.
- **The three policies named `robot_copy_seal` are not touched.** They read the function.

## Why a scored run may open its copy

The blind rule is that a person does not read the robot's number before her own is on record. A scored run has her number on record: the sent amount, or the best effort she recorded before the reveal. The robot's sheet already draws its compare press on the same two conditions, so the tables and the screens now agree.

## Who reads a copy now

| The copy | An estimator, assistant, controller, master technician or primary |
|---|---|
| Its bid is sent | every row, as before both migrations |
| Its bid is not sent, and its run is scored | every row, as before both migrations |
| Its bid is not sent, and its run is open, locked or void, or it has no run | none |

A dev, the robot whose copy it is and the service role read every row in all three cases.

## It only opens more

Against the first migration this closes nothing new. Every copy it sealed that is still sealed here stays sealed, and the copies of scored runs open. Against the state before both migrations it is still a closing: a copy whose bid is not sent and whose run is not scored was open then.

## To undo

- **This file alone:** run the `CREATE OR REPLACE FUNCTION` of `20261204105800_robot_copy_seal.sql` again, in a migration of its own.
- **Both:** drop the three policies named `robot_copy_seal`, then the function.

## Tested

`supabase/tests/robot_copy_seal/20_scenario.sql`, run by `scripts/pgtest-robot-copy-seal.sh` in the SQL beds. The runner now applies both files a second time, in stamp order, since the first alone would put the old function back. The new checks: a scored run opens its copy before the send for an estimator and an assistant, another robot's copy of the same bid stays closed, another robot reads the scored copy as it reads an open one, a void run opens nothing, and a run put back to locked closes its copy again. The bed sets the run's state by hand. It does not record a best effort and let the scoring run.
