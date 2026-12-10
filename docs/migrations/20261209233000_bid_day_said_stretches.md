# 20261209233000_bid_day_said_stretches.sql (2026-12-09, v2.9631)

The whole office day spread over its bids (punch list #475, `to-dos/bid-hours-split.md`, the owner's ask of 2026-12-09, pick 3). The day's window sizes a session's quiet time over its bids by a guess. The owner picked that the person corrects it in My Time: a quiet stretch goes to another bid of the day, or is marked *not on a bid*. This file is where what the person said is kept.

**Applied 2026-12-09 at 23:55 UTC** with `bash scripts/db-push.sh`. The drift check then read 1589 local files and 1589 remote versions, fully applied.

## What it changes

Every statement is safe to run twice. It makes one table, so it ends with the four fence calls. It writes no row.

- **`bid_day_said_stretches`**: one row a stretch the person spoke for. `user_id`, `work_date` (the company's day), `from_at`, `to_at`, `bid_id` and `saved_at`. A `NULL` bid says the stretch was on no bid. The key is the person, the day and the start. Two checks: a stretch runs forward, and is no longer than a day. A bid that is deleted takes its rows with it, and the stretch is the app's guess again.
- **`save_my_bid_day_stretch(p_work_date, p_from, p_to, p_say, p_bid)`**: says one stretch of the caller's day. `bid` gives it to a bid the caller can read. `none` puts it on no bid. `guess` takes the say back. What the day already held inside the stretch is cut away first: a row wholly inside goes, a row that reaches in from one side is shortened, and a row that spans it is split in two. So a day's rows never overlap. It returns the rows the day holds afterwards.

## Who writes it

The person alone, for their own last seven days by the company's day. The function is `SECURITY INVOKER`, so every row is written under the table's own policies and the bid is read under the caller's own rules on `bids`. It refuses under View as, in training mode, for a digital twin, for a day outside the seven, for a stretch that is not on its day, and for a bid the caller cannot open. A day holds at most 200 stretches.

## Who reads it

The person, a dev, pay access and the office: the kept list's first read rule. It is narrower than the kept list, which a reader of the row's bid also reads, because a stretch on no bid has no bid to read by. An archived caller reads none (the fence). Nothing draws it until the page's PR.

## The order on prod

**This file first, then the page.** Nothing on the live page reads or writes the table, so the push changes nothing a person can see, and no clock out touches it.

## It is a look only

Nothing that costs a bid or pays a person reads this table. `list_bid_hours()` and the pay readers are untouched.

## Tested

`supabase/tests/bid_day/20_scenario.sql`, section 6, through `scripts/pgtest-bid-day.sh` (`npm run test:pg:bid-day`, in `scripts/sql-beds.txt`). The script also runs this file a second time.

## Rollback

`DROP FUNCTION IF EXISTS public.save_my_bid_day_stretch(date, timestamptz, timestamptz, text, uuid);` then `DROP TABLE IF EXISTS public.bid_day_said_stretches;`. No other object reads either.
