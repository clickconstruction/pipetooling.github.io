---
name: "A GC's margin report: pick a general contractor, print what we made on their work"
number: 485
group: close
status: asked 2026-12-03 (UTC) in the managing session of run 18 · two reports were made by hand on 2026-12-02 from read-only looks · the card and a mock-up written · built at the card's own picks from 2026-12-05, under the person's rule of that day to choose where the pick is written · step 1, the kernel, is v2.9358 · steps 2 to 4, the read, the page and the day field, are v2.9362 · the walker's look at the page passed 2026-12-07 on a ZZ Test company, reads only, at 1280 and at 375 · calls 3 and 4 answered 2026-12-08: the picks stand · call 3 drawn into the mock-up and shown to the person 2026-12-08, who said to build step 5 · step 5's first half, crew wages, is v2.9553 · its second half, the read behind the bidding line, is v2.9563 · all five steps are built · the rest of call 1, the press on a builder's row in Bids and in a GC's opened row in GC Review, is v2.9565 · the walker's look on 2026-12-09 opened the page as a dev and under View as and saw neither the wages nor the bidding line: no ZZ Test company has a job with crew hours or a bid with crew bid days · 2026-12-13 owner review — Use a test company with crew hours and bids for the owner’s review · the bidding section prints in one piece, 2026-12-15 (v2.9797)
summary: >
  Two reports were made by hand in one evening, one for each of two general contractors. Each
  puts the bottom line first: our margin on that GC's work, set against the 20% we aim for,
  with their unpaid jobs and the cost of bidding their work counted in. A second page lists
  every job. Each took several read-only passes through the app and a page built by hand. The
  ask is to make this a press in the app: pick a GC, pick the date jobs count from, print. The
  app already holds most of the figures. It does not hold a job's start date, the crew's wages
  on a job, or the hours on most bids, and those three gaps are this card's calls.
next: Prepare a ZZ Test company with hours and bid activity, check the displayed and printed totals, then remove the test data.
ask: dev · walk · Does the test report show crew wages, measured bidding cost and a separate estimate on screen and in print?
size: L as a train of five (S · M · M · S · M)
blocker: The live walkthrough needs a test company with both costs.
opinion: your call — Check that readers can distinguish measured bidding wages from the estimate across all bids.
mockup: "`mockup.html` in this folder. The report as it would print, with the bar that picks the GC and the date, and calls 3 and 4 drawn at their picks. Every name and figure on it is made up."
---

# A GC's margin report, printed on command (#485)

**Owner review · 2026-12-13.** Use a test company with crew hours and bids for the owner’s review. Check that readers can distinguish measured bidding wages from the estimate across all bids.

**Verification · 2026-12-13.** In a local test company with five jobs and two bids, the report showed $3,000 of crew wages and $250 measured on one bid. The displayed margins used $500 estimated across both bids. The estimate includes the measured amount. Compare the two bases in the printed report before signing off.

## The ask

The person running the managing session of run 18, 2026-12-03 (UTC), about the two reports made the evening before:

> can you help me save these both to a punch list card that I want to think about how to make
> these easy to access in the app and generatable on command so I could print a report about a
> GC at any given time

Earlier the same evening, on which jobs to count:

> let's only count jobs started after april 1st, that's when we had enough information to
> properly price jobs

And on the first draft of the page:

> I really want to put the bottom line up front of our margin on their jobs

## What was made by hand

Two reports, read from the app on 2026-12-02 through the dev seat, read only.

- **One page each**, with the margin first, then how it is reached, the jobs, the unpaid jobs, the bidding and what the figures leave out.
- **A second page for one of them**, a ledger of every job with its price, sub labor, parts, what is left, paid, unpaid, the open bill's date and what the notes say.
- **A recount from 1 April** was worked out in figures and never drawn, because three jobs had dates that could be read two ways.

**The real reports are not in this repository, and must not be.** The repository is public, and the reports carry real companies' names, prices, profit and pay. They are kept on the owner's side, off the repo. `mockup.html` shows the same page with a made-up company and made-up figures that add up.

## What the report says

1. **The bottom line, in one sentence and two tiles.** The margin with unpaid jobs counted at our cost, and the margin with unpaid bills counted in full. A third tile says what the margin we aim for would have left, and how short we are.
2. **How we get there.** The profit the app shows, less the unpaid jobs, less the cost of bidding, to what is left and its share of what was billed.
3. **Their jobs.** Billed, cost, profit, paid and unpaid. Jobs where the company is the customer are counted apart from jobs that name it as the GC only.
4. **The unpaid jobs,** each with what is unpaid, our cost and what the job's notes say.
5. **Bidding their work.** Bids by trade and by outcome, the hours clocked on them and the wages those hours cost.
6. **What the figures leave out.** Named on the page, each with its size where the app can give one.
7. **Every job,** on a second page.

## Where each figure comes from

Read on 2026-12-02. The names are the app's own.

| Figure | Where it is |
| --- | --- |
| A GC's jobs | Jobs whose customer is the company, and jobs that name it as the GC and bill someone else. The two groups are kept apart on the page. |
| Billed, cost, profit, paid, unpaid | `jobs_ledger`, and the money kernels the job's own screens draw from. Cost is sub labor and parts. |
| The open bill's date, never invoiced | The job's bills and its notes. |
| A GC's bids | `bids.customer_id`, and the GC named on a bid through `bids_gc_builders` and `bid_gcs`. |
| Hours on a bid | `clock_sessions.bid_id`, and `list_bid_estimators_all_time_hours`. |
| What an hour cost on the day | `pay_stub_days.rate_at_time`. |
| A bid's date | `bid_date_sent`, else `created_at`. |

## What the app cannot say today

Each of these was a line of small print on the hand-made pages. Each is a call below.

- **When a job started.** `jobs_ledger` has no start date. It has the first clocked day, the day the row was made and the last bill's date. A job brought in by an import carries the import's day. Three jobs in the hand count fell on either side of 1 April by which date was read.
- **Crew wages on a job.** The app's profit is the bill less sub labor and parts. Our own crew's clocked hours are on the job and are not costed. One hand-made page had several hundred such hours behind its margin.
- **Hours on most bids.** Time was clocked on about a third of one GC's bids and on one bid of the other's. The rest was an estimate stretched from the few.
- **Pay behind an hour.** A salaried person has no hourly rate on the day, and one person's hours matched a pay record by first name alone.
- **Jobs with a price and no cost, or no price.** They lift or sink the margin, and the page can only count them.
- **Price against bills.** A job's price is not the sum of the invoices sent. Part of what is "unpaid" was never invoiced.

## The calls, with a pick for each

1. **Where does the report live?** *Pick:* on the company's own page, a press **Margin report** that opens the page ready to print, and the same press on a GC's row wherever GCs are listed. One home, linked from the other.
2. **Which date makes a job "started", and from when do jobs count?** *Pick:* the first clocked day, else the first bill's date, else the day the row was made, shown on the ledger so a wrong one can be seen. The date jobs count from is a field on the page that opens at 1 April 2026, the owner's own line.
3. **Are crew wages counted?** *Pick:* yes, as its own line under the app's profit, clocked hours at the pay of the day, so the old figure and the new one are both on the page. *Answered 2026-12-08: the pick stands.*
4. **Is the cost of bidding measured or estimated?** *Pick:* both, apart. The measured wages are a figure. The stretch across bids with no hours is a second line marked as an estimate. *Answered 2026-12-08: the pick stands.*
5. **Is 20% fixed?** *Pick:* a setting, opening at 20%.
6. **Who can open it?** *Pick:* the owner and the dev seat alone at first. Pay is behind the bidding line.
7. **One margin or two for unpaid jobs?** *Pick:* two, as the hand-made pages had: unpaid jobs at our cost, and unpaid bills in full.

## The steps

Step 1 is built (v2.9358): `buildGcMarginReport` in `src/lib/gcMargin/gcMarginReport.ts`, with the mock-up's five jobs and twenty bids as its first test. The picks it was built on are listed in `docs/recent-features/v2.9358.md`.

Steps 2 to 4 are built (v2.9362): the page at `/customers/:id/margin-report`, its read, its print and the day jobs count from, with the **Margin report** press on the company's page. Its picks are in `docs/recent-features/v2.9362.md`. The same press on a GC's row, the rest of call 1, is v2.9565: a builder's row in Bids → By builder and a GC's opened row in GC Review.

Finding 951 is mended (v2.9371, 2026-12-05): when the jobs' costs did not read, the page's line ended on two full stops and said *Try again* with nothing to press. The line now draws on the retry panel with one full stop, and **Retry** reads the costs again with no reload. A look on a phone passed for the panel (2026-12-05, the run's iPhone walker, a ZZ TEST GC): four copies opened at once brought up the page's own failed read on the same panel, with one full stop and **Retry**, and one press read the report whole with no reload. The costs' own failed read did not come up and rests on its tests: `docs/recent-features/v2.9371.md`.

| Step | What | Size | Waits on |
| --- | --- | --- | --- |
| 1 | A kernel that takes a GC's jobs and bids as rows and gives the page's figures, with tests on made-up rows. No screen. | S | call 7 |
| 2 | The read: one call that gathers a GC's jobs, both groups, and their money. Checked against the job screens' own figures. | M | calls 1, 6 |
| 3 | The page and its print, on a light surface, with the ledger as page two. The bar that picks the GC. | M | call 1 |
| 4 | The date jobs count from, and "Started" on the ledger. | S | call 2 |
| 5 | Crew wages and bidding, each as its own line, with the estimate marked. | M | calls 3, 4 |

Steps 1 to 3 print a report from what the app already holds. Steps 4 and 5 close the gaps.

Step 5's first half is built (v2.9553, 2026-12-08): our crew's wages on the jobs, as the mock-up draws them and the person saw them. Its picks are in `docs/recent-features/v2.9553.md`. One pick goes past the drawing: a day no pay report holds yet costs the person's wage today, and the sheet says how many hours that is. Step 5's second half is built (v2.9563, 2026-12-08): the read of a GC's bids with their hours and wages, which fills the bidding line the kernel and the page already drew. Its picks are in `docs/recent-features/v2.9563.md`.

Step 5 as the mock-up draws it. The mock-up's blue *new* marks are call 3, and they do not print.

- **The line.** *Our crew's wages on the jobs* sits under the app's profit in *How we get there*, with the clocked hours beside it. It comes off both columns whole. The line for jobs with nothing paid does not change, so no wage is counted twice.
- **Old and new.** The two margins count the wages. A soft row, a line under the lead and a note in each tile give the figure from before the wages were counted.
- **By job.** A table *Our crew on their jobs* gives each job's clocked hours, its wages, and its profit before and after. The ledger gains *Crew wages* and *After crew*.
- **Pay of the day.** Each hour costs what that person was paid on the day it was clocked. An hour on a day with no pay on file counts as an hour and costs nothing, and the page says how many.
- **Who sees it.** Wages show as one total for each job, on a page that opens for the owner and the dev seat alone (call 6).
- **Call 4** was drawn already: the bidding line tagged as an estimate, the row that counts only the measured wages, and the table *Bidding their work*.

## Not in this card

- Costing crew wages inside the app's own profit on the job screens. This card only shows them on the report.
- A start date kept on the job itself. If call 2's rule proves wrong too often, that is its own card.
- Sending the report to anyone. It prints, or saves as a PDF from the print window.
