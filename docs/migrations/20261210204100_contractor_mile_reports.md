# 20261210204100_contractor_mile_reports.sql (2026-12-10, v2.9690)

Miles on a contractor's pay stub (punch list #500, `to-dos/miles-on-a-pay-stub/README.md`, PR 1). The site says the pay stub carries the miles reported, and the app's stub has no miles line. This file is where a contractor's own answer for a pay week is kept.

**Applied 2026-12-10 at 21:11 UTC** with `bash scripts/db-push.sh`. The drift check then read 1600 local files and 1600 remote versions, fully applied.

## What it changes

Every statement is safe to run twice. It makes one table, so it ends with the four fence calls. It writes no row.

- **`contractor_mile_reports`**: one row a contractor a pay week. `person_id`, `week_start` (the pay week's Sunday, by the company's day), `miles` (whole miles, 0 to 9,999), `none_this_week` (worked out: true when the miles are zero), `reported_day` (the company's day the answer was given, which the stub prints), `reported_at`, and `link_id` and `said_from` (the portal link the answer came through and the address it came from). The key is the person and the week. Two checks: the week starts on a Sunday, and the miles are in range.

No row for a week means nobody answered, and the stub then prints *No miles reported*. A row with zero miles is the answer *No miles this week*.

## Who writes it

No signed-in user. A contractor answers from the link to their own portal, and the portal's function writes the row with the service role, for the person the link names. So the table has no write policy, and every write privilege is revoked from `anon` and `authenticated`. That function is `sub-portal`, which writes the row since [v2.9694](../recent-features/v2.9694.md) (PR 2, deployed 2026-12-10).

## Who reads it

A dev and pay access (`has_payroll_access()`: the owner approved for pay, and the controller). An assistant reads no pay, so no miles either. A contractor reads their own answer through the portal's function, never by policy. An archived caller reads none (the fence).

## The order on prod

**This file first, then the portal's card and the stub's line.** Nothing on the live page reads or writes the table, so the push changes nothing a person can see. The client already live is safe on either side of the push.

## It is a record only

Nothing that pays a person reads this table. It holds no rate and no dollar worth.

## Tested

`src/lib/pay/mileReports.test.ts` holds the table's most miles to the kernel's (`MILES_A_WEEK_MAX`). `scripts/check-migrations.sh` holds its first line and its four fence calls on the PR.

## Rollback

`DROP TABLE IF EXISTS public.contractor_mile_reports;`. No other object reads it.
