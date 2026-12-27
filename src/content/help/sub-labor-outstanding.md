---
title: see what I still owe each sub contractor
category: Billing & Money
roles: dev, master_technician, assistant, superintendent
keywords: sub labor, sub sheet ledger, outstanding, owed, contractor, backcharge, payment, due, pay run, ready, queued, payable after, friday, wrong job, move payment, remove payment, delete payment, undo, overpaid, paid up, paid in full, last payment, nothing owed
order: 31
---
Jobs → Subs → Pay shows who is owed what, and what you can pay right now. You press Pay beside a sub to pay their biggest ready sheet.

**Jobs → Subs → Pay** is the Sub Sheet Ledger. The ledger answers two questions: **who is owed what**, and **what happened on those sheets**.

The toolbar still shows one grand total, like {{chip:gray|Sub Labor Due: $47,050.00}}. The page reads the rest as a pay run, one round of paying subs. The page shows why each dollar isn't paid yet, and what you can pay right now.

## The four tiles

:::example The Friday question
| Owed to subs | Ready to pay now | Queued for Fri Sep 11 | Not payable yet |
| --- | --- | --- | --- |
| $47,050.00 · 5 subs · 7 sheets | $5,700.00 · 2 sheets | $1,000.00 · 1 sheet | $40,350.00 · $40,000.00 with no agreement · $350.00 waiting on customer |
:::

- **Owed to subs** is every sheet with money open. A sheet that names one teammate and no sub counts here too, owed to that teammate. When one does, the tile reads **Owed for sub labor** and counts people.
- **Ready to pay now** means the sheet is at *Post-inspection: Trigger draw*, with an agreement signed. Either every bill out on the job is paid, or the sheet's **payable-after** date has arrived. And there is no hold on it.
- **Queued** means a payable-after date is set and still ahead. The tile names the next pay-run day. The controller or a dev sets that day in **Settings → People & teams**, under *Sub portal · pay schedule*. When no day is set, the tile says so.
- **Not payable yet** means the sheet is still in work or at the inspection. Or the sheet is waiting on the customer with nothing promised, or on hold. Or the sheet has {{chip:red|No agreement}}, meaning work under way with nothing signed. The reasons are spelled out under the figure.

## Who's owed

There is one row per sub, biggest owed first, named for the subcontractor. Teammates on the same sheets read as *with Gideon, Nathaniel*. The small line under the name says when they were last paid, or *never paid*. Beside the owed figure, a bar shows where that money sits:

- **ready** is green
- **queued** is pale green
- **waiting on customer** is amber
- **still in work** is gray
- **on hold** is red
- **no agreement** is light gray

The line under the bar says the same in words.

- {{button:green|Pay $1,500.00}} appears when part of the money is ready. The button opens **Record payment** on the sub's biggest ready sheet, filled in. When more than one sheet is ready, the label says so. Then the button moves to the next one after you save.
- {{button:outline|Draft a work order…}} appears when everything owed is on a handshake, with nothing signed. The name wears a {{chip:yellow|No agreement}} chip. The pay rule is unchanged, so that money is still not payable.
- Otherwise the slot says why, like *Pays Fri Sep 11*, *Nothing payable yet* or *Payroll*.
- Click a sub's name to [open their row](#open-a-row). The 🌐 globe beside the name is their portal. The globe holds Copy link, **Preview as ‹sub›**, and the gear. The globe is the same as the one on People → Subs.

## Overpaid and paid up

Two short lists sit under **Who's owed**. The two lists hold the people who are paid up and the people who were paid too much. So nobody drops off Pay by being paid. An overpaid person can still be owed on another sheet, and then they are on both lists.

- **Overpaid** lists each person with a sheet paid past its total. The row reads *over by $400.00*.
- **Paid up** lists each person with nothing open and nothing over. The most lately paid comes first.

Each row shows what was paid to date. Each row also shows the day and the amount of the last payment. The row names how it went when every payment that day went the same way, like *by Zelle*. A day that reads *recorded Aug 3* is the day the payment was entered. That payment has no send date.

**Paid up** shows five people. Press **Show all** to list the rest. Click a name to [open the row](#open-a-row) on that person's paid sheets.

Search for a person who is paid up, and the page answers for that person. The page reads *Nothing is owed to Marek Dvorak.* and lists their row.

An amount over is not taken off what you owe on another sheet. When the extra payment was entered twice, or on the wrong sheet, [move it or take it off](/help/fix-a-payment-on-the-wrong-sheet).

## Open a row

Click a name and the row opens in place. It shows what makes up the figure, so you do not leave Pay to check it.

:::example What makes up $3,912.50
| Agreed | Paid | Back-charged | Still open |
| --- | --- | --- | --- |
| $6,112.50 | $2,200.00 | $0.00 | $3,912.50 |
:::

- The strip reads agreed, less paid, less back-charged, equals still open. A green tick says the sum matches the figure in the row.
- Under the strip are the jobs, and the sheets on each job. Click a sheet to see its lines, its payments and its back-charges.
- **Open** lists the sheets with money open. **Paid** lists the history. A person with nothing open starts on **Paid**.
- **Open the sheet ›** shows that sheet in the ledger below, with its row opened.
- **By date ›** opens that person on the Ledger view. **Statement of account…** makes the paper to hand them.
- **Close** shuts the row, and so does a second click on the name. One row is open at a time.

A row for a shared sheet or for crew pay has no arrow. Its name jumps to its sheets in the ledger instead.

In the ledger, **What we owe ›** beside a sub's name opens the same row.

## The ledger

Sheets sit **under their sub**, the readiest first. The order is ready, queued, waiting, on hold, at inspection, in work, no agreement, then payroll. Each group has its owed total and the same Pay button. The chips over the ledger filter it, with counts. {{chip:gray|All due}} is the old *Only show due*. Then come {{chip:gray|Ready now}}, {{chip:gray|Queued}}, {{chip:gray|Waiting on customer}}, {{chip:gray|No agreement}} and {{chip:gray|Crew pay}}. The chip that is on turns dark. {{chip:gray|Paid}} shows the history. Search narrows the tiles, the rows and the ledger together.

Each row keeps ***Agreed · Paid · Due*** and the rail. Beside the job, each row says its own day, like *sheet of Nov 13*. So two sheets on one job read apart. See [where the sheet stands](/help/record-sub-labor-on-a-job). Each row also gains **Pay when**. The Pay when chip shows the rule the sheet is under and the fact behind it:

:::example Pay when
| Chip | Means |
| --- | --- |
| {{chip:green|Ready}} · customer paid · 2 of 2 bills | pay it |
| {{chip:blue|Queued · 09/11}} · payable after 2026-09-11 | promised for the pay run |
| {{chip:yellow|Waiting on customer}} · bill 2 of 2 open | nothing promised yet — **set payable after…** turns it Queued |
| {{chip:gray|After inspection}} · sub has not said "done" | still being earned |
| {{chip:red|On hold}} · the reason for the hold | stopped until the hold comes off |
| {{chip:red|Not payable}} · nothing signed | get it in writing first — the button is right there |
| {{chip:purple|Payroll}} | a sheet with no name on it, owed to nobody |
:::

**set payable after…** on a waiting row is the same move the sheet story offers. Pick the date and press {{button:green|Queue}}. The row reads Queued, and so does the sub's portal. *change payable after…* on a queued row lets you move or clear it.

## Paying it down

The ⋯ on a row holds **Payment…** while money is due, **Back-charge…**, **Edit sheet**, **Print**, **Story…** and **Lien waiver…**. A sheet paid past its total adds **Keep the $… over as credit…**. On a sheet that is one person's, **Work statement…** takes the place of **Print**. **Work statement…** opens [the sub's papers](/help/make-a-statement-of-account-for-a-sub) on that sheet. Expanding a row shows Payment…, Back-charge…, **Edit**, Print and Lien waiver…. The expanded row also shows the sheet date, the invoice link, the line items and every payment and back-charge. The sheet date saves when it is finished. Pick it from the calendar, or type it and press Enter or leave the box. A date left half typed is not saved. The tiles and rows update the moment a payment or back-charge is saved.

**Payment…** opens the **Record payment** window. Its grey line shows the sheet's total, what is paid and what remains. **Amount paid** starts on what remains. Type less to record a part payment. The window says what stays due, and the sheet stays in the pay run until nothing is left.

An amount past what remains is one check that covers more than this sheet. See [pay a sub with one check across several sheets](/help/pay-a-sub-across-sheets-or-keep-a-credit).

**How it was sent** is a row of chips. They are {{chip:gray|Check}}, {{chip:gray|Zelle}}, {{chip:gray|Mercury}}, {{chip:gray|Cash App}}, {{chip:gray|Apple Pay}}, {{chip:gray|Cash}}, {{chip:gray|Client direct}} and {{chip:gray|Other}}. A check opens a box for its number. The method shows beside the payment in the Payments list. The sub does not see it on their portal.

**Memo for the sub** is the only text the sub reads on their portal. Tick **Hide this memo from the sub's portal** to keep a note for the office.

When you record a payment, the **Date sent** field lets you backdate it. The date can go back to the day the money actually went out. The field starts on today. The ledger's Payments list shows that date. You can fix it later with **Edit** on the payment row, inside **Edit sheet**.

The row shows when a sheet was paid without opening it. The dates sit under the **Paid** amount. One or two payments show each date. More payments show the count and the last date. A paid sheet's Pay when line reads *paid in full* with the date. A payment with no Date sent shows the day it was recorded, and says *recorded*.

## More on paying subs

- [Fix a payment on the wrong sheet](/help/fix-a-payment-on-the-wrong-sheet): move it, remove it, or undo a removal.
- [See every payment made to subs by date](/help/see-every-sub-payment-by-date): the Ledger beside Pay, to check against the bank.
- [Work the Subs tab on a phone](/help/work-the-subs-tab-on-a-phone): the Pay and Work views as rows.
