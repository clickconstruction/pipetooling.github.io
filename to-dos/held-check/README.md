---
name: "A held check: recorded the day it comes, counted the day the bank makes it good"
number: 437
group: ready
status: asked 2026-11-24 by Diane, with a payer's check deposited and not yet good at the bank · every place a typed check counts was read in the code, and everything the app knows about a check clearing · a first draw, a critique and a second draw the same day · the same day she asked for a badge on the Pipeline card and for the path when a check fails, both added · piece 1 is built as v2.8525, no release before the bank clears the check, and it found that the bank posts a check days before the day it names · call 1 answered the same day: cleared is the bank's named day · calls 2 to 6 answered 2026-11-25 (UTC) in the managing session: the bank's posting counts a check with no press, every check, a leader, a controller or a dev may release before the bank clears it (the card's pick, a leader only, overturned), a payer whose check came back waits six more days, and the payer's page keeps the drawn words · the two questions those answers left were answered later the same day in the managing session: the other early presses go to the same three, and By day paid shows a counted check on the day the bank names · the mend to piece 1 built 2026-11-27 as v2.8735: an early release before a check clears is offered to a leader, a controller or a dev alone · piece 2 built 2026-11-27 as v2.8737: Money in's *At the bank* chip says the bank's own day and the number the bank read off the check, and the owner's answer the same day keeps the chip where it is · the screens of pieces 3 to 7 redrawn 2026-11-29 on the bank's named day, with one call of the redraw's own, answered the same day: a counted check wears no badge · pieces 3 to 7 are not built · beside the card's own build, Accounts Receivable's window opens with nothing picked since v2.8590, on the owner's answer of 2026-11-25, seen on the live site the same day
summary: >
  A paper check typed on a bill counts everywhere the moment it is saved: the bill reads Paid, the
  customer's page says all paid up, chasing stops, the job leaves the lien lists. Only three things
  wait for the bank. The owner wants a check recorded the day it arrives, counted only when it
  clears, and no lien released before then. The bank's own row already holds the check, its number
  and the day the bank expects it. The card proposes a held check: the Dashboard says a check is at
  the bank and what it fits, one press holds it for those bills, nothing counts while it is held,
  and the bank's posting counts it and tells the office which liens to release.
next: Piece 3 is under way, in two migrations. The first is built (v2.9344, 2026-12-04): the two tables of a held check and the presses that hold one, let one go and pair a drawer check with its deposit. It counts nothing and no screen calls it. The second, the count, is built and on prod (v2.9348, 2026-12-04): Taunya armed it as built, since it adds a trigger on the bank's table and writes payments, and with no screen making a hold it writes nothing yet. Accounts Receivable's half is built and waits for Taunya to arm (v2.9351). Then the kernel and the screens. The redraw is done (2026-11-29): the screens of pieces 3 to 7 are drawn on the bank's named day, in the mock-up and on this card. The redraw's one call is answered (2026-11-29): a counted check wears no badge on the Pipeline card. Pieces 1 and 2 are built, with the mend to piece 1 (v2.8525, v2.8735, v2.8737): an early release before a check clears is a leader's, a controller's or a dev's, and Money in's *At the bank* chip says the bank's own day on its line.
size: L as a train of seven (S · S · M · M · S · S · M)
blocker: Nothing waits on a person for the build. The count's day is answered (2026-12-04, under The calls): the count keeps this card's rule, as built. The two questions the answers left open are answered, both under The calls. Counsel's three questions gate nothing in the build.
opinion: build — one rule for every check, made from what the bank already tells the app; piece 1 closes a hole in #435 as built
---

# A held check: recorded the day it comes, counted the day the bank makes it good (#437)

The plan and its mock-up are [`mockup.html`](./mockup.html), served at `/to-dos/held-check/mockup.html`.
The second draw can be pressed: five stops, and four things the bank can do.
It was redrawn on 2026-11-29 on the bank's named day: one check deposited Nov 24, posted by the bank Nov 25, and cleared on Dec 2, the day the bank named.
Every name, address, job, check number and amount on it and in this card is made up.
The repo is public, so nothing here is copied from the live app or from the matter that raised the question.

This card follows [#435, a lien payoff](../lien-payoff/README.md), and answers its first call for the owner.
It builds on [#76, returned checks](../ar-returned-checks.md) and on the Dashboard's Money in line.

## The ask

2026-11-24, Diane, with a payer's check at the bank and not yet good:

> Once it clears … I would like to then count it and suggest to assistant [Taunya] to release these liens. How
> can I make it easy for assistant [Taunya] to record the check in a way where it shows when the check clears
> we will release the liens. But not before then? I think this may touch on areas including billing.

## In three lines

1. **The door is the bank's own row.** When a check is deposited, the Dashboard says so and names the bills it fits. One press holds it for those bills. Nobody types the check.
2. **A held check counts nowhere.** Its bills stay open, each marked with the check and the day the bank expects it. Chasing stops for those bills. The lien clocks keep running.
3. **The bank's answer does the rest.** When the bank has posted it and the bank's named day has come, the app counts it and tells the office which liens to release. When the bank fails it, nothing has to be undone.

## What happens today

A check typed on a bill goes through `mark_invoice_paid`, which has no branch for the kind of money.
It counts at once:

- The bill flips to `paid`, and a job paid to zero flips to `paid` and moves to *Paid in Full*.
- The customer's page says *You're all paid up* (`customer-portal`).
- The sub's page says *Customer paid*, and the office is nudged to queue their pay (`subPortalCustomerPaid.ts`).
- *Paid in full* and *Payment progress* emails go to the office.
- The chase list, the statements, the Collections mark and the Uncollectible mark all stop or clear (`paymentChase.ts`).
- The job leaves the lien lists and the year-to-sue watch.
- Bills sent, the customer's lifetime totals and their pay speed count it (`billsPaid.ts`).

Three things wait for the bank:

- The prompt for an unconditional waiver, seven days (`checkClearing.ts`).
- The close of a Stripe invoice, seven days (`heldStripeMark.ts`, the `close-held-stripe-marks` sweep).
- The Dashboard's Money in line, which follows the bank (`moneyInWeek.ts`).

Two faults sit in that:

- **The seven days run from the day typed, not from the bank.** A check typed the day it is deposited closes its Stripe invoice before the bank expects to post it, and Stripe never takes that back.
- **Two screens can show two days for one check.** The Bill tab counts from the payment's typed day and Accounts Receivable from the day the deposit posted.

## What the app already knows

- **The bank's row.** `mercury_transactions` holds a deposited check as `pending`, with the check number and the day the bank expects it in `raw` (`checkNumber`, `estimatedDeliveryDate`), and images of the check. Piece 1 reads that day and the check number (`checkCleared.ts`).
- **Two days, not one.** The bank posts a check deposit within a day or three. The day it names is about a week after the deposit. A check reads posted days before the day the bank names.
- **Posted deposits only.** Accounts Receivable lists a deposit once `posted_at` is set, and can then split it over bills and jobs, Stripe bills among them (`BankPaymentsModal.tsx`).
- **A failed deposit.** The bank marks a check `failed` with its reason. Of the failed check deposits the returned-check work counted, most never posted and the rest came back within six days of posting (`bankReturnedDeposits.ts`).
- **Money in.** The Dashboard already draws *In the drawer* and *At the bank*, with a guessed posting day.
- **Their word.** A paid claim, *They say they paid*, never marks a job paid and pairs with the deposit when it lands (`paidClaims.ts`).

## Four words for a check

| The word | What is true | What the app does |
|---|---|---|
| In the drawer | The office has the paper. It is not deposited. | Holds it for its bills. Asks for the deposit after three days. |
| At the bank | It is deposited. The bank shows it as pending, then posts it within a day or three. It names the day the check clears. | Holds it for its bills. Shows the bank's day. Counts nothing, posted or not. |
| Cleared | The bank posted it, and the day the bank named has come. | Counts it on its bills, dated the bank's day. Tells the office what to release. |
| Came back | The paying bank refused it, before the check cleared or after. | Before: ends the hold, and the bills chase again. After it was counted: the returned-check case takes over. |

## The badge on the Pipeline card

Asked the same day: a badge, so a person can tell at a glance that a job is not paid yet and a check is held for it.
A job's card says which of three things is true, in the section where the card already lives.
A held check never moves the card. Only a check that has cleared does.

| Where the card is | What is true | The badge, in the card's dates |
|---|---|---|
| Billed Awaiting Payment or Collections | Not paid. A check is held for it. | **Check at the bank** with the day it clears, or **Check in the drawer**. It reads the same before and after the bank posts the check. It takes the place of *Expected* or *They say paid*. No reminder is due. |
| Paid in Full | Counted on the bank's day, about a week after the bank posted it. | No badge, answered 2026-11-29. The first draw kept **Check clearing** for the six days a posted check came back in. Those days now pass while the check is still held. |
| Billed again, after a return | The check came back. | **Check came back** with the day and the bank's reason, red, with **Open the case ›**. |

The section's head counts them: *Billed Awaiting Payment (12) · 1 with a check at the bank*. Paid in Full counts none, since a counted check wears no badge.
The card's dates are `billedDatesLedger.ts`, where *They say paid* already takes the money row.

## When a check fails

The bank can fail a check three ways.
They are different problems, and the returned-check work already tells the first from the second by the bank's reason (`bankReturnedDeposits.ts`).

| What happened | What is true | What the app does by itself | What the office presses |
|---|---|---|---|
| The bank could not read it | The deposit failed with no reason from the paying bank. The check never reached it. This is the usual failure, and the check is usually deposited again. | Puts the check back *in the drawer*. The hold stands and its bills stay marked. The Dashboard says *Deposit check 1184 again*. A new deposit of the same amount takes the hold back. | Nothing in the app. Deposit it again, or **Let it go** if a new check is coming. |
| It came back before it was counted | The paying bank refused it: no funds, a stop, a closed account. The bank may already have posted it. Every failed check counted so far came back within six days of posting, and the bank's day is about a week out, so this is nearly every return. | Ends the hold. Nothing was counted, so no bill, job, page or email has to be undone. The card's badge turns red, the bills are chased again, and the liens read on record. The payer is marked as one whose check came back. | **Open the case ›**: add the returned-check fee to a bill, write down what they say, and hold the new check when it comes. |
| It came back after it was counted | The check cleared, the app counted it on the bank's day, and the bank took it back later. With the count on the bank's day this should be rare. | Opens the returned-check case that exists today and tells the office once. The card in Paid in Full reads *Check came back* in red where it sits. | **Take it off the job**: the payments come off, the bills read open, and the card moves back to Billed. The case names any release made on that check. |

Three gaps in the last row need building.
The Collections mark a job lost when it read paid does not come back.
A sub told *Customer paid* is not told otherwise.
A release made on the check is not named on the case.

## The first draw, and is it the best we can do

The first draw put the hold inside the Lien desk's check pane, with a *Count it* press on the day the bank posted.

1. **She has to know to go to the Lien desk.** The check reached the bank from her phone, and the app already holds the bank's row. It should come to her.
2. **It only works where a lien is filed.** A check for an ordinary job had no such door, so the rule would hold for some checks and not others.
3. **A second press can be forgotten.** She said which bills on day one. A press on the day it clears adds a day's delay and no new choice.
4. **The day reads as a promise.** It is the bank's estimate. If the bank is late, the screen says cleared and the money is not there.
5. **The old way still counts at once.** *Record payment* on the same bill takes a check and marks it paid: two rules, and a check counted twice.
6. **Quiet where it must not be.** If a held bill drops out of everything, the lien's own clocks drop out with it.

The second draw answers each.
The door is the bank's row, on the Dashboard, for any check.
The bank's day counts it once the bank has posted it, with no second press.
Every screen acts on both facts, and a day alone never counts a check.
The bill's own payment press knows the check is held.
Lien days stay in view beside the bank's day.

## The screens of the second draw

Redrawn 2026-11-29 on the bank's named day. The made-up check is deposited Tue, Nov 24, posted by the bank Wed, Nov 25, and clears Wed, Dec 2.

1. **The Dashboard, the day it is deposited.** *A check is at the bank*, with its amount, number, payer and the day the bank says it clears, and what it fits: *4 bills at one place, to the cent, behind 3 filed liens*. The press reads **Hold it for these 4 bills**. *It is for something else ›* opens the hold with nothing placed. *See the check ›* opens the bank's image.
2. **The hold.** The check's facts as values the bank wrote, none typed. The bills it may be for, liened ones first, each with *Open* and *Holds*, and three totals: the check, held for bills, left.
3. **While it waits.** The Bill tab, Bills sent, the Pipeline row and Payoffs each carry the same chip, *check 1184 at the bank · clears Dec 2*. *Record payment* on a held bill says the check is held and the day it counts, with *Count it now…* for a leader, a controller or a dev and a reason. Payoffs offers no release press. **The day the bank posts it changes none of the four**: Money in reads *landed* with *clears Wed, Dec 2*, the check is still held, and no release is offered.
4. **The bank answers.** Cleared, on the bank's day: *Check 1184 cleared. The bank posted it Wed, Nov 25, and today is the day the bank named. It is counted on 4 bills, dated today. 3 liens are paid and still on record.* By day paid shows it on that day. Late: *The bank named Wed, Dec 2. That day has come and the bank has not posted the check.* A check the bank posts late counts the day it posts. Could not read it: *It is back in the drawer. Deposit it again.* Sent back after posting, before the bank's day: *Check 1184 came back: insufficient funds. The bank posted it Wed, Nov 25 and took it back today. It was never counted, so nothing has to be undone.*
5. **The liens.** Payoffs reads *Paid Dec 2 by check 1184. The release is owed.* with **Make the release ›**, only after the check clears. A payer whose check came back before reads *The release is offered Tue, Dec 8*, six days on, unless a leader, a controller or a dev releases sooner with a typed reason.

## What each screen says while a check is held

| The screen | Today, once a check is typed | With a held check |
|---|---|---|
| The job's Bill tab | *Paid* | The bill stays open with the chip. **Record payment** says the check is held for this bill. |
| Pipeline | The job moves to *Paid in Full*. | The job stays in Billed with the chip. No reminder is due. |
| Bills sent | *Paid*, with the day typed. | *Check at the bank*. The day's paid totals leave it out until it clears, then count it on the bank's day. |
| Chasing and statements | Stop, for good. | Stop for the held bills only, and start again if the check comes back. |
| The customer's page | *You're all paid up* | The bill stays listed, with *We have your check. It is clearing.* The pay page says the same. |
| The sub's page | *Customer paid* | Nothing, until it clears. |
| Paid in full emails | Sent. | Sent the day it clears. |
| The Stripe invoice | Closes seven days after the day typed. | Stays open while held. Closes seven days after the day it is counted, the bank's day. |
| The lien lists | The job leaves them. | The job stays, with the chip. No lien day is hidden. |
| Payoffs and the release tab | Offer the release, with an amber line. | Offer nothing until it clears. A leader, a controller or a dev may release sooner with a typed reason. |

## What must never happen

| The mistake | The guard |
|---|---|
| A lien is released on a check the bank has not made good | The release reads the bank's two facts. It is offered only when the paying deposit has posted and the bank's named day has come. A check typed the old way, with no deposit, waits its seven days as now. |
| One check is counted twice | A held bill refuses a second check payment and says which check holds it. A held deposit is not offered to other bills in Accounts Receivable. |
| A payer is chased for money the office holds a check for | One rule, *this bill has a check held for it*, read by the chase list, the statements and the reminders. |
| A lien day is missed because a check came in | A hold never takes a job off a lien list and never holds a lien paper by itself. The desk shows the lien's day beside the bank's day. |
| A hold that never ends | A check in the drawer asks for its deposit after three days. A check the bank has not posted by its own day reads *late* until the bank posts or fails it. |
| A check comes back and nobody notices | The hold ends itself. The Dashboard says so in red, the card's badge turns red, the bills chase again, and the liens read on record. |
| A check the bank could not read is treated as a bad check | The app tells the two apart by the bank's reason. An unread check goes back in the drawer with its hold. No fee, no mark on the payer. |
| It was held for the wrong bills | **Let it go** ends a hold any time before the check clears. After that, a payment moves as it does today. |
| The bank posts it, then takes it back | Before the bank's day: the hold ends, and nothing was counted. After the count: the returned-check case that exists today takes the payments off, and names any release made on that check. |

## The build, in order

| # | The piece | Size | Kernel and tests | Migration | What proves it |
|---|---|---|---|---|---|
| 1 | **No release before the bank.** Payoffs and the release tab hold while the paying check has not cleared. The Lien desk's check pane refuses a check that is still pending at the bank. A leader's *Release it anyway* keeps its typed reason. | S | Built, v2.8525. The gates read one rule, `checkCleared.ts`: the paying deposit has posted and the bank's named day has come. A posted deposit with no named day waits seven days from its posting. A check with no deposit waits seven days from the typed day. The deposit is found by Accounts Receivable's link, else by the check's number. | None | Kernel and render tests, and a read-only look at a real check at the bank. No walk with a real write. |
| 2 | **The bank's own day.** The app reads the day the bank expects a pending check, and its check number. Money in shows that day in place of its guess. | S | Built, v2.8737 ([fragment](../../docs/recent-features/v2.8737.md)). `bankCheckFacts` beside the bank kernel, with tests on a pending, a posted and a failed row. The chip keeps its place on the guessed posting day and its line adds the bank's day, since the bank's day is the day a check clears and is often a week out: a chip moved there would leave this week's line. **Answered 2026-11-27.** Asked *Money in's At the bank chip: keep it where it is, with the bank's day added?*, the person typed "Keep as built": every chip stays where it is, the bank's day is added to its line, and the bank's day takes the guess's place only when it is no later. | None | Kernel tests, the line on the Dashboard |
| 3 | **The held check.** The Dashboard's *A check is at the bank* with what it fits, the hold with its lines, *Let it go*, the count on the bank's day, the three Dashboard lines, and Payoffs' waiting step. | M | `heldCheck.ts`: what a check fits, the states, the lines, what each screen says. The count is a database function with a bed. | One table for a held check and its lines, with the four fence calls, and the function that counts a check once its row has posted and its day has come: run when the row posts, and once a day for a day that comes later | Kernel tests, a database bed, a walk on ZZ test jobs with a made-up bank row |
| 4 | **Billing says so.** The badge on the Pipeline card, in its dates, with the count on the section's head. The chip on the Bill tab and Bills sent. Chasing and statements skip a held bill. **Record payment** steers a check to a hold. | M | One rule, `billHeldCheck`, read by each screen. Tests beside each reader. | None | Render tests on each screen |
| 5 | **The customer's page and the pay page** say the check is held. | S | The page's kernel gains the line. | None | The owner's look at the words |
| 6 | **A check in the drawer.** A paper check not yet deposited is held by hand and takes its bank row when the deposit appears. A check the bank could not read falls back here. | S | `heldCheck.ts` pairs a drawer check with a pending row, as Money in does. | None | Kernel tests |
| 7 | **When it comes back after it was counted.** The card in Paid in Full reads *Check came back*, and wears no badge before that (answered 2026-11-29). On a return, the Collections mark comes back, a sub told *Customer paid* is told otherwise, and the case names any release made on the check. | M | The returned-check kernel gains the three. Tests beside it. | A small one, to put the Collections mark back when the payments come off | Kernel tests, a played-back return on a ZZ test job |

Piece 1 is the safety fix for #435 as built, where Payoffs, the release tab and the check pane only warned while a check cleared.
It is built, v2.8525.
It also reads the bank's day and the check number, the kernel half of piece 2, and gives Payoffs its waiting step and a line that says a check for a place is at the bank.
As built in v2.8525, anyone who could open the release tab could release early with a typed reason.
Call 4's answer of 2026-11-25 holds that to a leader, a controller or a dev, and that mend is built, v2.8735 ([fragment](../../docs/recent-features/v2.8735.md)): the release tab offers *Release it anyway…* on a check that has not cleared to those three alone, and anyone else reads who can.
The mend is the screen's alone. A release is a row the office's own policy takes, and nothing on the server reads the bank or the reason, so a server hold is a question for the database lane and is not built.
Pieces 2 and 3 are the plan itself.
Pieces 4 to 7 follow in any order.

**Piece 3 is built in parts (2026-12-04).** Its migration is cut in two, so the part that adds and changes nothing ships first.

- **The record, built, v2.9344 ([fragment](../../docs/recent-features/v2.9344.md), [the migration's page](../../docs/migrations/20261204140200_held_check_tables.md)).** `held_checks` and `held_check_lines`, with the four fence calls, and three presses: `hold_check_for_bills`, `let_held_check_go` and `pair_held_check`. The last is piece 6's write, so piece 6 still needs no migration. It writes no payment and marks nothing paid. A line is read by whoever reads its bill. The bed `held-check` reads it back.
- **The count, built and on prod, v2.9348 ([fragment](../../docs/recent-features/v2.9348.md), [the migration's page](../../docs/migrations/20261204141600_held_check_count.md)).** A held check is counted from a trigger on `mercury_transactions`, from a trigger as a hold is saved, and once a day by `count_held_checks`. A check that comes back ends its hold, and one the bank could not read goes back in the drawer. A line that no longer fits is left held with its reason, so nothing is counted twice. `count_held_check_now` is *Count it now…* for the three. Taunya armed it on 2026-12-04, and it was pushed and read back the same hour. Its bed is the one *How to verify* asks for, as the second scenario of `held-check`.
- **Accounts Receivable's half of *One check is counted twice*, built and on prod since 2026-12-05, v2.9351 ([fragment](../../docs/recent-features/v2.9351.md), [the migration's page](../../docs/migrations/20261204171800_held_check_accounts_receivable.md)).** A deposit under a live hold leaves Accounts Receivable's list and its count and shows with the hidden ones. Its apply refuses a held deposit, and it and the bill's own payment press take what a hold keeps for a bill out of what is open, in words that name the check. It replaces four functions a payment reads, so it is Taunya's to arm. It must ship before a screen can make a hold.
- **The kernel `heldCheck.ts` and the screens, built, v2.9350 ([fragment](../../docs/recent-features/v2.9350.md)).** The held checks' line of Needs you and the **Checks** card inside Money in, two doors to the same checks with what a check fits and **Hold it for these N bills**, the hold with its lines and three totals, **Let it go…**, the lines for a check that cleared, is late, could not be read or came back, and Payoffs' line on a lien whose bills a check is held for. Armed on 2026-12-05 on the person's word, after the count and Accounts Receivable's half were on prod. The bank's name for a check is rarely the customer's (7 of the last 94 check deposits, read 2026-12-04), so the amount finds the bills and the name only breaks a tie. The person picked both doors on 2026-12-05 after a picture of each: the line inside Needs you, as the mock-up drew it, and the card mirrored inside Money in.

### How the count works

Rewritten 2026-11-29 for the bank's named day.

The office chose the bills when it made the hold, so the count needs no second choice and no press.
A check is counted when two things are true: the bank's row has posted, and the day the bank named has come.
The bank's row changes to posted through the webhook or the sync, and a trigger on `mercury_transactions` already opens a returned-check case on such a change.
That change is the first moment to try the count: a check the bank clears at once, or posts on or after its named day, is counted there.
The usual check posts a week before its day, and nothing changes at the bank on the day itself. So the same function also runs once a day and counts every held check whose row has posted and whose day has come.
The count writes one payment a held line, dated the later of the two days, which is the bank's named day unless the bank posted late, and tied to the deposit, as Accounts Receivable's own apply does.
By day paid then shows the check on that day, the owner's answer of 2026-11-25.
A row that fails between the two days ends the hold with nothing counted.
A line that no longer fits, because its bill changed or was paid another way, is left held with its reason, and the rest are counted.
A Stripe bill paid whole by check is a ledger row, and Stripe closes it seven days after that day, as today.
The daily run is piece 3's to choose a home for: the app already runs sweeps on a schedule, `close-held-stripe-marks` among them.

## The calls

**For the company's owner**

1. What does cleared mean? Answered 2026-11-24 by Diane: the bank's day. The bank does two things on two days. It posts a check within a day or three, and it names a later day, about a week out. A check has cleared when the bank posted it and the bank's day has come, as piece 1 is built. The answer set aside was the day the bank posts it, about a week sooner, with a caution for the days after.
2. Does the count need a press? Pick: no. The office chose the bills on day one. The bank's posting counts the check, and the Dashboard says it did. **Answered 2026-11-25:** *The bank's posting. No press.* Call 1 still names the day.
3. Every check, or only where a lien waits? Pick: every check. One rule is easier to keep than two. A leader keeps *Count it now* with a reason, for a cashier's check or a payer who is always good. **Answered 2026-11-25:** *Every check.*
4. Who may release before the bank clears it? Pick: a leader only, with a typed reason. As built in piece 1, anyone who can open the release tab may, with a typed reason. **Answered 2026-11-25, in the user's own words:** *"A leader, a controller, or a dev"*. That is neither of the two options the card offered, and it overturns the card's pick of a leader only. **Built 2026-11-27, v2.8735.** **The database's half, built 2026-11-27, v2.8742, its migration not pushed yet:** a trigger on `job_lien_filings` refuses an early release and a change to *The bank confirmed the funds* from anyone but those three, on the person's answer of that day, *yes to 1 and 2*. **Widened 2026-11-28, before any push:** the same trigger also refuses a release with money still open (`releasedUnpaidReason`) from anyone but the three, on the person's answer of that day to a pick of yes.
5. What does the payer's page say? Pick: *We have your check. It is clearing.* **Answered 2026-11-25:** *"We have your check. It is clearing."*
6. A payer whose check came back before. Pick: their next check still counts when the bank posts it. The release waits the six days after, unless a leader releases sooner with a reason. **Answered 2026-11-25:** *Six more days before a release, unless released with a reason.*

Calls 2 to 6 were answered on 2026-11-25 (UTC) in the managing session.
Each answer above is quoted from that session's record of the user's answers.

Two questions the answers left open. Both were answered on 2026-11-25 (UTC) in the managing session, later than calls 2 to 6, and each answer is quoted from that session's record of the user's answers:

- **Who presses the other early presses.** Call 4 names a leader, a controller or a dev for a release before the bank clears a check. The card gives *Count it now* (call 3) and the sooner release for a payer whose check came back (call 6) to a leader, and the answer to call 6 names nobody. Do those two go to the same three? The same is asked of **The bank confirmed the funds** on [#435](../lien-payoff/README.md).
  - **Answered 2026-11-25.** Asked *Do Count it now, the sooner release for a payer whose check came back, and The bank confirmed the funds go to a leader, a controller or a dev, as the early release does?*, the answer was "Yes, the same three". So every early press on a held check is a leader's, a controller's or a dev's, with its typed reason. What it frees: pieces 3 and 4 no longer wait on it. Not built.
  - **Asked again on 2026-11-27, after the mend to piece 1 showed two gaps.** The row put to the person: *Whether the database also refuses an early lien release from anyone but the three roles, and whether Release it anyway is held to the same three.* The answer, typed to the managing session: "yes to 1 and 2". The second is built, v2.8740 ([fragment](../../docs/recent-features/v2.8740.md)): **Release it anyway…** with money still open is a leader's, a controller's or a dev's, as it is before a check clears. The first is the database lane's own migration and is not part of that PR.
- **Which of the bank's two days a counted check is shown on.** Call 1 counts a check on the bank's named day, about a week after the bank posts it. Call 1 of [#440](../one-day-of-money-two-screens.md) was answered the same day: *The day the bank posts it, the same rule as #437.* Once a check is counted, does By day paid show it on the day the bank posted it, where Money in shows the deposit, or on the named day? *How the count works* above dates the payment the day the bank posted, and was written before call 1 was answered.
  - **Answered 2026-11-25.** Asked *Once a check counts, which day does By day paid show it on?*, the answer was typed: "The day the bank names because sometimes checks clear instantly". Side by side with #440's call 1 as it was written earlier that day: *The day the bank posts it, the same rule as #437.* The two differ, the typed answer is the later one, and #440 is amended to it. A check the bank clears at once has one day, so the two agree there. What it frees: pieces 3 to 7 are redrawn on the bank's named day, as Next says, with By day paid on that day too. What it leaves open: the question was asked of By day paid alone. Money in shows a deposit on the day it posts, and nobody was asked whether that moves. #440's pieces 3 and 4 weigh it before one rule feeds both screens.

**The redraw's own call, 2026-11-29.**

- **Does a counted check still wear a badge on the Pipeline card?** **Answered 2026-11-29, 17:34 UTC, in the managing session:** asked on a sheet whose line 7 read *does a counted check still wear a badge on the Pipeline card?* with the pick *No badge*, the person answered "Yes, every pick". So a counted check wears no badge. The pick's reasons: The first draw counted a check the day the bank posted it and kept *Check clearing* on the card in Paid in Full for the six days a posted check came back in. With the count on the bank's day, those days pass while the check is still held, so the redraw draws no badge after the count. The choice set aside kept an amber badge for some days after it. It settles piece 7's badge: pieces 3 to 6 do not read it.

**Two answers about Accounts Receivable's window, 2026-11-25 (UTC) in the managing session.** This card is the newest that builds in that window, so two small things met by the walks of #76, which is retired, are held here. Asked *"Do all the picks on round 2, rows 1 to 22, stand?"*, the answer was "Yes, all picks", quoted from that session's record of the user's answers. The two rows read:

- *#437: Accounts Receivable's window opens with nothing picked.* The pick was yes. Today the window picks the first deposit by itself, and **Apply** is live with no press made. The mend is the client alone. Briefed, not built.
- *#76: after an Apply closes a case while the pane is on a deposit, the pane stays on the deposit.* The pick was to keep it so. The offer after an Apply moves the pane to the next case only when the pane is on the case it closes.
- Asked later the same day, *"Do all the picks on round 3, rows 1 to 11, stand?"*, the answer was "Yes, all picks", quoted from that session's record of the user's answers. The row read: *#437: a window closed and opened again on the same page keeps the row pressed before*, and the pick was to leave it. The same was answered in the builder's own chat: "Leave it".
- **Built as v2.8590 and seen on the live site, 2026-11-25, as the dev.** **To match** opens with *Select a bank transaction.*, **Apply** dead and no row lit, and the same after a change of filter. One row pressed fills the pane. Closed and opened again from the same page, the window keeps the row pressed before, as answered. Opened at its own address, closed and opened again, it holds nothing.

**The count's day, asked 2026-12-04 while building piece 3. Answered the same day.**

- **Which day counts a held check, now that a check's wait has its own rule?** *How the count works* counts a check when the bank has posted it and the bank's named day has come, and call 1's second answer dates it on the day the bank names, "because sometimes checks clear instantly". Since then #477's call 3 (the card is retired; its folder is in git history) was answered on 2026-12-02: a deposited check's wait ends seven days from the day the bank shows the deposit, or on the bank's own day when that is later (`checkWaitEndsYmd`). The two agree for the usual check, which the bank names about a week out. They differ when the bank names a day under seven days out, and a check the bank clears at once is the plainest case: this card counts it that day, and #477's rule holds a release on it for seven. Pick: the count keeps this card's rule, the bank's two facts, and a release on a counted check still waits out #477's seven days, so a check can read counted and its release not yet offered. The choice set aside counts a check only when #477's wait ends, which is one rule for both and never counts a check at once. Answered by Taunya on 2026-12-04, asked whether to arm the count as built or to change the day first: "arm it as built". The count on prod (v2.9348) keeps the pick, in one small function, `_held_check_count_day`, so the other answer stays a short change.

**For the office**

1. Where should the line appear first? Pick: Needs you on the Dashboard, and on the deposit's row in Money in.
2. What if a check fits two sets of bills? Pick: the line names both and opens the hold with nothing placed.
3. Who is told when it clears? Pick: every office seat, with the liens to release in the same line.

**For counsel** (questions only)

1. The release is due ten days after a written request. What if the bank has not posted the check by then?
2. May the release wait a further week after the bank posts, for a payer whose check has come back before?
3. May the payer be told in writing that the release follows once the check clears?

## Where it plugs in

- The bank's row: `mercury_transactions`, `supabase/functions/_shared/mercuryTransaction.ts`, the failed rule in `supabase/functions/_shared/bankReturnedDeposits.ts`.
- Clearing today: `src/lib/jobs/checkClearing.ts`, `src/lib/jobs/heldStripeMark.ts`, `supabase/functions/close-held-stripe-marks/index.ts`.
- The Dashboard: `src/lib/dashboardNeedsYou.ts`, `src/lib/moneyInWeek.ts`, `src/lib/moneyInWeekLoad.ts`, `src/components/DashboardMoneyInStrip.tsx`.
- Accounts Receivable: `src/components/jobs/BankPaymentsModal.tsx`, `apply_mercury_bank_payment_allocations`.
- The bill's own press: `src/components/jobs/BilledPaymentConfirmationModal.tsx`, `mark_invoice_paid`.
- Chasing and the pages: `src/lib/jobs/paymentChase.ts`, `supabase/functions/customer-portal/index.ts`, `supabase/functions/_shared/payLink.ts`, `supabase/functions/_shared/subPortalCustomerPaid.ts`.
- Bills sent: `src/lib/billing/billsPaid.ts`.
- The Pipeline card's dates: `src/lib/jobs/billedDatesLedger.ts`.
- The Lien desk's Payoffs, release tab and check pane: [#435](../lien-payoff/README.md).

## How to verify

Every walk runs on ZZ test jobs.
A made-up pending bank row is played into the page for the Dashboard line and the hold, as the returned-check walks did.
The count is proved in a database bed: a held check with three lines, the bank row set to posted with its named day still ahead and nothing read back as counted, then the day come and three payments read back dated that day, one line changed first and read back as left held.
Then a row that fails after posting and before its day, read back as a hold ended with no payment made.
