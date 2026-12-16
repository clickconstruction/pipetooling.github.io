# 20261203173245_schedule_bid_days.sql (2026-12-03, v2.9289)

The bids of the day, read from the Schedule (punch list #469, `to-dos/bids-on-my-time/README.md`, step 6). An office block on a day whose bids were kept is to read *Bids · 9* on the Schedule page and on Dispatch Mode's Schedule tab, with the labels on a press, for everyone who can open the Schedule. A superintendent opens the Schedule and reads no bid, so no row rule can hand them the rows or the bids' names. This migration adds the one read that does.

**Applied.** On prod: `npm run check:migration-drift` read 1,554 local files and 1,554 remote versions, fully applied, on 2026-12-04 at 08:31 UTC, and the ledger lists this version. The Schedule reads it since v2.9290.

## What it changes

Every statement is safe to run twice. It makes no table, so it ends with no fence call. It writes no row.

- **`list_schedule_bid_days(p_from date, p_to date)`**: a new function, `SECURITY DEFINER`, `STABLE`, `search_path = public`. For the days asked it answers the kept bids of each person who has a schedule block on the office job that day: `user_id`, `work_date`, `bid_id`, `bid_number`, `project_name`, `service_type_id`, `source`, `changed` and `tab`, the tab the bid spent the most on.
- **What it leaves out.** No size (`seen_seconds`), no time of day (`seen`), no list of tabs and no count of changes. A bid taken off a list is not answered. A kept day with no office block is not answered.
- **Who may call it.** A signed-in person whose role is dev, master_technician, assistant, controller or superintendent, the five the Schedule page opens for, and who has not left (`users.archived_at IS NULL`). Anyone else is refused with `42501`. The public key holds no grant.
- **The range.** 1 to 63 days, else `22023`.
- **The office job.** The People → Overhead setting `overhead_office_job_ledger_id_v1`, else `get_jobs_ledger_office()`, as `ensure_office_schedule_blocks` reads it. With no office job it answers nothing.

## The person's answers behind it

2026-12-03, pressed in the `hours` thread's question windows: *Everyone who opens the page* sees the bids another person kept (V), an office block reads *Bids · 9* with the labels on a press (S2), and *Count and labels* for a superintendent (S4), put with the note that it shows bid numbers and names to a role that opens no bid.

## What it widens

A superintendent, and a master without pay access, read for a person with an office block that day: which bids they kept, by number and name, and whether each was changed, opened or added. Nothing else of a bid is read through it, and nothing of the trace (`user_bid_activity`).

## Tested

`supabase/tests/schedule_bid_days/20_scenario.sql` through `scripts/pgtest-schedule-bid-days.sh` (`npm run test:pg:schedule-bid-days`, in `scripts/sql-beds.txt`).

## Rollback

`DROP FUNCTION IF EXISTS public.list_schedule_bid_days(date, date);`
