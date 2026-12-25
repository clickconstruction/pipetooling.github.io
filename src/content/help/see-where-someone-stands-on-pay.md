---
title: see where someone stands and print a pay ledger
category: Office
roles: dev, master_technician, assistant, controller
keywords: payments made, payments list, sort payments, pay run payments, payment method, how it was sent, cash app, mercury, apple pay, offsets, balance, settle up, backcharge, damage, credit, ledger, pay ledger, print ledger, pay statement, start day, counting from, payments, unpaid, unreported, jobs worked, share
---

**People → Offsets** opens with the **Settle up** table. The table has one row per person, with the whole pay picture priced into columns.

A person with nothing to show has no row. That means no pay report, no charge, no credit and no counted hours.

The columns are these:

- **Unpaid reports** is what's still owed on pay reports. A report owes its net pay. Net pay is its gross, the pay before anything comes off, less its Less lines plus its Additional lines. Recorded payments come off that.
- **No report yet** is weeks of approved hours that never became a pay report. Those weeks are priced at the person's hourly wage, like *3 wk · 79.16 h · ~$1,187*.
- **Credits** and **Charges** are pending offsets, split by direction. An offset is an amount added to pay or taken off it.
- **Settle up** is the answer. Settle up totals everything above into one figure, with charges taken off: {{chip:green|pay $1,499.82}} or {{chip:red|owes $3,082.49}}.

Charges, credits and reports are **all-time**, so an old charge can't hide behind a date filter. Hours can have a start day, which the next section covers. Rows needing the most attention sort first. Settled people sink to the bottom. A `*` means the person has unreported hours but no wage on file. So those hours aren't priced in. Archived people fold into a collapsed **Archived users** section below the table. Archived people are out of the way, but their balances don't vanish. The raw offset entry list lives under a collapsed **All offset entries** toggle at the bottom. The list has every backcharge, damage and credit, with its edit, apply and delete actions. Searching opens it automatically.

On a phone each person is a row of their own. The name and the settle-up figure come first. The other figures stand under them, and a figure with nothing in it is left out. You tap a row for the person's ledger.

## The day pay is counted from

Above the table one line says where the count begins.

:::example The line above Settle up
Counting pay from {{chip:blue|Apr 1, 2026}}. Hours before that are not counted.
:::

The firm began counting pay on one day. Hours worked before that day were paid outside the app. So they are not owed, and Settle up leaves them out of **No report yet**.

A dev or the controller presses the date. The date turns into its own field with **Keep** and **Cancel**. A line under the field says what the change would do. It names the people, the weeks and the dollars it brings back or sets aside. You read that line, then press **Keep**.

Everyone else reads the date as plain bold.

Under the table a grey line says what the day set aside.

:::example The grey line under the table
Before Apr 1, 2026: 3 people, 11 weeks, 402.6 h. Not counted.
:::

A person's own ledger has the same line for that person alone.

The day sets aside hours only. A loan, a charge or a payment dated before the day still counts.

With no day set, the line reads *the first hour on file*. Then every hour on no pay report is counted as owed.

**Payroll → Balances** says the day in the line at its top. You press the day there to come to this tab.

## The person ledger

You click any row. The ledger leads with the equation in plain words:

:::example The settle-up banner
Unpaid reports $620.06 + unreported ~$2,914.95 + credits $0.00 − charges $6,617.50 = **Tobias owes the company $3,082.49**
:::

Below it, **Needs action** lists every open item with its verb:

- {{chip:yellow|Unpaid}} reports → {{button:outline|Record payment}}, which jumps to Payroll.
- {{chip:red|No report}} weeks → {{button:outline|Draft reports}}
- {{chip:red|Charge}} offsets → {{button:outline|Apply to report}}, which opens the apply dialog.
- {{chip:green|Credit}} offsets are counted toward the next payment automatically.

**History** folds away until you want it. History has one block per week. Each block shows the report, each recorded payment with its date and memo, and any offsets from that week. So a report and its companion weekly credit read as one story with one status. The status is {{chip:green|paid}} or {{chip:yellow|$840.00 still owed}}. **Jobs worked** folds too. Jobs worked shows hours and billing credit per job, with its own date range. The billing credit is attributed the same way as on Crew P&L. On a phone each job's name takes the whole line. Its hours and its billing credit stand under the name.

## See every payment made

The Payroll tab's **Payments** pill sits beside *Pay run* and *Balances*. Payments lists one row per payment made, across everyone. The totals for the dates you picked stand beside the pills. The columns are {{chip:gray|Paid on}}, Person, *Period (w#)*, Amount, **Method**, Memo, and who recorded it and when. Each row has a **Stub** link to the pay report it paid.

Every column header sorts. You click it again to flip the order. The arrow says which way. The choice is remembered on your device.

The window chips set how far back the list reads. The chips are {{chip:blue|90 d}} by default, {{chip:gray|30 d}}, {{chip:gray|This year}} and {{chip:gray|All}}. The name box also matches memo text, so a Cash App transfer id finds its row. The total under the table is what is showing.

**Method** is how the money went out: {{chip:green|Cash App}}, {{chip:green|Mercury}}, {{chip:green|Apple Pay}}, {{chip:green|Client direct}} or {{chip:green|Other}}. The method is the pick made on **Record payment** when the payment was recorded. A second row of chips filters to one method, with the count each would keep. The second row can also filter to **No method**.

Some payments were recorded before methods were kept. Such a payment wears a dashed chip when its memo's first words say the method, like *Cash App #D-…* or *Mercury*. The payment wears nothing when its memo does not say the method. The memo is still there to read.

Beside the window chips, ***Flat · By week paid · By person*** choose the layout. *By week paid* opens a tinted band for every company week the money went out. A week runs Sunday to Saturday and is labelled like a pay period: *9/13–19 w38 · 3 payments · $491.55 · 3 people*. *By person* opens one band per person, with their payments and the weeks they were paid in. Inside a band, the rows keep the sort you chose. The layout is remembered on your device.

On a phone each payment is a row with the person and the amount first. Pick boxes at the top set the dates, the grouping, the method and the order. **View the report** opens the pay report the payment went to.

A phone row also says what a desk keeps for a resting mouse. The transfer id stands beside the method. *read from the memo* marks a method that the memo gave. A payment that carries a time of day shows it after the day.

Under **All offset entries**, a credit has a grey **Apply**. On a phone a line under it says why.

Nothing is recorded on this view. Record payment stays on the Pay run row and on Balances. One send can pay more than one week. Then each row's memo ends *· 1 of 2 from $1,067.23*. The ending shows the row's part and the whole send. So a $600.06 row is never mistaken for the whole payment.

## Printing a pay ledger

{{button:outline|Print ledger…}} opens one person's pay ledger as a paper. The button is at the top of the person ledger. The same button is on **Payroll → Balances**, under the person's weeks.

The ledger lists every pay report in the dates you pick. Each week shows what was earned, with the hours and the rate. Under it sits every Additional line and every Less line on that week. Then comes each payment, with its day and how it was sent. The last line says what is left on the week.

A week with no payment is still on the paper. So a week that a Less line closed shows that line.

A box at the end adds it up. It shows earned, taken out, paid and still owed.

A back-charge, a damage or a credit can be on file before any pay report takes it. The ledger shows it too. The line stands where its date falls among the weeks. It carries the kind, the date, the amount and the words written on it.

A charge like that is marked *Not yet taken from pay*. A credit is marked *Not yet paid*. A charge already taken from a week is that week's Less line, so the paper shows it once.

The box then goes on. It adds one line for each kind and ends on the **Balance**. The balance is what the weeks owe with every open charge and credit counted.

An open charge can be dated before the ledger's first date. The paper brings it in at the top as *Brought forward*.

:::example A damage that no pay report has taken yet
{{chip:red|Damage · Jul 8}} −$120.10. Under it: the words written on the charge, then *Not yet taken from pay*.
:::

:::example The dates at the top of the window
From {{chip:blue|Apr 1, 2026}} to {{chip:blue|Nov 30, 2026}}. Every pay report in those dates is on the paper.
:::

You press a date to change it. The first date cannot go before the day pay is counted from. The last date cannot go past today.

The foot of the paper names any hours not yet on a pay report. Those hours are not in the totals.

The ledger shows the person's own pay only. It never shows company revenue. A payment's memo is the office's note, so the paper leaves it off. So the ledger is safe to hand to the person. You press **Print**, then print or save as PDF.

At a desk, **Print** opens the paper in a tab of its own. On a phone, the paper opens in a window of the app and the print sheet comes up. A desk whose browser blocks the new tab gets that same window. Its own {{button:blue|Print}} prints a second copy.

The ledger took the place of the Pay statement. The Pay statement listed payments, so it left out a week that had none.
