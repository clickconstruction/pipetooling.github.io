# 20261207200100_robot_fixtures_check.sql (2026-12-07, v2.9491)

The ground under the fixtures check (punch list #468, `to-dos/robots-bid-alongside/README.md`, step 2). On a bid set *Beside me* the estimator sees the robot's fixtures by answering every row. The migration alone, before the window that calls it.

**Applied 2026-12-08 at 00:48 UTC**, by `bash scripts/db-push.sh` after #11047 merged. The ledger read before the push showed this one migration pending, and the push carried it alone. Read back: the drift check counts 1574 files and 1574 ledger rows, fully applied, and the types generated from prod carry the answer columns, `bid_fixture_missed_rows` and the doors. `twin-mcp` was deployed right after, at 00:48 UTC, and `check:edge-drift` read all 207 functions current.

## What it changes

Safe to run twice. It makes one table, so it ends with the four fence calls.

- **`bid_fixture_pulls`** gains `check_opened_at`, `check_opened_by` and `checked_at`: when she pressed *Check the robot's fixtures*, who did, and when the last row got its answer.
- **`bid_fixture_pull_rows`** gains `check_answer` (`right`, `wrong_count` or `set_aside`), `check_count` (the right count on a wrong one), `check_answered_at` and `check_answered_by`.
- **`bid_fixture_missed_rows`**, new: a fixture she says the robot missed, by name and count, against the read. Read under `can_access_bid_for_pricing(bid_id)`. No write policy and no write privilege for a signed-in caller.
- **`robots_beside_refusal(p_bid_id, p_user)`**: who may check, as `NULL` or the reason in words. Internal.
- **`robot_fixture_her_count(row)`**: the count that lands on her bid for a robot's row, her right count where she answered *Wrong count*, else the robot's. Internal.
- **The read under the check**, `robot_fixtures_check_pull(p_bid_id)`: SECURITY DEFINER and read-only. It answers the bid's newest read as `{id, read_at, check_opened_at, checked_at}` and nothing else, and null to a caller who cannot price the bid. The Counts tab finds the read here and not in the table, so the card's next migration can close the table before the check and leave the press its read.
- **Four doors**, SECURITY DEFINER behind `robot_fixture_gate` (the caller can price the bid, and the bid is not sent): `open_robot_fixtures_check(p_pull_id)`, `answer_robot_fixture(p_row_id, p_answer, p_count, p_reason)`, `add_robot_fixture_missed(p_pull_id, p_name, p_count)`, `remove_robot_fixture_missed(p_id)`.
- **`take_robot_fixtures`** and **`untake_robot_fixture_rows`** are replaced with one change each: the count that lands, and the count Undo measures *she changed it since* against, is `robot_fixture_her_count(row)`. A row with no answer behaves as before.

## The rules it holds

- **The robot's read is never written by an answer.** Its count, name and price stay as it wrote them, so the step's score is of the read as it stood before she looked. Her right count is `check_count`.
- **Opening the check is the look.** The first press stamps the bid's runs `assisted_at`, as taking a fixture always has, and leaves one ledger line. A later press changes nothing.
- **Every row gets an answer.** The last answer stamps `checked_at` once and writes the step's line: how many were right, fixed and set aside, and the share the robot had right as sealed.
- **An answer may change until the fixture is in her count.** *Set aside* sets the row aside with its reason, as the window's own press does. A changed answer lifts it.
- **A missed row is a fact about the read.** It writes nothing on her count.
- **Who may check** is whoever may price the bid, and then: the bid is set *Beside me* and is not left to a person, the caller is not a digital twin and is not listed off in `app_settings` `robots_beside_v1`, and the bid is a ZZ bid until that row's `liveBids` is on. A missing or broken row reads as on for everyone with live bids off.

## Locks

Seven nullable columns with no default, so no rewrite. The two references to `users` take a brief lock on it, bounded by the three-second timeout. If the push is refused on the lock, it is run again in a quieter moment.

## What it must not break

- **The fixtures window on a sealed blind bid.** `take_robot_fixtures` and Undo read no answer on those rows, so each lands and compares the robot's count as before. The `robot_fixtures` bed still passes.
- **`put_fixtures`.** The verb names its columns, so a new read's rows take `NULL` in every new column.
- **The copies.** `robot_fixtures_follow_clone`, `robot_fixtures_follow_adopt` and `robot_fixtures_fold_adopt` move the take and do not read the new columns.

## Test

`npm run test:pg:robot-fixtures-check` (`supabase/tests/robot_fixtures_check/20_scenario.sql`), in `scripts/sql-beds.txt`.
