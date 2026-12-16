# 20261205050700_robot_copy_seal_until_on_record.sql (2026-12-05, v2.9338)

A robot's own copy of a bid is closed until the estimator's number is on record (punch list #468, `to-dos/robots-bid-alongside/README.md`, step 1). This is the second try at the seal. The first, `20261204105800_robot_copy_seal.sql`, was taken back the same day by `20261204121600_robot_copy_seal_taken_back.sql`.

**Applied.** On prod on 2026-12-05, pushed after its merge of 07:09 UTC (`e508c7e13f`): the dev seat's `check_migration_ledger` read 1,564 applied at 07:37 UTC, with this file the newest. Asked on 2026-12-04, the person pressed *Rebase and arm*. It was restamped on 2026-12-05 from `20261204125400`, after `20261204171800`. The looks under *What it must not break* are owed until a walker's note says each was made.

## What the first try got wrong

It closed a copy while the bid it was made from had no `bid_date_sent`, the Audits tab's rule. The robot's envelope goes by another rule. It opens on a scored run, and a best effort recorded on the Cover Letter scores a run before the send. The envelope's line by line diff reads the copy's count rows and prices, so under the first try that diff would have come up empty. It was found forty minutes after the push and had not happened on prod.

## The rule

A copy is sealed while the bid it was made from has no `bid_date_sent` **and** no run names the copy with `status = 'scored'`.

That is the rule the robot's sheet already draws *Compare counts and pricing* by. A scored run has her number on record: the sent amount, or the best effort she recorded before the reveal. So the tables and every screen agree, and the copy opens by itself at the send or at the scoring.

## What it changes

Every statement is safe to run twice. It makes no table, so it ends with no fence call. It writes no row.

- **`public.sealed_robot_copy_ids()`**: plpgsql, `SECURITY DEFINER`, `STABLE`, `search_path = public`, returns `uuid[]`. It answers the copies the caller may not read yet. A copy is found two ways: by `bids.twin_source_bid_id`, and by a `twin_shadow_runs` row, for a copy made before the stamp was kept. `PUBLIC` and `anon` are revoked by name. `authenticated` and `service_role` may run it.
- **A restrictive `SELECT` policy named `robot_copy_seal`** on each of `bids_count_rows`, `bid_pricing_assignments` and `bids_submission_entries`, for `authenticated`. A row is held back only when its bid is named in the array. A restrictive read policy also keeps a person from changing or deleting a row they cannot read.

## Who reads a copy

| The copy | An estimator, assistant, controller, master technician or primary |
|---|---|
| Its bid is sent | every row, as with no seal |
| Its bid is not sent, and its run is scored | every row, as with no seal |
| Its bid is not sent, and its run is open, locked or void, or it has no run | none |

A dev, the robot whose copy it is and the service role read every row in all three. Another robot reads a copy as a person does.

## The hole it closes, by its screen

- **The robot's sheet, *Open robot bid*.** The press shows whenever a copy exists, and opens the copy's Counts tab. With no seal it shows the robot's whole takeoff before our own bid goes out.
- **The bid picker with *Hide robots* off.** The same tabs.
- **The API.** Any of the six bid roles reads a copy's rows by its id.

## What it must not break, each to be looked at live after the push

- **The Audits tab.** A sealed copy is a lock row under *Opens when you send*. It shows no number and never did. A sent bid's copy opens its card with the diff.
- **The Robot Board.** It reads a copy's rows only for a bid already sent. A scored row's diff still draws.
- **The robot's envelope,** at a send and on a best effort before the send. Both draw the line by line diff.
- **The robot's sheet, *Compare counts and pricing*.** Both sides draw once a run is scored or the bid is sent.
- **A person's own bids.** Counts, Pricing and the notes read and save as always. The migration names only copies.
- **A robot's run.** The robots' seat runs as the service role, and a robot signed in reads its own copies. With the first try on prod, the robot that owned both sealed copies read every row of them.

## What a person sees of a sealed copy

*Open robot bid* and the picker open Counts, Pricing and the notes with nothing in them, and no words to say why. Those words are a client change, not built.

## Three choices in it, each a call

1. **Closed until her number is on record, and not for good.** The card's plan said *for everyone but a dev and the robot*. A copy closed for good would empty the audit of a robot's bid and the envelope, which an estimator reads.
2. **The notes are closed too.** The card named the count rows and the prices. The robot's lock note says the number in words.
3. **Another robot is closed out of a sibling's sealed copy.**

## The cost of the read

The array is read in a subquery of its own, so a statement works it out once and not once a row. The bed reads the plan and fails when the read moves into a row filter. On prod the first try's read ran in under a millisecond. A `COALESCE` around it means a missing answer hides nothing.

## What it leaves open

- **`bid_audits.self_assessment`** may say a robot's number in words. The Audits tab does not draw it while the copy is sealed, and the row itself must stay readable for the lock row.
- **`cost_estimates`** on a copy. Four copies hold one.
- **The other way round.** A robot signed in to the app reads a person's bid under the same role rules as an estimator.
- **The fixtures window's seal** is in the page alone. That is step 2's.

## To undo

Drop the three policies named `robot_copy_seal`, then the function. `20261204121600_robot_copy_seal_taken_back.sql` is exactly that, and can be run again under a new stamp.

## Tested

`supabase/tests/robot_copy_seal/20_scenario.sql`, run by `scripts/pgtest-robot-copy-seal.sh` in the SQL beds: every bid role, a dev, two robots, a role that reads no bid, a copy paired by its run alone, a change and a delete of a sealed copy's rows, the bid sent and the date taken off again, a scored run before the send, a void run, a run put back to locked, the plan of the read, and the grants.

**Not tested by the bed:** the path from a recorded best effort through `score_locked_shadows()`. The bed sets a run's state by hand. The look that matters most after the push is a best effort recorded on a ZZ Test bid whose robot has sealed.
