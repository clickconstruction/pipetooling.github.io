# 20261209021500_robot_run_in_steps.sql (2026-12-09, v2.9580)

A robot's run in steps (punch list #468, `to-dos/robots-bid-alongside/README.md`, step 4). A run was one stretch from its claim to its seal. On a bid set *Beside me* the estimator checks the robot's fixtures, and nothing she answered reached the robot: it had already measured and priced every fixture it found, the ones she set aside too. Under this migration the run stops after its fixtures, waits for her check for a set time, and goes on from her check or from its own step.

**Applied 2026-12-09 between 18:44 and 18:45 UTC**, by `bash scripts/db-push.sh` after #11150 merged at 18:43 UTC. The push carried this one migration alone. Read back: the drift check counts 1,584 files and 1,584 ledger rows, fully applied, and the types regenerated from the linked project name the three doors, `robot_check_wait()` and the four columns. `twin-mcp` 1.13.0 was deployed at 18:46 UTC and `twin-setup` at 18:47 UTC, and `check:edge-drift` then read every function current.

## What it changes

Safe to run twice. No new table, so no fence call.

- **Four columns on `twin_shadow_runs`.** `fixtures_sealed_at` and `fixtures_wait_until` are set together when the run stops. `went_on_at` and `went_on_kind` (`checked` or `unchecked`, by a check constraint) are set together when it goes on. All four are null on a run that goes to its seal in one stretch.
- **`robot_check_wait()`** answers the wait as an interval. Four hours, or `checkWaitHours` in `app_settings.robots_beside_v1` when it is between a quarter of an hour and 72 hours. Signed-in callers and the service role may run it. It is the one place the wait is held.
- **`robot_fixtures_stop(shell)`** is the door `put_fixtures` calls after it writes. On the first call for a bid beside its estimator with a read on it, it stamps the seal and the wait's end and answers `stop: true`. A second call answers the same stamps and writes nothing. Any other run answers `stop: false` with a reason: `no_open_run`, `gone_on`, `own_shell` (a backtest), `no_reference`, `sent`, `not_beside` or `no_fixtures`.
- **`robot_fixtures_go_on(shell)`** is the door the robot asks before it measures. It answers one of four states. `wait`: she has not finished and the wait has not run out. `go_on`: stamped on the first such answer, with `kind` `checked` when `bid_fixture_pulls.checked_at` is set and `unchecked` when the wait ran out first. `closed`: the bid was sent while the run waited. `none`: the run never stopped.
- **`robot_run_hold(shell)`** is the read the other verbs ask before they write. It answers `fixtures_first` on a bid beside its estimator with no read yet, `waiting` on a stopped run, and null otherwise.
- **`robot_progress(uuid[])`** is dropped and recreated with three more columns: `fixtures_wait_until`, `went_on_at` and `went_on_kind`. The rest of its body and its grants are as `20261030230000_robot_fixtures.sql` left them.

The three doors are SECURITY DEFINER and granted to the service role alone. `twin-mcp` is their only caller.

## What the robot reads of hers

A `go_on` of kind `checked` carries `check`: when she finished, each of the robot's own rows with her answer to it (`right`, `wrong_count` with her count, or `set_aside` with her reason), and the rows she says it missed with their counts. It carries nothing else of hers: no count row, no takeoff, no price. A check she finishes after the wait ran out changes nothing on the run. Its kind stays `unchecked`.

## Which bids are stopped

Only a bid for which `robots_beside_refusal(bid, estimator)` answers null: set *Beside me*, not left to a person, and a ZZ Test bid until `robots_beside_v1.liveBids` is on. A bid set *Blind*, a sent bid and a backtest go to their seal as before.

## Which way the push is safe

- **The client before this one** reads `robot_progress` by column name and ignores the three new columns.
- **The client of this PR, before the push,** reads the three columns as absent and draws every line as before. It calls no function this migration makes.
- **`twin-mcp` before its deploy** calls none of the doors, so no run is stopped by the push alone.
- **`twin-mcp` 1.13.0 before the push** fails open: a door the database does not know answers an error, and the verb goes on as 1.12.1 did.

So the order is the PR's merge, then the push, then the deploy of `twin-mcp` and `twin-setup`. Nothing a person sees changes until the deploy.

## The bed

`supabase/tests/robot_run_in_steps/20_scenario.sql`, run by `npm run test:pg:robot-run-in-steps` and by CI's SQL beds. It holds the wait's values, that a blind bid is never stopped, fixtures first, the first stop and the second, what the page reads while it waits, the wait running out, her check with the exact rows the robot reads, a late check that changes nothing, a bid sent while the run waits, a sealed run, and the grants.

## What is left open

- **One stop only.** The run does not stop after its takeoff or its pricing. Steps 5 and 6 of the card ask those.
- **The wait is on the clock, not on working hours.** A check asked at five in the evening runs out at nine.
- **Nothing tells her the wait is about to run out.** The Dashboard's line under *Needs you* says the fixtures wait. It names no deadline.
