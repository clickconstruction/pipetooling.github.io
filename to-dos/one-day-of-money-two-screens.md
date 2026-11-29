---
name: "One day of money, two screens: Money in and By day paid from one rule"
number: 440
group: gated
status: found 2026-11-24 on the live test of Bills sent (#422) · the first shared piece, the bank deposits on no bill, built the same day in v2.8493, with a mend for old months in its own PR · piece 1 built 2026-11-28 (v2.8854): a test payment is out of Money in by the rule By day paid reads · piece 2 built 2026-11-29 (v2.8865) on the card's own pick for call 2: By day paid marks a payment whose check came back and leaves it out of the figure · calls 3 and 4 taken on the card's picks the same day, which build nothing · call 1 answered 2026-11-25 (UTC) in the managing session, first as the day the bank posts it, the same rule as #437, then amended by a later answer of the same day: By day paid shows a counted check on the day the bank names · calls 2 to 4 taken on the card's own picks in run 10, each of which can be changed later
summary: >
  The Dashboard's Money in bar and Bills sent's By day paid both answer what came in on a day, and
  they can still give two figures for one day. Each is right by its own rule, and neither says how
  it differs from the other. Since v2.8493 they share one rule for bank deposits, and By day paid
  names a deposit that is on no bill yet. Four differences are left: the day a check counts on, a
  payment whose check came back, test rows, and the day a week starts. The card lists each one and
  the call it needs, then proposes one rule for a day's money that both screens draw from.
next: Piece 3, a typed-in check's day, once #437's piece 3 is on main. Pieces 1 and 2 are built. Piece 4 follows piece 3.
size: L as a train of four (S · S · M · M)
blocker: Piece 3 waits on #437's piece 3. Calls 2 to 4 are picked on the default by the managing session, run 10.
ask: owner · look · Calls 2 to 4 were picked on the default by the managing session in run 10, on your word of 2026-11-29. Say so if one should go the other way.
opinion: pieces 1 and 2 are built; build piece 3 when #437's piece 3 lands, then piece 4
---

# One day of money, two screens (#440)

This card follows punch list #422, *Bills sent: who paid, when, and what came in each day*, which is being retired. Its record is in `docs/recent-features/` from v2.8333 on. The live test of that page on 2026-11-24 set one Monday beside the Dashboard's Money in bar. Money in showed seven payments and By day paid showed five. Both were right. Nothing on either screen said why.

## What each screen counts today

| | Money in (Dashboard) | By day paid (Bills sent) |
|---|---|---|
| Reads | payments, bank deposits, open bills, claims | the payment rows on jobs |
| Shows | this week and last week's leftovers | any month |
| A day's figure | what landed in the bank or in Stripe | what payments took off their bills |
| Week starts | Monday | Sunday |

## Where a day can still differ

| # | The case | Money in | By day paid | State |
|---|---|---|---|---|
| 0 | A bank deposit on no bill yet | Counts it the day it posts, *Landed · not applied yet* | Names it under the day, never adds it | Built, v2.8493. One rule, `src/lib/moneyInDeposits.ts` |
| 1 | A check typed in, not yet at the bank | *In the drawer*, on no day. It lands the day a deposit of the same amount posts | Counts it on the day the person named | Answered 2026-11-25: the day the bank names, which amends that day's first answer, the day the bank posts it. Not built. Call 1 |
| 2 | A payment whose check came back | Never counted as landed while the return case is open | Listed, marked *Came back*, and in no figure while the return case is open | Built, v2.8865. One list, `returnedPaymentIdsOfCases` |
| 3 | A payment on a test bill or a ZZ test job | Left out, by the same rule (`moneyInTestRows.ts`) | Left out (`billTestRows.ts`) | Built, v2.8854. One rule, `isBillsTestRow` |
| 4 | A Sunday payment | In the week that ends that day | In the week that starts that day | Left as it is, on call 3's pick. The guide says so |
| 5 | A payment matched to a deposit after it was typed in | On the day the deposit posted | On the day the payment row names | Not checked. The two days are the same when Accounts Receivable made the payment. Read the rows before building |

A Stripe payment, a bank transfer typed by hand and a credit in kind already agree.

## The four calls

1. **Which day does a check count on?** The day it was typed in, or the day the bank posts it. Diane's rule of 2026-11-24 for a held check (#437) is that a check counts when the bank posts it. If that rule holds here, By day paid moves a typed-in check to its deposit's day and shows it apart until then, as Money in's drawer does. **Answered 2026-11-25 (UTC) in the managing session:** *The day the bank posts it, the same rule as #437.* That is quoted from that session's record of the user's answers. One question was left open by it: #437's rule has had two days since its own call 1, the day the bank posts a check and the later day the bank names, on which the check is counted. Once a check is counted, does By day paid show it on the day the bank posted it, where Money in shows the deposit, or on the named day? The same question is on [#437](./held-check/README.md). **Answered later on 2026-11-25 (UTC) in the managing session, and it amends the answer above.** Asked *Once a check counts, which day does By day paid show it on?*, the answer was typed, quoted from that session's record of the user's answers: "The day the bank names because sometimes checks clear instantly". The two answers side by side: the first, *The day the bank posts it, the same rule as #437*, and the later one, the day the bank names. They differ, and the later one stands: By day paid shows a counted check on the bank's named day, the day #437's call 1 counts it. A check the bank clears at once has one day, so the two agree there. Left open by it: the question was asked of By day paid alone, and Money in shows a deposit on the day it posts, so between the two days the screens can still differ. Pieces 3 and 4 weigh that before one rule feeds both.
2. **Does a payment whose check came back leave a day's figure?** Suggested: By day paid keeps the line, marks it *Came back*, and takes it out of the figure while the return case is open. **Picked on the default by the managing session, run 10, on the person's word of 2026-11-29, and built (v2.8865).**
3. **One day for the week to start?** Money in's week runs Monday to Sunday. By day paid's **This week** tile starts on Sunday. Suggested: leave both, since each matches the screen around it, and keep the sentence in the guide that says so. **Picked on the default by the managing session, run 10, on the person's word of 2026-11-29.** Nothing to build.
4. **Should Money in name what By day paid leaves out, the way By day paid now names deposits?** Suggested: no. Once the cases above are closed there is nothing left to name. **Picked on the default by the managing session, run 10, on the person's word of 2026-11-29.** Nothing to build.

## The pieces

| # | What | Size | Waits on |
|---|---|---|---|
| 1 | Test rows out of Money in, by the rule By day paid reads (`isBillsTestRow`). A kernel test that feeds both screens one test payment. **Built, v2.8854** | S | Nothing |
| 2 | A payment on an open return case is marked in By day paid and left out of its figure, by Money in's own list of such payments (`returnedPaymentIdsOfCases`). **Built, v2.8865** | S | Nothing. Call 2 was taken on its pick |
| 3 | A typed-in check's day. By day paid reads the match Money in makes (`matchMoneyInDeposits`) and places or holds the check by call 1 | M | #437's piece 3. The question under call 1 is answered |
| 4 | One pure rule for a day's money: every payment and deposit with the day it counts on and whether it is in the figure. Both screens draw from it, and one test holds their figures equal for a week | M | Pieces 1 to 3 |

## Is this the best we can do?

For the leader, yes: one day, one figure, on either screen. The cheaper end is to stop after pieces 1 and 2, once call 2 is answered, and say the rest in the guide, as the week's start is said today. That leaves call 1 open, and call 1 is the one a leader will meet, since a check is most of the money.

## What is known

- Piece 2 is built (v2.8865). By day paid reads the open return cases beside its payments. A payment a case still carries stays on its day, reads *Came back. The check was returned. Not added to the day.*, and is in no figure. A day that holds only such a payment is marked in the month. When the cases do not read, the foot of the month says so and no payment is marked. One test holds Money in's landed figure and By day paid's equal for such a day. It was not seen on the live site.
- Piece 1 is built (v2.8854). A payment on a test-mode bill or a ZZ test job leaves Money in's two lists of payments, so it is on no day and in no drawer. `src/lib/moneyInTestRows.test.ts` feeds both screens one Monday of four payments, three of them tests, and holds their figures equal. It was not seen on the live site: the thread that built it had no dev seat.
- Left alone by piece 1, on purpose: a bank deposit, a return case and an open bill in the pile. None is a payment typed onto a job. Whether a ZZ test job's open bill belongs in *Still expected* was not checked.
- The deposit rule is shared and tested. With it broken on purpose, both screens' suites fail.
- On the live site on 2026-11-24 the two screens agreed for the week once the deposits were counted: Money in's *Landed · not applied yet* chips and By day paid's lines named the same deposits.
- By day paid is to name only deposits Accounts Receivable lists, so a month from before that list's start date has no such line. That mend was in its own PR when this card was written.
