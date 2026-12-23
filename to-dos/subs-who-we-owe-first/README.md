---
name: "Jobs → Subs opens on who we owe: one row a person, paid-up people kept, an overpayment shown"
number: 518
group: ready
status: walked 2026-12-23 on the live app, nothing written; the tab as it is beside the recommended Pay list, drawn with made-up names; the owner said *Build it* the same day; steps 1 to 4 are built (v2.9865 to v2.9868) and step 5 is dropped on his word, *Keep it as is*; walked on the live app at v2.9868 the same day, read only, and every line of Verify held; left: his own look
summary: >
  The owner goes to Jobs → Subs to see how much we owe a person and found it hard to navigate. The
  tab opens on Work, which holds no balance. Pay lists the owed people twice, drops a person who is
  paid up and hides an overpayment. The best breakdown sits on People → Subs. The card makes Pay the
  front door with one row a person, owed first, paid-up people under them, an overpayment on a row
  of its own, and a row that opens in place into what makes up the figure.
next: The owner looks at Pay himself and says whether the card may close.
size: M as a train of four built (XS · S · M · S), the fifth dropped
blocker: None.
opinion: build — every step is a change of look and order on one tab; no pay rule and no stored row changes
---

# Jobs → Subs opens on who we owe (#518)

## The ask

The owner, 2026-12-23, after recording a sub's payments with help:

> I do not love how the subs tab between work, pay, and ledger all looks. Would you be able to look
> at that holistically and let me know where you think we could improve it? I found it hard to
> navigate and identify how much we owed someone, which is my primary function of going there.

He read the write-up and the mock-up and answered *Build it*.

## What the walk found

Walked on the live app on 2026-12-23, at desktop width, signed in as a dev. Nothing was written.

1. **The tab opens on Work.** Work is stages, windows and work orders. No person's balance is on it.
2. **Pay lists the owed people twice.** Once as the *Who's owed* strip with bars, then again as table groups, each with the same total and the same button. The total is also written twice, as a line and as a tile.
3. **A person who is paid up is gone.** A search for their name shows four tiles of $0.00 and the line *All contractors are paid up.* Their sheets are behind the **Paid** chip, with no total paid and no last payment.
4. **An overpayment is hidden.** A sheet paid past its total shows only on Ledger → **By sub**. Pay leaves the person out, and People → Subs calls them settled.
5. **Paperwork is louder than money.** A missing agreement draws a red hatched bar and makes **Draft a work order…** the row's main button. A paid sheet still reads *Paid · no agreement* in red.
6. **The breakdown is on another page.** People → Subs opens a row into agreed, less paid, less back-charged, equals still open. Pay's *What we owe ›* link goes there. For a teammate paid as sub labor that page has no row and points back to Pay.
7. **The cleanest list is buried.** Ledger → **By sub** → **All** is one row a person with *We owe today*. Ledger opens on this month's payments by date.
8. **Two sheets on one job read the same.** The Pay table shows the job and the address and not the sheet's own day.

## The design

`mockup.html` beside this file draws it: the tab as it is, the recommended Pay list with one row open, a search for a person who is paid up, the alternatives and why each lost.

## Picked on the default

He was given four questions and answered *Build it*, so each is built on the recommended pick. Each is easy to change afterwards.

1. **The tab opens on Pay for everyone who sees the control.** A role that sees Pay alone is unchanged.
2. **Paid-up people show under the owed ones**, a few at first with *Show all*.
3. **The three views keep their names.** Pay moves to the front of the control.
4. **A missing agreement keeps its pay rule.** It is drawn as a chip. What may be paid, and when, does not change.

## The train

Each PR is cut from fresh `main` and merges alone.

1. **Subs opens on Pay** (XS). The control reads Pay · Work · Ledger, and an address with no view opens Pay.
2. **Paid-up and overpaid people on Pay** (S). A kernel totals every person, owed or not. Pay gains *Overpaid* and *Paid up* under the owed list, and a search for a paid-up person answers with their own numbers.
3. **One row a person, opened in place** (M). The strip and the table groups become one list. A row opens into agreed, paid, back-charged and open, with the sheets and the payments, drawn by the panel People → Subs already has.
4. **The agreement chip and the sheet's day** (S). The hatched bar and the red *no agreement* words on a paid sheet become a chip. Every sheet row shows its own day.
5. **Ledger keeps its By sub list** (dropped, nothing to build). The step was to take the list away, since Pay is that list. He kept it as it is on 2026-12-23.

## Verify

On the live app, as the owner: open Jobs → Subs. It opens on Pay. Read what we owe each person down one column. Search a person who is paid up and read their total paid and last payment. Open a row and check that agreed, less paid, less back-charged equals the figure in the column.

## Where it stands

2026-12-23: card and mock-up written.

2026-12-23: step 1 is v2.9865 (PR #11494), the tab opening on Pay. Step 2 is v2.9866, the Overpaid and Paid up lists under Who's owed, with the last payment on each row. Step 3 is v2.9867: a name on Pay opens the row in place into agreed, paid, back-charged and open, with the sheets and payments, drawn by the People → Subs panel. Each owed row says when the person was last paid. Step 4 is v2.9868: a person owed on a handshake wears a *No agreement* chip, the bar's hatching and the blue button go quiet, a sheet paid in full with nothing signed reads green, and every sheet row says its own day.

Step 5 is dropped on his word, 2026-12-23: *Keep it as is*. The build found that Ledger → **By sub** is more than a second copy of the Pay list: it totals what was paid to each person in a period, which is the year's figure for a 1099, and a name there opens that person's statement. Pay says paid to date and no period. Taking the list away would lose both. He was asked whether to keep it as it is or to drop only its *We owe today* column, and he kept it whole.

2026-12-23, after the v2.9868 deploy: walked on the live app, read only, nothing written. Jobs → Subs opened on Pay. The Overpaid and Paid up lists, the *No agreement* chips and the sheets' days all drew. An owed row opened into agreed, paid, back-charged and still open, with the tick that the sum is the figure in the column, and opening rows made no requests. A search for a paid-up person answered *Nothing is owed to* them and showed their row with paid to date and the last payment.

Left out of step 3: the sheet ledger stays under the people list. The sheet's own tools live on its rows there (stage, payable after, Story, lien waiver), and the open row's **Open the sheet ›** leads to them. The ledger's group rows still repeat the total and the Pay button.
