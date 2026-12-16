---
title: start a change order from Bids
category: Office
roles: dev, master_technician, assistant, controller, estimator
keywords: change order, CO, bids change order tab, list of change orders, needs you, waiting on the customer, finish and send, remind, put on job, write it again, keep writing, new change order, status, steps, path, send for signature, confirm sheet, create draft, net change to contract, impact on cost, cost lines, add a cost line, to be priced, not yet priced, contract summary, revised contract price, days added or removed, revised completion date, change order number, terms, signature block, clear the form, copy to clipboard, google docs, paper copy, GC, signature
---
The change order form on Bids makes a paper copy, or a tracked change order the GC signs online. A bid that already has change orders lists them above the form. You press Send for signature and confirm, and the draft joins that list.

## The change orders already on the bid

Pick a bid on the **Change Order** tab. A bid with change orders opens on a list of them. The form waits behind {{button:outline|+ New change order}}. A bid with none opens on the form, as it always did.

The top of the list adds up the contract.

- **Contract** is the price on the bid.
- **Signed change orders** is what the customer already signed.
- **Now** is the two added together.
- **Waiting on the customer** is what is sent and not signed yet.

The rows sit under three headings. **Needs you** comes first. **Waiting on the customer** comes next. **Done** is folded, and a press opens it.

Each row shows five small bars. They are the five steps: written, sent, signed, on the job and billed. Green is done. Amber is your move. Blue is the customer's move. Red means it stopped.

Each row has one press, and it is the next step.

- {{button:blue|Finish and send}} opens a draft in Estimates. You send it from there.
- {{button:outline|Remind}} emails the customer the same letter and the same link again.
- {{button:blue|Put on job JP2231}} puts a signed change order on the bid's job. A window first says what the job price moves by. A bid with no job, or with several, shows **Put on job**. That press opens the change order's page.
- {{button:blue|Bill it}} opens the job on its **Bill** tab. Only the lines that still need a bill are ticked.
- {{button:blue|Open bill 3}} opens a bill the change order is on. The row shows it while nobody has sent that bill.
- {{button:outline|Write it again}} puts the words of a declined change order back in the form. You price it again.
- {{button:blue|Keep writing}} opens a form you started on this device.

A change order stays under **Needs you** while any line still needs a bill. Once every line is on a sent bill, it reads *Billed* and moves to **Done**.

Press the name on a row to open that change order in Estimates. Its page names the bid, the job and the site under **This contract**.

:::example One row
**CO 3** Reroute the main at the footing · **Sent** Dec 1 · waiting 7 days · **+$11,875.00** · {{button:outline|Remind}}
:::

## See every step of one change order

Press the bars on a row. A window lists the steps, each with its day and its person. The steps ahead say in grey what each will do. The step the change order stands on carries the press from its row.

The foot of the window has {{button:outline|Copy & open Google Doc}}. It copies the saved change order and opens the template, so you can make the final copy exact. The lines in the app stay the money of record.

The change order's page in Estimates has the same press, and a place to keep the finished Doc's link. See [the final copy in a Google Doc](/help/write-a-change-order#the-final-copy-in-a-google-doc).

The last step says where the money stands. It reads *not billed yet*, or it names the bill the lines are on.

An older change order may stop at *On the job*. Look on the Bill tab of the job.

If you see **Billing unavailable**, press {{button:outline|Retry billing}}. This checks the lines again. It does not send a bill.

On a phone the window is a sheet from the bottom.

## Starting from Bids

Working a commercial job through **Bids**? The `bids?tab=change-order` form works like always. You fill it out, then {{button:blue|Copy to clipboard}} or open the Google Docs template. The template is for GCs who want their own paper. A GC is the general contractor. But now there's also {{button:green|Send for signature →}}. That button opens a short confirm sheet before anything is created.

Each of the three buttons now says what it does with your work, right under it:

:::example What leaves a record
{{button:blue|Copy to clipboard}} — *Paper copy only. It leaves no record in the app.* · {{button:outline|Open in Google Docs}} — *Paper copy in Docs. It leaves no record in the app.* · {{button:green|Send for signature →}} — *Creates a tracked change order the GC signs online — the only one of the three that leaves a record.*
:::

And as you type in **Impact on Cost**, a line under the box reads the money back to you. The line reads **$2,450.00** *Reads as a net change of $2,450.00 — this becomes the draft's total and its one cost line when you send for signature.*

Your text may have several figures and no "Net …" line. Then the line says the confirm sheet will ask you for the number instead of guessing.

:::example The confirm sheet
**Create a change order draft in Estimates?** · the description, reason, schedule impact, response-by date and your cost text, as they'll land · **Net change to contract ($)** — prefilled when your cost text has one clear number or a "Net …" line; type it otherwise (credits negative, blank = $0 for schedule-only changes) · {{button:outline|Cancel}} creates nothing · {{button:green|Create draft →}}
:::

You confirm, and the draft is kept in Estimates, prefilled from the form and linked to the bid. You stay on the bid. The draft shows in the list with {{button:blue|Finish and send}}, which opens it. The net change lands as a **real cost line**, not $0 with the money hidden in a note. Your typed breakdown becomes the line's description. Above **Impact on cost** the draft shows *From the Bids form — Impact on Cost as typed:* with your exact text. So you don't have to scroll to the internal notes to remember the breakdown. You adjust the lines there if you want the breakdown itemized. Then you send it like any change order.

## Breaking the cost into lines

Press {{button:outline|Add a cost line}} under **Impact on Cost**. Each line takes an item, a quantity and a unit price. The amount works itself out beside the line. A blank quantity counts as one. A credit is a negative unit price, such as -390.

The lines add up to the net change, so you no longer type that number. The confirm sheet shows the sum and does not ask for it. Each priced line becomes its own cost line on the draft. The box under the lines is now for notes on cost.

:::example Cost lines
Hose bib, rear wall · 2 · 600.00 · **$1,200.00**

Credit for the deleted floor drain · 1 · -390.00 · **−$390.00**

**$810.00** *Net change from 2 lines. Each becomes its own cost line on the draft when you send for signature.*
:::

## An item nobody can price yet

Name the item and leave its price blank. The line reads *To be priced* and stays out of the net. The paper copy lists it under **Not yet priced**. The confirm sheet names every such item before you create the draft. The draft carries the list in its description of change, where the customer reads it.

## What the change does to the contract

The **Contract summary** sits under the cost. The summary shows four figures, and the app works out all four.

- **Original contract price** is the agreed price on the bid. A bid with no agreed price uses its bid value.
- **Earlier signed change orders** adds up the change orders the customer already signed on this bid.
- **This change order** is the net of your cost lines. With no lines, it is the one clear figure in your cost text.
- **Revised contract price** is the three added together.

The same four lines print in the paper copy. A bid with no price shows {{button:outline|Edit bid}} so you can add one.

## Days and the new finish date

Under **Impact on Schedule**, type the days in **Days added or removed**. A minus takes days off. A zero says the time does not change. Then pick the **Revised completion date**. Both print as their own lines above your notes on schedule.

## What the paper copy carries now

The document opens with its number, such as *Change Order No. 2*, and the day it is issued. The number counts every change order already written on the bid. The document closes with five standard terms and a place for each party to sign. The draft in Estimates takes the same terms. You can still edit them there before you send.

## Your typing is kept

The form is kept on this device as you type. Close the page and come back, and your work is still there. {{button:outline|Clear the form}} empties it. {{button:outline|Put it back}} undoes that press. Creating the draft clears the kept copy, because the work now lives in Estimates. Another phone or computer does not see it.

On a bid with a list, a form you started and closed shows as a row that reads *On this device*. {{button:blue|Keep writing}} opens it again.

## More on change orders

- [Write a change order and send it for signature](/help/write-a-change-order): the lines, the send and Apply to job.
