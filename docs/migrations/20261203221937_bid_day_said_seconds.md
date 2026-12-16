# 20261203221937_bid_day_said_seconds.sql (2026-12-03, v2.9299)

A day's office hours split onto its bids (punch list #475, `to-dos/bid-hours-split.md`), the first of two migrations. A bid the person adds to the clock-out list by hand was never seen by the app, so its row holds no time. The person answered that the list asks *About how long?* of such a bid, and that the answer is kept as whole seconds in a column of its own.

**Applied.** On prod: `npm run check:migration-drift` read 1,554 local files and 1,554 remote versions, fully applied, on 2026-12-04 at 08:31 UTC, and the ledger lists this version. The clock-out list sends a said time since v2.9300.

## What it changes

Every statement is safe to run twice. It makes no table, so it ends with no fence call. It writes no row.

- **`bid_day_entries.said_seconds`**: a new nullable `integer` with no default, so a catalog change with no rewrite. Whole seconds, 1 to 86400. `NULL` on a bid the app saw and on a row kept before the column.
- **`bid_day_entries_said_by_the_person`**: a check. A row holds a said time only when its `source` is `person`.
- **`save_my_bid_day(p_work_date, p_entries)`**: the same function, with `said_seconds` read from an entry whose source is `person`. A number is rounded and held to 1 to 86400, and anything else is left out. A save that names none leaves what the row holds. A row whose source turns to `app` loses its said time.
- **`get_my_bid_day(p_work_date)`**: the same function, with `said_seconds` on each kept row it hands back, so a second clock out of the day opens the list on what was said.

## The order on prod

**This file first, then the page.** The page that is live sends no said time, and both functions answer it as before, so no clock out breaks at the push. A new page against the old save would lose the said time without a word, so the page's PR merges only after this file is pushed.

## The person's answers behind it

2026-12-03, through the managing session. P4: the clock-out list asks *About how long?* of a bid added by hand, with four presses starting on 15 minutes. Q3: *A new column*, put as a new column and a new save function, a migration through the function every clock out runs. R3: *Whole seconds*, put as `said_seconds`, any length up to a day so a fifth press needs no migration. Q4: *15 minutes* for an added bid on a day kept before the press, which is how a `NULL` reads when the hours are split.

## Who reads it

Whoever reads the row: the person, a dev, pay access, the office, and whoever can read the row's bid (v2.9287). Nothing draws it until the page's PR.

## Tested

`supabase/tests/bid_day/20_scenario.sql`, section 3c, through `scripts/pgtest-bid-day.sh` (`npm run test:pg:bid-day`, in `scripts/sql-beds.txt`). The script also runs this file a second time.

## Rollback

`ALTER TABLE public.bid_day_entries DROP COLUMN IF EXISTS said_seconds;` after the two functions are put back from `20261202123544_bid_day_entries_seen.sql` and `20261125223610_bid_day_ground.sql`.
