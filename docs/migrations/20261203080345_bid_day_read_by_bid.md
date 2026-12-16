# 20261203080345_bid_day_read_by_bid.sql (2026-12-03, v2.9287)

One more read rule on the kept list of the day's bids, so a bid can show who had it in front (punch list #469, step 5). A migration alone: the first screen to read by bid is the History window's chip **On the clock**, v2.9288.

**Applied.** On prod: `npm run check:migration-drift` read 1,554 local files and 1,554 remote versions, fully applied, on 2026-12-04 at 08:31 UTC, and the ledger lists this version.

## What it does

**`bid_day_entries_select_by_bid`**, a second `SELECT` policy on `bid_day_entries`, beside `bid_day_entries_select`:

- A kept row is read by whoever can read the row's bid.
- The rule is a sub-select on `bids`, which runs under the caller's own policies on `bids`, as `bid_photos_select` does. So it follows the bid's read rule as it stands and as it changes: the roles that read a bid, a primary only on the bids they estimate, manage or made, and whatever fence `bids` itself carries.
- The row is read whole. The times of day a bid was in front (`seen`) and the tabs ride with it.

It also rewrites the table's comment to say who reads it.

## Who may do what, after it

- **Read**: the person, a dev, payroll access and the office, as before. **New**: anyone who can read the row's bid. Today that is a dev, the owner, an assistant, the controller, an estimator, and a primary on their own bids.
- **Not new**: a role that reads no bid reads no row by this rule. A lead, a helper and a superintendent are as they were.
- **Write**: unchanged. A person writes only their own rows, for today or yesterday, and no one deletes a row.
- The table's restrictive fences stand over both read rules, the archived caller's among them.
- The trace under the list, `user_bid_activity`, is read by nobody new.

## What it reaches that is already on screen

`fetchKeptBidDays` asks for the kept rows of named people and days. It filters by person itself, so no read gains rows it did not ask for. But a reader who got none before now gets the rows of the bids they can read. So an owner without pay access, or an estimator, who opens a surface that draws another person's day as bids now sees those bids: People → Hours and a person's My Time section.

`get_my_bid_day()` and `save_my_bid_day()` name the caller's own id in their statements. Neither reads another person's row under the wider rule.

## The person's answers behind it

Put to the person on 2026-12-03 in the `hours` thread's question windows, each with a pick:

- *Who should see another person's bids on a bid's page and the Schedule?* Pressed: **"Everyone who opens the page"**. The pick put was to leave the rule.
- *Should the new read keep the times of day a bid was open with the office only?* Pressed: **"No, show everyone"**. The pick put was office only.

This widens the owner's picks of 2026-11-25 and 2026-12-02, which kept the list and its times of day to the person, a dev, payroll access and the office.

## Why a rule and not a function

A function with the owner's rights cannot ask the caller's own policies on `bids`. It would need a helper that copies the bid's read rule, and the copy drifts when the rule changes. A row rule asks `bids` itself. The cost is that a row rule cannot leave a column out, and the second answer above says it need not.

## Safety

- Starts with `SET lock_timeout = '3s'`. `DROP POLICY IF EXISTS` then `CREATE POLICY`: a second run changes nothing.
- No table is created, so the four fence calls are not needed. No index: the table gains about a hundred rows a day at most.
- **Rollback**: `DROP POLICY IF EXISTS bid_day_entries_select_by_bid ON public.bid_day_entries;`

## Test

`npm run test:pg:bid-day` (`supabase/tests/bid_day/`). New cases: another estimator reads a person's whole list with its times of day and changes none of it, the owner reads it by its bids, a primary reads the rows of the bid they manage and no other, and a helper still reads none. The bed re-applies this file to prove a second run changes nothing. Not run on this Mac, where Docker was down: the SQL beds workflow runs it on the PR.

## It owes prod

`supabase db push`, after the merge, with the push slot.
