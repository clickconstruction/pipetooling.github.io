# 20261208002400_bid_changes_open_setup.sql (2026-12-08, v2.9504)

Finding 1031 (punch lists #468 and #469): what a tab sets up by itself on a first open is the app's own write.

**Applied 2026-12-08 at 01:52 UTC**, by `bash scripts/db-push.sh` after #11056 merged, alone. The ledger read 1,575 of 1,575 after it, and the generated types did not change. Read back through the dev seat on 2026-12-08 at 04:00 UTC: `SELECT public.bid_changes_app_actions()` answers five tags, the fifth `open-setup`.

## What it changes

Safe to run twice. It makes no table, so it ends with no fence call. It writes no row and takes no table lock.

- **`bid_changes_app_actions()`** is replaced with one more tag in its list: `open-setup`, beside `labor-sync`, `labor-rename`, `labor-park` and `labor-take-back`. Its comment says what the new tag is.

Nothing else is replaced. `record_bid_change()` reads this function at each write, so the trigger picks the new list up by itself.

## Why

Two writes are made with no press when a bid is opened: the Takeoffs tab saves the Default takeoff book onto a bid with none picked, and the Labor and Takeoffs tabs mint the `cost_estimates` row. Both carried no `x-bid-action` tag, so `bid_changes.by_app` was null, and `get_my_bid_day` counts a null as the person's own change. A person who only opened a bid read *worked on* in *Your bids today*.

The client of v2.9504 tags both writes `open-setup`. With this migration the trigger records `by_app = true` for them.

## Who reads it

- **`record_bid_change()`**, on each write to a ledger table, to set `bid_changes.by_app`.
- **`get_my_bid_day()`**, through that column: a change with `by_app` true is counted as the app's, never the person's own.
- **The bid's History**, through that column: the line reads *the app*.
- **`src/lib/bids/bidActionHeader.ts`** mirrors the list in `BID_APP_ACTIONS`, and `bidActionHeader.test.ts` fails CI when the two disagree.

## Order with the client

Either order is safe. The client first: the tag is recorded with `by_app = false`, a person's press, and the day list counts it as hers, as it counted the untagged write. The migration first: nothing sends the tag yet.

## What it must not break

- The four labor tags, which stay in the list as they were.
- A write with no tag, which still records null, and a tagged press of a person's, which still records false.
- Rows already in `bid_changes`: none is rewritten.

## Bed

`supabase/tests/bid_changes/20_scenario.sql`, section 16b: `open-setup` is in the list, a write tagged with it records `by_app = true`, and the same write with no tag records null. The section rolls itself back.
