---
name: "Pay: a ledger you can print, and a start date you can set"
number: 467
group: close
status: asked 2026-12-01 by the owner, while reconciling a Cash App export · the four pay printables read the same day, two of them opened on a real person · the card and the mock-up written · his word the same day, *Yes, build it* · all three steps built the same day: the migration `20261201231000`, v2.9149 (the start day) and v2.9150 (the ledger)
summary: >
  The owner has to show a team member every payment and every amount earned. The app holds all of
  it and cannot print it. The Pay statement lists payments with hours, never the dollars earned, no
  totals, and it drops a week that has no payment. The Payroll ledger's statement is whole and only
  on a screen. And the firm started counting pay on one day, which the app does not know, so Settle
  up counts hours of all time and reads thousands too high for anyone who worked before that day.
  This card adds the day as one value a person presses in the sentence that uses it, and one
  printed ledger with two dates the office picks.
next: A live look on the deployed app, then the card is retired. The migration is pushed and the day is set (2026-04-01, read on prod 2026-12-02). The owner said on 2026-12-02 that the look's rows may be made on prod.
size: M as a train of three (S · M · M)
blocker: Nothing.
opinion: build — the numbers are already right on the screen, a paper that agrees with them is what is missing, and the start day is one fact the app should be told once
---

# Pay: a ledger you can print, and a start date you can set (#467)

## The ask, in the owner's words

2026-12-01, part way through a Cash App reconciliation:

> I will need to show her a ledger of every payment and every amount earned at a later date, make
> sure we're taking notes

Then, shown what the app reads for her:

> We only started counting from April 1st onward
>
> is there a tool in the app to be able to print these as we please?

And to the offer of a ledger and a start date:

> Just the ledger, I would like the April 1st start to be something a user can set in that portion
> of the app. How could i add that field tastefully?

His answer to the mock-up: *Yes, build it*.

## What the app holds today

Four things print or show one person's pay. None prints a whole ledger for dates the office picks.

| Tool | Where | Dates picked | What it lacks |
|---|---|---|---|
| Pay statement | People → Offsets → the person | No | Dollars earned, totals, a week with no payment, how each payment was sent |
| Pay report | Pay run → a week's row → Print | One week | It is one week |
| Hours statement | A person's desk, a job's Documents tab | Yes | One job at a time, a dev and the controller only |
| Ledger statement | People → Pay → Payroll → Ledger | No | It is on a screen only |

Read in the code and on the screen the same day:

- **The Pay statement is built from payments**, `buildPayStatementPayments` in
  `src/lib/people/personMoneyLedger.ts`. A report with no payment makes no section, so a week closed
  by a Less line alone is not on the paper, and neither is the line.
- **The ledger window files a Less line under the week of the charge's own date**, not the report
  it came off. A week then reads *paid* with no payment under it.
- **Settle up counts approved hours of all time**, `uncoveredApprovedWeeks`. A person with seven
  weeks of hours before the firm began counting read about $4,700 too high.
- **The app has no start day.** The only floor is the Cash App matcher's, the earliest report.

## The mock-up

[`mockup.html`](mockup.html), invented names and numbers.

1. **The start date, three ways.** In the sentence that uses it, a card in Settings, a From box.
2. **The pick, pressed.** At rest, with the field open, and for someone who cannot change it.
3. **The ledger on paper.** The two dates, the weeks, the totals and the foot.
4. **Is this the best we can do?**

## The pick

**One sentence, the date a value in place.**

> Counting pay from **Apr 1, 2026**. Hours before that are not counted.

- It stands at the top of Settle up (People → Offsets) and of the Payroll ledger.
- The date is a `ChangeableValue`: a press turns it into its own field with **Keep** and **Cancel**.
- While the field is open, one amber line says what the change does: the people, the weeks and
  the dollars it brings back or sets aside.
- One quiet line under the table says how many people, weeks and hours fall before the day, so
  nothing leaves the screen without a word.
- A dev and the controller change it. Everyone else with the page reads it as plain bold.

**One paper, the ledger.** **Print ledger…** on a person's line opens it.

- *Pay ledger for Dana Whitfield, from **Apr 1, 2026** to **Nov 30, 2026**.* Both dates are values in
  place. From cannot go earlier than the start day.
- A week at a time, oldest first: what was earned, each Less and Additional line under the week it
  sits on, each payment with its date and how it was sent, and what is left on the week.
- A totals box: earned, taken out, paid, still owed.
- A foot: hours not yet on a pay report, and the day pay is counted from.

## Is this the best we can do?

- **A Settings card lost.** The day would shape every amount owed from a screen nobody is reading.
- **A From and To filter on the screen lost.** A filter is each reader's own, so two people would
  read two amounts owed. The paper does take two dates, because a print is one chosen range and
  says so on its face.
- **A day for each person lost, for now.** The owner said the firm began counting on one day. A new
  hire's ledger starts at their first hours anyway.
- **The Pay statement goes.** Two papers that disagree are worse than one. The ledger takes its
  press.
- **Weeks, not a running column.** A bank prints a running balance. A person here is paid by the
  week, so *left on the week* answers *was that week paid?* and the totals box answers *what am I
  owed?*.
- **A Less line sits under the week it came off**, with the charge's own date in its words.

## The calls, each with a pick

1. **A charge dated before the start day still counts.** The owner said two loans from before the
   day count against what is owed. The day sets aside hours, never a charge or a payment.
2. **A dev and the controller may change the day.** A dev already writes every settings row; the
   migration grants the controller this one key.
3. **Each week shows the hours and the rate** it was earned at, as drawn.
4. **The ledger is a paper the office hands over.** A person opening their own in the app is left
   for a later card.

## Where it plugs in

- **The day:** `app_settings`, key `pay_counting_start`, `value_text` a `YYYY-MM-DD`. Every signed-in
  role reads the table already. No row, or an empty one, means count everything, as today.
- **The kernel:** `src/lib/people/payCountingStart.ts`, pure. It reads the setting's text, says
  whether a week counts, splits a person's unreported weeks into counted and set aside, and writes
  the sentences.
- **The readers:** `uncoveredApprovedWeeks`'s callers in `personMoneyLedger.ts` and
  `PersonMoneyLedgerModal.tsx`, and the Payroll ledger's unreported read.
- **The ledger:** `src/lib/people/payLedgerPaper.ts`, pure, over the same rows the Payroll ledger
  reads (`buildPersonLedger`'s inputs), and `src/lib/peopleDocuments/buildPayLedgerHtml.ts` for the
  page, in the pay report's print rule.
- **The press:** **Print ledger…** where **Pay statement** stands today in
  `PersonMoneyLedgerModal.tsx`, and on the Payroll ledger beside *Show as a statement*.

## The plan

| Step | What ships | Size |
|---|---|---|
| 1 | **Built**, migration `20261201231000`. The migration alone: the `pay_counting_start` row, empty, and a key-scoped UPDATE for a dev or the controller. An UPDATE and no INSERT, since the row exists from the migration. | S |
| 2 | **Built, v2.9149.** The start day: the kernel with its tests, the sentence on Settle up and the Payroll ledger, the line that says what a change does, the quiet line, the guide. On the Payroll ledger the date is plain bold, because that screen does not hold every person's hours and could not say what a change would do. | M |
| 3 | **Built, v2.9150.** The ledger: the kernel with its tests, the paper, **Print ledger…**, the Pay statement retired, the guide. The window has **Print** alone: the print window saves a PDF, so a second press for it was not drawn. | M |

## How to verify

- **Step 1:** `npm run check:migration-drift` after the push; a controller's UPDATE of another key
  is still refused.
- **Step 2:** with the day empty, Settle up reads as it does today. With a day set, a person with
  hours before it reads lower by exactly those weeks, and the quiet line counts them. A helper's
  account reads the date as plain bold.
- **Step 3:** print one person's ledger and add it by hand: earned less taken out less paid equals
  still owed, and equals the Payroll ledger's unpaid figure for the same range. A week closed by a
  Less line alone is on the paper.

## The live look, and the owner's word on it

Read on prod on 2026-12-02: the migration is applied and the day pay is counted from is set, 2026-04-01.

The look needs one made-up person with two days of hours, one pay report, one part payment and one Less line, so that a printed ledger can be added up by hand. While that person's report stands open, three real totals read higher for the office: the totals on Payroll → Balances, the open count on Pay run, and Settle up's board. A deleted pay report also keeps a copy for 90 days. So the look went to the owner as a question on 2026-12-02, with the pick not to make those rows on prod. The owner's answer, whole: *P1 yes it may be made, always test deeply*.

So the look is made on prod with a ZZ Test person, in one sitting, and every row is taken back in the same sitting. The printed ledger is proven without a print window: the Print ledger window draws the paper in a frame, and **Print** opens the same string, so the frame's `srcdoc` is the paper.

Read in the code the same day, and not tried: a person who has had hours typed for them cannot be deleted afterwards, only archived. That went to the owner too, with the pick to make the look on a ZZ Test person who already has typed hours on prod if one exists, and otherwise to make one and archive it. The owner's answer: *Yes, its pick*.

Read on prod the same day: such a person exists. `ZZ Test Hand` is live, has no login, has a made-up wage on file and already carries typed-hours log rows, so the look makes no new person.

What stays on prod after the look, with no press in the app to remove it: the typed-hours log rows the look adds to that person, and the 90-day copies of the pay report, its days, the payment, the Less line and the hours sessions.

One stop is known before the look: on prod the one who types a person's hours cannot approve them. If the look is refused there, it stops there, and no setting is changed to get past it.

## What this card leaves alone

- The Hours statement, which is one job's signed paper and stays as it is.
- The pay report's own print.
- A person reading their own ledger in the app.
- Reports for weeks before the start day. They are not made, and nothing is back-filled.
- Draft Payroll's Earlier weeks list, which still offers a week from before the start day.
