---
name: "One place for work paid in kind: each arrangement, what it has paid and what is left"
number: 301
group: ready
status: built 2026-11-10 in eight PRs and walked on prod with ZZ Test rows; the landlord's arrangement set up and November 2026 entered the same day · left: the readers that still read these bills as late, and the owner's four small calls; the chip beside a customer's name is built on the Customers list, the customer's page, a job and Bill Customer (v2.6845, v2.6848), with the receivables readers left · the sweep's screens were traced on 2026-11-21 and the ones the card settles are built (v2.8218): the Dashboard's receivables, the Bridge, the Pipeline's chips, Who owes what, Quickfill and Pay speeds By customer · the senders followed in v2.8219: the Billed awaiting payment email and the residential pay reminder · the customer's profile window, the Invoices tab and dev-mcp's two reads followed in v2.8266 · the Pipeline's map, a development's Money look, the aging chart and the printed report followed in v2.8272, which closes every screen traced · left of the sweep: the statement week, which waits with the owner's call on a GC's statement · the owner's call came on 2026-11-22 and its GC half is built (v2.8309): a GC's statement and GC Review leave the bill out and say one line · the statement week's email says its line since v2.8320 · the portal followed in v2.8314, which closes the call
summary: >
  In kind became a kind of payment in v2.6816: a credit given instead of money pays a bill down without
  ever counting as cash. The first arrangement is a customer who is also our landlord: $22,643.46 of
  finished work paid off by $1,000 a month held back from the rent. Today that arrangement lives only as
  fourteen payment rows on fifteen bills and a memo on each. Nothing in the app says "this customer pays in
  kind, this much is left, this month's credit is due", and the open remainder reads as an ordinary
  receivable. Since v2.6827 to v2.6836 a customer's page holds the deal, its ledger of lines and the month
  that is due, and the In kind page lists every one. This card holds what is left.
next: The loose ends under Left. The cost readers wait on a call, the fifth under *The calls still the owner's*. A combine of two jobs carries the lines across since v2.8869, and `20261129053604_combine_carries_in_kind.sql` is on prod since 2026-11-29. The portal is built (v2.8314). December 2026's credit comes from its Needs you line.
size: L as a train of five (S · M · S · S · M); left: the sweep of the other readers (M)
ver: v2.6827 · 6829 · 6831 · 6834 · 6836 · 6841 · 6845 · 6848 · 8218 · 8219 · 8266 · 8272 · 8277 · 8309 · 8320 · 8869 (the combine)
blocker: none
opinion: build the arrangement as a thing the app knows (a row with its terms and its lines), shown on the customer page with a Needs you line when a month is due; the list comes second; nothing is entered by itself
---

# One place for work paid in kind (#301)

Parked 2026-11-09. Diane, after the landlord's credits went in: *where in the app could that fourteen thousand dollars of in kind payments be shown? Perhaps we should make an in kind page?* Then: *I don't want to make it in kind page right now, but I would like to add this as a punch list item for this exact reason the notes of the ledger with [the landlord]. So this could be the first entry.*

The repo and the `/to-dos/` pages are public, so this card names the customer only as *the landlord customer*. The ledger below is the real one; the customer's name, the two houses and the bank lines stay in the app and in the office's own notes.

## The first entry: the landlord's rent credit

The landlord owns the house we rent and two houses we did improvement work on. The work came to **$22,643.46** across fifteen jobs, all done before 2026-04-01. Rent is **$2,000 a month**, paid from Mercury. From **April 2026** we pay $1,000 and the other $1,000 is a credit against the work, until the work is paid off. A month with no rent paid at all credits the whole $2,000. Two small payments to the landlord in 2026 were reimbursements, not rent, and count for nothing here.

| Rent month | Rent paid | Credited in kind | Credited so far | Left to credit |
|---|---|---|---|---|
| Apr 2026 | $0 | $2,000 | $2,000 | $20,643.46 |
| May 2026 | $1,000 | $1,000 | $3,000 | $19,643.46 |
| Jun 2026 | $1,000 | $1,000 | $4,000 | $18,643.46 |
| Jul 2026 | $1,000 | $1,000 | $5,000 | $17,643.46 |
| Aug 2026 | $0 | $2,000 | $7,000 | $15,643.46 |
| Sep 2026 | $1,000 | $1,000 | $8,000 | $14,643.46 |
| Oct 2026 | $2,000 | $0 | $8,000 | $14,643.46 |

November was not settled when this was written. At $1,000 a month the rest takes about fifteen more months.

**How it is recorded (2026-11-09).** Each of the fifteen jobs carries one line item and one bill, dated 2026-04-01 and recorded through Bill Customer's HouseCall Pro channel, the only channel that emails nobody. Each bill's note says it was never sent and is paid by rent credit. The credits are fourteen In kind payments, oldest job first, each with a memo like *Rent credit, April 2026: $726.50 of the $2,000 credit for that month*. Eight jobs are Paid. One job carries the running balance. Six are untouched. Each new month is one more In kind payment on the job still open.

## What is wrong with how it reads today

- **The remainder looks like money owed and late.** The $14,643.46 sits in Accounts Receivable, in Billed Awaiting Payment and on the customer page as an open balance on bills dated April. Nothing tells a reader it is scheduled, not overdue. The chase flow could queue it. Nothing has emailed the customer, because the bills went out on no channel that sends.
- **Pay speed reads 0 days.** Each credit is dated the day its bill is dated, so the customer's days-to-pay median is 0 over 14 samples. The number means nothing for an arrangement like this.
- **"Collected" reads $8,000.** The customer page counts in-kind payments as collected, as v2.6816 chose. The page does not say how much of that came in kind.
- **Nothing says the next credit is due.** Someone has to remember each month. The bank feed already shows the $1,000 rent payment leaving Mercury, so the app could notice it and propose the matching credit.
- **The agreement itself is nowhere.** The terms (who, how much a month, from when, against what total) live in people's heads and in the payment memos.

## The mock-up

[`in-kind-arrangements-mockup.html`](in-kind-arrangements-mockup.html), drawn 2026-11-10 with made-up names and amounts. Frames A to H: today's reading, the card on the customer's page, the ledger for one partner, a month's credit in one press, the Needs you line, a ledger of lines as things are delivered, the list, and the smallest alternative. It ends with a second look and the owner's calls.

The owner widened the ask the same day: *sometimes we trade with others for gravel or other things and I still need to enter each month's credit*. So the design holds two cases. One is a standing arrangement with a credit each month. The other is a partner who gives things as they come, such as concrete by the load.

### Mock-up 2: the chip beside a customer's name

[`in-kind-arrangements-chip-mockup.html`](in-kind-arrangements-chip-mockup.html), drawn 2026-11-10 with made-up names. The owner, once the first arrangement was live: *where in the app should a user be able to see the in kind balance due or credit for a customer, such as next to a customer's name?* It draws one chip with three things to say (on schedule with what is to come, a month due, they gave first) and where it goes: the Customers list with its total split, the customer's page, a job and the Bill window, then *Who owes what*. It leaves the chip off what the customer sees, the crew's screens, search and Messages. The owner said *Yes, build it* on 2026-11-10, with the five calls as drawn. Built: the chip and one shared read (v2.6845), the Customers list with its total split and its *In kind* filter, the customer's page, the job window's chip and strip, and Bill Customer's question (v2.6848). A job already on the deal skips the question and records in kind. Left from this mock-up: frame E, *Who owes what* and the other receivables readers, which is the sweep under Left.

## Decided 2026-11-10

**Where it lives: the card on the customer's page and a line on Needs you first, the list second.** November's credit was missed because nobody was told, and a page only helps a person who already remembered. The ledger window and the entry window are the same from every door.

**Entered as needed, never by itself.** The owner: *The monthly credit needs to be entered on an as-needed basis, some jobs don't have recurring things like that. It's someone delivers concrete and I need to list the days they deliver concrete and the amount.* So an arrangement is a ledger of lines, and a line is added the day something is given. Most arrangements have no schedule and no reminder. The rent credit keeps its monthly reminder and its suggested amount, which the owner liked as drawn, and still takes a person's press. That last sentence is the drawing session's reading of the two answers together.

**A line records the amount, the date and a memo of the details.** Nothing else must be filled: no ticket photo, no quantity box.

**A line counts as overhead, unless that line is put on a job.** The owner: *an individual gives us things and we record those as line items and sometimes they do need to apply to a job*. Put on a job, the line counts as that job's material.

## The calls still the owner's

1. **When the rent reminder speaks.** The day the rent leaves the bank and the last day of a month with no rent, or a fixed day each month.
2. **A partner who gave first.** Whether goods taken before any work is done is a real case (frame F6). If not, every arrangement starts from a bill.
3. **Who may see and enter.** The people who can record a payment today, or the owner only.
4. **The words.** The page is called In kind and each row an arrangement, since trade already means plumbing or electrical in the app.
5. **The cost readers.** Whether a job's in-kind lines count as cost on the Bridge's profit grid and on People Review, and for whom, since a primary and a superintendent read a job's cost without them today. Put to the person on 2026-11-29 with no pick, since the card names no rule, and not answered. It stays open.

## What shipped (2026-11-10)

1. **v2.6827, the tables and the verbs.** `in_kind_arrangements`, `in_kind_lines`, `in_kind_line_payments`, `jobs_ledger.in_kind_arrangement_id`, and `in_kind_line_add` (one transaction, a dry run, a Stripe bill passed over and named), `in_kind_line_remove`, `in_kind_line_set_cost`, `in_kind_arrangement_set_jobs`.
2. **v2.6829, the card, the ledger and Add a line.** On the customer's page, for the office. The money strip reads *scheduled in kind, none late*.
3. **v2.6831, the month's credit and the Needs you line.** The bank read, the month's window with the suggested credit, *No credit this month*, the due line, `in-kind-credit-due`.
4. **v2.6834, not chased, not forecast, not in pay speed.** The chase queue, the payment forecast, the Billed row's dates block, and a `pay_speed_exclusions` row for every In kind payment.
5. **v2.6836, the cost side and the list.** Overhead or a job's material, and the page **In kind** reached from Accounts Receivable.

## Left

- **Nothing on the first arrangement.** It was set up on 2026-11-10 through *Set up paying in kind*, and November 2026's credit of $1,000 was entered the same day through *Enter it early* (v2.6841), ahead of the bank. If the rent paid in November turns out different, take that line back and enter the month again. The customer's one job that was off the deal was put on it and its bill recorded in kind the same day, on the owner's word.
- **Readers that read these bills as open and aged, closed in v2.8218 (2026-11-21)**: the Dashboard's receivables card, *Who owes what*, the Bridge's Collect pile, the Pipeline's 30/90-day chips, Quickfill's Billed Awaiting Payment and the Pay speeds window's By customer list. Each leaves a deal's bill out and says so in one line. (The Customers list's open balance is split since v2.6845.) The rest followed in v2.8266 and v2.8272; the table *The screens, traced 2026-11-21* below has each.
- **The money emails, closed in v2.6931 (2026-11-11).** The emailed Payment forecast counted a deal's bill as money coming, and Money waiting listed the customer as slow over it, on the Pay speeds window and in its email. Both leave such a bill out now and count it in one line. The Pay speeds window's **By customer** list left it out in v2.8218. The **Billed awaiting payment** report email (`billed-report-email`) left it out in v2.8219, and the Monday Bridge sheet in v2.8218. Still open beside them: the office's statement week, in the table below.
- **The residential reminder flow, closed in v2.8219 (2026-11-21).** `messages-nudge-dispatch` read an in-kind bill's expected day from pay history, so the Paid step read late and a pay reminder was offered each morning. A bill on a job a deal pays has no due day now (`paidRounds`), so the step waits and its reminder is never due by itself. **Remind now** still works.
- **Cost readers that do not see in-kind lines**: the Bridge's profit grid and People Review. And the lines are the office's to read, so a primary or a superintendent sees a job's cost without them.
- **A combine of two jobs, closed in v2.8869 (2026-11-29).** `20261129053604_combine_carries_in_kind.sql` restates `migrate_job_ledger_costs_and_delete`: a line that counts on the source job moves to the kept job, and the deal that pays the source pays the kept job when it is the same customer's and on no deal. The migration was pushed the same day, after #10256 merged, and its bed ran in CI on that PR and not locally. No combine has been made on prod since. A source job's In kind payments still go with it when the Delete job window's reassign lets its bills go; that is how a combine treats every payment.
- **A job billed to its GC, closed in v2.6946 (2026-11-11), the owner's call.** The Job window's strip read the job's customer while Bill Customer read the GC, so the two could disagree. Both read the GC's arrangement now, since the GC owes the bill. Still open beside it: a GC-billed job put on its *customer's* arrangement through **Change the terms** reads Scheduled in kind everywhere, yet Bill Customer opens a money window to the GC. No job is in that state today.
- **Bill Customer with two open arrangements, closed in v2.6934 (2026-11-11).** The question required exactly one open deal, so a customer with two got an ordinary money window. It asks now. *In kind* holds every press and opens the customer's page, where a person puts the job on a deal, and *With money* bills as usual. No picker in the window: a wrong pick would put a bill on the wrong deal's ledger.
- **Not walked live**, covered by the database bed or unit tests only: a line on a bill row (the walk's ZZ jobs were billed with no bill row), a bill on Stripe passed over, the forecast's last line, the overhead pool's display.

### The sweep, where it stopped (2026-11-12)

A session started the sweep and was closed before it built anything. It read prod, traced the senders on the server and wrote the plan. No code changed.

**The rule every reader takes.** A job on a deal carries `jobs_ledger.in_kind_arrangement_id`, and ending a deal releases its jobs, so the column alone is the truth. The shared kernel is `jobIsScheduledInKind` (`src/lib/inKind/inKindLedger.ts`). A reader skips such a bill, counts it in `inKind: { count, dollars }` and says one line, as the forecast and Money waiting do. A total that shrinks with no word reads as money lost. A job is on a deal or off it, whole. So *partly covered* means a payer with some bills on a deal and some off, and the bills off the deal still read as money owed (`moneyApart` in `inKindChip.ts`).

**Prod on 2026-11-12.** One arrangement, open, with a credit each month. Sixteen jobs are on it: eight paid, eight billed and open. None is billed to a GC.

**Senders on the server that still age a deal's bill.** None reads the column today.

| Reader | Where its rows load | What it shows for a deal's bill | Who gets it |
|---|---|---|---|
| `billed-report-email` | `get_billed_report_email_payload`, drawn by `_shared/billedReportEmail.ts` | listed with its dollars, its days in red, in the 90+ chip | staff |
| `messages-nudge-dispatch`, the residential Paid step | `PIPELINE_SELECTS.jobs` in `src/lib/flows/residentialRows.ts`; `paidRounds` in `residentialLoad.ts` | the step reads late, and a pay reminder with the open amount is offered each morning | the customer, by text, on a person's press |
| `statement-round-email-dispatch` | `get_statement_week_for_office`, drawn by `renderOfficeWeek.ts` | counted in *over 90 days* and in the red *oldest bill* chip | staff |
| `bridge-weekly-sheet` | `loadDashboardFinancials`; `buildReceipts` in `src/lib/bridge/sheetBuild.ts` | expected cash marked late, or on the doubtful list | the owner and devs |
| `gc-statement-email-dispatch`, `send-gc-statement-email` | `get_gc_statement_email_payload` | listed as outstanding with its dollars, no late words | the GC |
| `customer-portal` | the function's own job select | owed, with a pay link, no late words | the customer's page |
| dev-mcp `get_customer`, `get_job` | `devMcpComposites.ts`: both selects carry the column since v2.8266 | scheduled in kind, with no age | devs |

**Where the senders stand (2026-11-21).** Built: `bridge-weekly-sheet` (v2.8218), `billed-report-email` and `messages-nudge-dispatch` (v2.8219). The statement week is not: `get_statement_week_for_office` hands back one line per GC, already summed, with no job to stamp. So it is a change to that RPC, and what it says follows the call below. The two dev-mcp reads carry the column since v2.8266. The GC's statement is built in v2.8309, by the owner's call below, and the statement week's amounts follow it, with its own line in v2.8320. The portal is built in v2.8314.

The lien months and deadlines stay as they are, on the desk and in counsel's lien book. v2.6834 decided that: a credit does not move a deadline.

**Found on the senders' walk (2026-11-21), built in v2.8277.** Both senders ran clean in their no-send modes against prod: the report's preview matched the tables bill for bill, and the reminder's dry run planned nothing for the deal's jobs. What v2.8219 left behind was the pay reminders the run had already prepared: two were still open on Today's sends, and nothing held one once its job went on a deal. The window now holds the app's own Paid reminder on such a job with its reason and its door (`withInKindHolds` in `src/lib/offers/offers.ts`), so **Send all** skips it. A real send and the first morning run after the deploy were not seen.

**The owner's call, 2026-11-22.** The sweep could not decide what a GC's statement and the customer's portal page say about a bill a deal pays. Both showed it as owed, with no late words. The owner answered four questions:

1. **A GC's statement** takes the bill off its list and its total, and says one line: how much is scheduled in kind.
2. **The portal** keeps the bill on the page, reads it as scheduled, with no pay link and not in the amount owed.
3. **The staff screens** (the statement week, GC Review's statements, print and call sheet) take the rule the other staff screens got: out of late counts and the call sheet, with one line.
4. **The words** an outside reader sees are *scheduled in kind*, the same words the office reads.

**Built in v2.8309: answers 1, 3 and 4 for the GC.** `get_gc_statement_email_payload` keeps such a bill off `rows` and every sum, in `in_kind_rows` (migration `20261123010000`), and `buildGcReviewRollup` leaves it out of its group and counts it in `inKind`. The statement says the line once under **Total owed** in every lane, and GC Review says it at the foot of the window. The check of the week, the worklist, the call sheet and the prints read a group's rows, so they follow. The statement week calls the same payload, so its amounts and its *over 90 days* leave the bill out. The statement week's own line followed in v2.8320: `in_kind` in `get_statement_week_for_office` (migration `20261123024500`), worded by `officeWeekInKindLine` under the email's summary. **Answer 2, the portal, is built in v2.8314**: the customer's page keeps such a bill in its own card, *Scheduled in kind*, with no pay link and not in the amount owed. Nothing is left of the call.

**The screens, traced 2026-11-21.** Three loaders feed them. The Dashboard's own read (`loadDashboardFinancials`) did not select the column. The Pipeline's full board read selects `*`, so its rows had the column and no kernel read it. The Pipeline's lean read (`LEAN_STATS_JOB_COLUMNS`) did not select it, so even the chase queue's own skip could never fire on lean rows.

| Screen | Where its rows load | The kernel that aged a deal's bill | Where it stands |
|---|---|---|---|
| The Dashboard's receivables card, its bars, its drill-down and its Customers view | `loadDashboardFinancials` | `buildArBuckets`, then `financeAgingBuckets` and `buildArCustomerRollup` on each item's date | built, v2.8218: a fourth bucket `arInKind`, its items with no date |
| The Bridge: the Collect pile, receipts and doubtful, the Money owed panel, the two balances | the same read, through `fin.ar` | `collectBillsFromAr`, `buildCollectPile`, `buildReceipts`, `buildOwedPanel` | built, v2.8218, by the bucket; the page and the panel name it |
| The Pipeline's 30+ and 90+ chips, the chip filter, the money card's age bar, *Chase the 90+ tail*, Total by name | the board read, or the lean read before it merges | `stageRowBilledAgeReference`, the board's one clock | built, v2.8218: no clock for a deal's bill, and an **In kind** chip |
| *Who owes what* | the board read | `buildBilledByCustomerBreakdown` | built, v2.8218 |
| Quickfill's Billed Awaiting Payment | the lean read | the same kernel, then `leanRows` | built, v2.8218 |
| Pay speeds, By customer | the board read | `buildPaySpeedsBreakdown`, `openBillsForCustomers` | built, v2.8218 |
| Call mode | the board read for the window, the lean read for its count | `buildPaymentChaseQueue`, which already skips | the count is right since v2.8218, by the lean read's column |
| Accounts Receivable (`/accounts-receivable`) | the board read | none: it matches deposits and ages no bill | nothing to do; a deal's bill is still offered as a target for a deposit |
| The Pipeline's map: the rail's *Billed 215 d*, its ask list and its to-collect dollars | the board read; the rewound view's own read has no column | `jobBilledAgeDays`, `jobsMapRail`, `jobsMapJobsAsOf` | built, v2.8272: the pin stays, with nothing to collect, no age and no place on the ask list; the rail says one line; the rewound view reads the deal's own day |
| The customer's profile window: the job list's *billed · 215d* in red, and a strip with no in kind words | `fetchCustomerProfile`, which has the column | `profileJobRowMoney` (`_shared/customerProfileStats.ts`, so dev-mcp reads it too) | built, v2.8266: *billed · scheduled in kind*, no day, no red, and the strip's chip says it |
| The customer page's Invoices tab: *Billed · 215d* | `fetchCustomerInvoices`, no column | `buildCustomerInvoiceRows` | built, v2.8266: *Billed · in kind*, no days |
| A development's Money look: *Nd past* in red | `fetchDevelopmentPage`, no column | `datesFor`, `moneyPastDays` (`siteMoney.ts`) | built, v2.8272: *Scheduled in kind* in place of Expected, never past due, the lien runway kept; the band says one line |
| The aging chart and the printed Billed awaiting payment report | the board read | `printBilledRowReferenceDate`, a second clock beside the board's | built, v2.8272: left off the chart and out of the print's lists and totals, each with its line |
| GC Review's statements, its print and its call sheet | the board read, or the lean read | `buildGcReviewRollup` | built, v2.8309: left out of a group's rows, totals and age, counted in `inKind`, with one line at the foot, on the statement and on the prints |

**Traced, not built: none left.** The profile window and the Invoices tab were built in v2.8266, with dev-mcp's two reads, since the window's kernel is the one dev-mcp reads. The map, a development's Money look, the aging chart and the printed report were built in v2.8272. The rewound map reads a job as in kind from the day its deal was recorded, since the ledger does not keep the day a job went on a deal.

**Neighbours.** Pay calendar (#323) edits the Stages row, the chase and the Pipeline's money windows. The Bridge's train (#334) edits its Collect desk and money card, and redeploys `bridge-weekly-sheet`. Read main and the open PRs for a file before touching it. A reader held by an open PR is left and named.

**The plan.** Two small PRs, one armed at a time. The screens first, built in v2.8218: one helper beside `jobIsScheduledInKind` that splits rows into the money and the in kind count with its line (`splitInKind`, `inKindApartWords`, in `supabase/functions/_shared/inKindApart.ts` so the senders read the same file), read by each screen's kernel. Then the senders, built in v2.8219: the report email stamped through `_shared/inKindPayloadRows.ts`, as v2.6931 did, and the column added to the reminder flow's job select so `paidRounds` gives a deal's bill no due day. The statement week could not be stamped: see *Where the senders stand*. Each reader gets three tests: a covered bill, a payer part covered, an ordinary late bill. Then a walk on prod with every write refused.

## Where it plugs in

- The customer's page, by the owner's call of 2026-11-22 (v2.8314): `customer-portal` hands `buildPortalBills` the money jobs alone (`moneyJobsOf` in `supabase/functions/_shared/portalScheduledBills.ts`), so a deal's bill is off the statement, the balance and every pay link, and `buildPortalScheduledBills` lists it for the card **Scheduled in kind** (`src/components/portal/PortalScheduledBillsCard.tsx`). The pay-by promise covers the money jobs alone. Not built: a deal's bill that the office shares with the other party still reads as an open bill on that party's shared card.
- The In kind kind and its words: `src/lib/jobs/inKindPayment.ts`, `supabase/functions/_shared/inKindPayment.ts` (v2.6816).
- What in kind is never counted as: `src/lib/moneyInWeek.ts`; never listed for deposits: `list_unlinked_payments_for_bank_payments` (migration `20261109180000`).
- The customer's money: `src/lib/customers/customerInvoiceRows.ts` (`lifetimeCollected` from `src/lib/billing/billTruth.ts`); pay speed: `src/lib/jobs/billedExpectedPay.ts`.
- Collections and the chase: `src/lib/bridge/collect/collectBills.ts`; guide `chase-late-payments`.
- The rent leaving the bank: the Mercury feed the Banking tabs already read.
- Help: `src/content/help/record-payments-so-they-count.md` already teaches the month-at-a-time credit.

## How it was verified

Walked on prod on 2026-11-10 from a dev server against a customer named *ZZ Test In Kind 2026-11-10* with three ZZ Test jobs, all deleted afterwards: set up, a $350.00 line that paid one job off and put $50.00 on the next in one press, a line counted on a job (that job's Costs tab), the Pipeline's Billed row reading *Scheduled in kind*, monthly terms, the bank read, the Needs you line, October's window, the list page, a line moved to overhead and a line taken back. The walk found three things, fixed before the PRs went up: *Still to come* counted a job not billed yet, the failure words read badly, and the page needed a search door. `npm run test:pg:in-kind` holds the database side.

## The live case

The landlord customer's record is the live case: fifteen bills, fourteen In kind payments, $14,643.46 open as of 2026-11-09, and November 2026's credit of $1,000 entered on 2026-11-10 through *Enter it early*. The mock-up uses made-up names and amounts.
