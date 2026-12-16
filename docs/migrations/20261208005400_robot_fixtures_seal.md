# 20261208005400_robot_fixtures_seal.sql (2026-12-07, v2.9500)

The read rule on the robot's fixtures (punch list #468, `to-dos/robots-bid-alongside/README.md`, step 2, the call the card names *the fixtures in the table*). The robot writes the fixtures it found onto the estimator's own bid, with its unit prices and their total. The Counts tab opened them only at the robot's seal, or by her check. The tables did not hold that rule: whoever may price the bid read both tables from the API while the robot was still working.

**Applied 2026-12-08 at 04:30 UTC**, by `bash scripts/db-push.sh` after #11049 merged at 04:29 UTC. The ledger read before the push showed this one migration pending, 1,576 rows against 1,577 files, and the push carried it alone. Read back: the drift check counts 1,577 files and 1,577 ledger rows, fully applied. `sealed_robot_fixture_pull_ids()` answers `uuid[]`, SECURITY DEFINER and STABLE, granted to `authenticated` and `service_role`. One RESTRICTIVE SELECT policy named `robot_fixtures_seal`, for `authenticated`, is on each of `bid_fixture_pulls` and `bid_fixture_pull_rows`. The function answers an empty array to the service role, and the dev seat reads the one read on prod and its six rows as before. The rule's own predicate, run as a count before the push, closed none of the reads on prod that day, so no real row reads differently. The generated types gained the one function.

## What it changes

Safe to run twice. No table and no column.

- **`sealed_robot_fixture_pull_ids()`**: the reads the caller may not read yet, as one array. SECURITY DEFINER, read-only. Empty for a dev and for the service role. Anon cannot run it.
- **A restrictive `SELECT` policy, `robot_fixtures_seal`,** on `bid_fixture_pulls` and on `bid_fixture_pull_rows`. A row is held back only when its read is named by that function.

## The rule

A read on a person's bid is closed to a signed-in caller until one of these is true.

- The bid is sent (`bids.bid_date_sent`).
- She opened her check of it (`bid_fixture_pulls.check_opened_at`).
- The robot's run is sealed (`twin_shadow_runs.locked_at`): the run that wrote the read, a run on the read's shell, or the bid's newest run. The last is the one the page reads its seal from.
- A row of it is in her count or set aside. Nothing she has used is taken from her.

A read on the robot's own shell is a backtest, not a person's bid, and is left as it was.

## Every reader, and why it reads as before

- **The fixtures window on Counts** (`useRobotFixtures`). It reads the read and its rows only once the page's gate is open: at the seal, or after her check. Both are open under the rule.
- **The fixtures check on Counts** (`useRobotFixturesCheck`). It finds the read through `robot_fixtures_check_pull`, a SECURITY DEFINER function of the migration before this one. It reads rows only after `check_opened_at` is set.
- **History's undo** (`BID_UNDO_UNSEEN_TABLES` in `src/lib/bids/bidHistoryUndo.ts`). It reads rows by `count_row_id`, which only a row in her count has.
- **The functions.** `robot_progress`, `list_shadow_runs`, `score_locked_shadows`, the window's doors, the check's doors and the copy followers are SECURITY DEFINER. They read past row policies, so the page still counts the fixtures before the seal.
- **The robots' verbs.** `twin-mcp` reads and writes under the service role, which no row policy holds.
- **The dev seat.** It reads as a dev. Its View as reads as the sample person, and is held as that person is.

## What a person sees change

Nothing on a screen. Before the seal and before her check, a read of either table from the API answers no row where it answered the robot's counts and prices.

## What is left open

- **The robot's prices during her check.** Once she opens the check the rows are hers to read, the price column with them. The check's screen reads no price until every row has an answer, and that is the page's rule alone. Closing one column means column privileges on a table the window reads whole. Its own change.
- **A bid set Beside me, at the seal.** The page keeps the window shut until her check. The table opens at the seal, since she can set the bid back to Blind and open the window that way.

## Locks

Two policies are made, each a brief lock on its table. Both tables are small and written only by the robots' verbs. The three-second timeout bounds the wait.

## To undo

Drop the two policies named `robot_fixtures_seal`, then the function.

## Test

`npm run test:pg:robot-fixtures-seal` (`supabase/tests/robot_fixtures_seal/`), listed in `scripts/sql-beds.txt`. It was not run on the machine it was written on, where docker is down. Its first run is CI's, with the three older beds that read these tables: `robot-fixtures`, `robot-fixtures-check` and `bid-copies`.

## Looks owed after the push

The walker's, right after the push, on a ZZ Test bid.

- A sealed blind bid: **Fixtures ready** opens the window with its rows and prices, as before.
- A bid already sent with a read: History and Counts read as before.
- As the sample estimator through View as, a read of `bid_fixture_pull_rows` on a bid whose robot has not sealed answers no row.
