---
title: see which bills went out and who got them
category: Billing & Money
roles: dev, master_technician, assistant, controller
keywords: bills sent, ledger, by day paid, money in, what came in, how much came in today, stripe payments, stripe by day, payout, deposit, month, who paid, who has paid, when was the bill paid, paid today, part paid, not paid, still out, days out, check number, card, stripe, how was the bill paid, handed over, mailed, by hand, say how it went, several bills at once, record how bills went, record it as sent, add a way, edit list, rename a way, take off, bring back, how the bill went, print, csv, spreadsheet, export, accountant, record, print the record, every send of one bill, proof, delivered, bounced, opened, did not arrive, paid, no send on record, never sent, housecall pro, text, pay link, sent, when was the bill sent, who got the bill, which address, resend, sent again, statement, proof, went out, emailed, invoice sent, did the bill go out
where: /bills-sent
---
Bills sent is one list of every bill that left the company. Each line says who got the bill and the minute it went.

You do nothing to fill it. A line appears when someone sends a bill from the app.

## Open the list

1. Open [Bills sent](/bills-sent).
2. Save the page as a bookmark so you can come back to it.

On a phone you can add the page to your home screen. The list opens to the newest day.

You can also reach it from the [Pipeline](/jobs?tab=stages). Find the **Billed Awaiting Payment** header. Press {{button:outline|Bills sent}} at the end of its row of buttons.

There is a third way in from [Documents](/documents?tab=sent). Press **Signatures**, then **Sent copies**. Press {{chip:green|Bills}}, then the **Bills sent** link.

## Put a button on your Dashboard

1. Turn on the pin bar. See [turn on the pin bar to pin pages](/help/pin-mode).
2. Open [Bills sent](/bills-sent).
3. Press {{button:outline|Pin}} in the pin bar at the bottom of the page.

A **Bills sent** button now sits in the pinned row on your Dashboard. One tap opens the list.

The owner and developers can pin the page for someone else. Press the small button beside **Pin** in the same footer. Pick the person, then press **Pin for**.

## On a phone

The list is the first thing on the screen. Each send is a card with three or four short rows.

- The first row has the time, how the bill went, who sent it and the amount.
- The next row names the job and the customer.
- The last rows hold the address, then whether the bill arrived.
- A bar across the foot of the card says who has paid.

Tap anywhere on a card to open that bill's record. The record has **Copy as sent** and **Print this record** as full buttons.

The chips sit in one row. Slide the row sideways to reach the rest.

The yellow box is one line on a phone. Tap the line, or the yellow tile above, to open the box.

**Print** and **Download CSV** are under the list.

## Read a line

Each line is one send. The line shows these facts.

- The time it went. All times are Central.
- The bill's number, the job and who the bill is for.
- The amount, with a stamp under it that says who has paid.
- The address it went to. A copy address follows the words *copy to*.
- How it went, and who pressed send.
- Whether the email arrived, at the right end of the line.

Press **Copy as sent** to open the email as the customer read it. The bill is attached to that copy.

Press the green job name to open the job.

## Did the email arrive

An email line says what the mail service last reported.

- *Delivered* and a time means their mail server took the email.
- *Opened* and a time means someone opened the email after it was delivered.
- *Bounced. It did not arrive.* means their mail server refused the email. The line has a red border.
- *Sent. Their mail server has not answered yet.* means the answer is still to come.
- *Sent. No answer from their mail server in 3 days.* means no answer came. On an open bill the line adds *Check the address.*

Delivered does not mean someone read the email. Opened is the stronger word.

Opened is still a guess. Some mail apps open an email by themselves, so a line can read *Opened* seconds after the send. Other mail apps hide an open, so a line can stay at *Delivered* after someone read it. An email sent before November 24, 2026 never reads *Opened*.

A red tile at the top reads **Did not arrive** with a count. The tile shows only when a send did not arrive.

The tile counts sends that did not arrive on a bill that is still open.

Press {{chip:gray|Did not arrive}} to see only those sends. Fix the address on the bill and send the bill again.

The chip may show no sends. The list then reads *Nothing waiting on a resend.* No send on an open bill bounced.

Green on this page means money. The word about the email is plain, and a bounce is red.

## See who has paid

Each bill's line has a stamp under the amount. The stamp says where the bill stands.

- {{chip:green|✓ Paid Fri, Nov 20}} means the bill is paid. The day is the day the money came.
- {{chip:yellow|Part paid}} and an amount means some money came. The amount is what was paid so far. The bill is still open.
- *Not paid* in a dashed box means no money has come.

Small words under the stamp say how the bill was paid.

- *Card · Stripe* is a payment the customer made through the pay link.
- *Bank debit · Stripe* is a payment the customer made through the pay link from a bank account.
- *Check 4417 · bank deposit* is a check the office matched to a deposit at the bank.
- *Cash · typed by hand* is a payment someone typed in.

A check shows its number when the payment holds one. A check with no number reads *Check · bank deposit*.

The small words also say how long the money took. Those words read like *in 6 days*.

A bill paid before its first send on record reads *before the first send on record*.

A paid bill with no payment day on record reads *day not on record*.

A bill paid today through the pay link shows the time the customer paid.

A bill that is not paid says how long it has been out. The words read like *3 days out*. The days are counted from the first send of the bill.

A part-paid bill says what is still out. A bill reads paid once its payments leave nothing out.

Every send of one bill carries the same stamp. A statement has no stamp, because a statement is not one bill.

A tile at the top reads **Not paid**. The tile counts every bill that is not paid in full, sent or not. A part-paid bill counts for what is left of it.

The tile has two parts under its figure. **Sent** counts the bills on the list. **No send on record** counts the open bills in the yellow box.

Press **Sent** to see only the sent bills that are not paid. Press **No send on record** to see the yellow box alone. Press {{chip:gray|All}} to see every send again.

The tile also says how old the oldest bill is. The words read like *Oldest is 62 days out*. A sent bill is counted from its first send.

A bill with no send has no first send. That bill is counted from the day it was billed. The words then read like *Oldest was billed 62 days ago*.

A bill with no amount on record is counted. That bill adds nothing to the amount, and the tile says how many such bills there are.

## A bill sent more than once

Every send is its own line. A second send reads *Email, sent again*.

A second send also says which send it is and the day of the first one. The words read like *2nd send. First sent Tue, Nov 3.*

A line may have no amount. A paper that is not one job's bill has none.

A pay application, a certified bill and a reminder to a general contractor are such papers. A text whose pay link names no bill is another.

A line whose bill is gone says so. The line reads *This bill is no longer on the job.* The bill was taken back or replaced after it went.

## See every send of one bill

Press the bill's name on a line. The name is underlined.

The bill's record opens. The record lists every send of that bill, newest first.

Each send shows the day and time, who sent it, who it went to and whether it arrived. Press **Copy as sent** on a send to open that email.

A green box above the sends lists each payment on the bill. A payment shows its day, how it was made and its amount.

Press {{button:outline|Print this record}} to print the record as one page. The page is for your file or for counsel.

The address of the record is a link you can save or paste. Press **← All bills sent** to go back to the list.

## Read a day

The days run newest first. Each day has a band with a count and a total.

The total counts each bill once, on the day it first went. A resend is listed and not added again.

A second line on the band says what has come back. The line reads like *1 of 3 paid · $6,820.00 still out*.

That second line counts the same bills as the total above it.

Two tiles at the top give the same count for today and for this week. The week starts on Sunday.

## A test bill

A test bill is one made to try the app. Its job or its customer has a name that starts with ZZ.

A bill made in Stripe's test mode is a test bill too.

The send stays on the list. The line reads *A test bill. It is in no total.*

No copy of a test send is kept. Voiding the test bill takes its line off the list.

A test bill has no stamp. It is in no day's total, no tile and neither payment chip.

The second view, By day paid, leaves a test payment out.

The Dashboard's **Money in** leaves a test payment out too.

A test bill with no send is not in the yellow box.

A developer who shows ZZ test jobs on the Pipeline sees those bills in a box of their own. That box has **Say how it went…** on each row.

## Statements and other papers

A statement to a general contractor is one line, marked {{chip:yellow|Statement}}. The line shows the statement's total and how many jobs the statement lists.

A statement lists bills that already went. A statement's total is never added to the day.

A printed pay sheet reads *Printed*. The app cannot know who was handed the paper, and the line says so.

A pay application saved as a file reads *Saved as a file*. The app cannot know where the file went.

## Find one bill

Type in the box at the top. You can type a job, a customer, an address or a bill number.

Press a chip to see one kind of send. The chips are {{chip:gray|Email}}, {{chip:gray|Text}}, {{chip:gray|Printed}}, {{chip:gray|Statement}}, {{chip:gray|Housecall Pro}} and {{chip:gray|Recorded by hand}}. Press {{chip:gray|All}} to see every send again.

Press {{chip:gray|Not paid}} to see the bills that are still open. Press {{chip:gray|Paid}} to see the bills that are paid.

## Print the list or save it as a spreadsheet

Narrow the list first if you want only part of it. Use the search box or a chip.

Press {{button:outline|Print}} to print what the list shows. The page keeps the days, the totals and each line's words.

Press {{button:outline|Download CSV}} to save what the list shows as a spreadsheet file. Each send is one row.

The file's name says the chip it was saved under. A file saved under **Not paid** ends in *not-paid*.

The file has a column that says whether a row is in its day's total. Add only those rows to get the same totals as the screen.

The file also says who has paid. Four columns hold the paid day, the way, what is still out and the days the money took.

The bills with no send on record come along in both. Those bills are last in the file and first on the printed page.

The printed page says what **Not paid** counts under its heading. That figure is the whole of it, whatever you narrowed the list to.

## Bills with no send on record

A yellow box sits above the days when a bill was made and never sent from the app. The box reads like *3 bills are billed with no send on record*.

Each row names the job, the customer and the amount. The row also says when the bill was made and that the bill is not paid.

A bill with some money on it reads *Part paid* and says what is still out. A bill its payments cover sits with the paid bills.

The app cannot see a bill handed over on site. The app cannot see a bill sent from a person's own mailbox either. Ask the office how a bill in the box went out.

Press **Show all** to see every open bill in the box. Press **Show them** to see the bills that were paid with no send.

Press {{chip:yellow|No send on record}} to see the box alone. The **Not paid** tile at the top counts the open bills in the box as its second part.

## Say how a bill went

Do this when you know how a bill in the yellow box went out.

1. Press **Say how it went…** on the bill's row.
2. Press the chip that says how the bill went. The pressed chip turns dark.
3. Type who the bill went to. Add an address if you have one.
4. Check the day the bill went. The form offers the day the bill was made.
5. Press **Today** under the date if the bill went today. You can also pick any earlier day.
6. Read the line above the button. The line starts with *The record will read:* and says the whole record.
7. Press {{button:blue|Record how it went}}.

The bill leaves the yellow box. The bill now has a line on the day you picked.

The line says *Recorded by hand*, with your name and the day you recorded it. The line has no copy, because the app sent nothing.

A record made by hand cannot be changed once saved. Read the line above the button before you press.

Only the developer can delete a record made by hand. It must be a record of a test bill.

No chip may fit how the bill went. Then add a way to the list. See [Change the list of ways](#change-the-list-of-ways).

## Say how several bills went at once

One customer may have more than one bill in the yellow box. The form then lists that customer's other bills.

1. Press **Say how it went…** on one of the bills.
2. Fill in the form for that bill.
3. Tick each other bill that went the same way, to the same person, on the same day.
4. Read the line above the button. The line now starts with *Each record will read:*.
5. Read the blue button. The button counts the bills, like {{button:blue|Record how 3 bills went}}.
6. Press the blue button.

Each bill gets its own record. Every record says the same way, the same person and the same day.

A bill may be refused while the others save. The refused bill stays in the yellow box. The row of that bill says the reason in red.

## Change the list of ways

The chips under *How the bill went* are a list your office keeps. Everyone who opens Bills sent picks from the same list.

To add a way:

1. Press **＋ Add a way**.
2. Type the new way in a few words.
3. Press {{button:blue|Add to the list}}.

The new way shows as a chip. The app picks the new chip for you.

To change the list, press **Edit list**. A window opens with every way on the list.

- Press **Rename** to change the words of a way. Then press {{button:blue|Save the name}}.
- Press ▲ or ▼ to move a way up or down.
- Press **Take off** to take a way off the form.
- Press **Show** beside *Taken off* to see the ways taken off. Press **Bring back** to return one.

Each change saves when you press it. Press {{button:blue|Done}} to close the window.

A bill already recorded keeps the words it was recorded with. A new name changes the chip and no older line.

The list holds 12 ways at most. The list always keeps one way.

A way taken off stays in the window under *Taken off*. Only the developer can delete one. It must be a test way that no bill was recorded with.

Every way counts under the **Recorded by hand** chip, whatever its words.

You may see no **＋ Add a way** chip. Then the list did not load. Open the page again.

## Sends that kept no copy

Some lines have no **Copy as sent**. Each one says what the app does not have.

- An email sent before Oct 5, 2026 shows its time. The line reads *The address was not kept.*
- A bill entered from Housecall Pro shows *Day only*. The app has the day, with no address, no sender and no copy.
- A text with the pay link shows the phone number and who sent the text. The line says *Delivered* when the text arrived.

## See what came in on a day

Bills sent has a second view. The second view lists money by the day it came.

1. Open [Bills sent](/bills-sent).
2. Press {{button:outline|By day paid}} at the top.

A month of days shows. A green day has a figure. The figure is what came in that day.

Press a day. A box shows that day's total and its payments.

Tiles above the month add up the money. This month shows **Today**, **This week** and the month. An older month shows the month.

Every month also shows the **Next Stripe payout to the bank** tile.

This week starts on Sunday here. The Dashboard's **Money in** week starts on Monday. A Sunday payment can make the two differ.

A day can differ too. **Money in** counts a bank deposit as soon as it posts. This page counts it once it is put on a bill or a job.

**Money in** marks such a deposit *Landed · not applied yet*. Here the day names it in a quiet line under the day's facts.

The line reads like *2 deposits landed that are on no bill yet*. It shows what those deposits add up to.

That money is not added to the day, the month or a tile. The line says *Not added to the day*.

Press **Open deposits** on the line to put a deposit on a bill. The guide is [match bank deposits to the bills they pay](/help/match-bank-deposits-to-bills).

The line shows under {{chip:gray|All}} only. A deposit has no way of paying until it is on a bill.

A day with no such deposit has no line. When the bank deposits do not read, the line says so.

The line names only deposits that **Accounts Receivable** lists. A deposit from before its start date is not named.

Each payment names the bill, the job and who paid. A pill says how the money came.

The words after the pill say when the bill went and how long the money took.

One deposit can pay several bills. Those bills sit under one line that reads like *One deposit · Check 4417 · 2 bills*.

Press a bill's name to open that bill's record. The record's back link names the day you came from, like **← What came in Mon, Nov 23**.

Press {{button:outline|By day sent}} to go back to the list.

A green tile on the list reads **Paid this week**. Press the tile to open the second view.

## See only the money from Stripe

Press {{chip:gray|Stripe}} above the month. The month, the tiles and the day now count Stripe payments alone.

A Stripe payment shows the time the customer paid.

Stripe's own list of payments holds more rows than this chip counts. A bill the office marked paid by check shows there as *Paid out of band*. Leave those rows out when you compare a day with Stripe.

A payment from a bank account takes days to clear. This page puts it on the day it cleared. Stripe's list dates it the day the customer started it.

Its words read *Bank debit · Stripe*. An older payment from a bank account reads *Card · Stripe*.

A day may have no Stripe money. The box says so and offers **Show every way that day**.

Any other empty day offers a press that names a day money came. The press reads like **Go to Mon, Nov 23**.

Press {{chip:gray|All}} to see every way again.

The other chips are {{chip:gray|Check}}, {{chip:gray|Bank transfer}}, {{chip:gray|Cash}} and {{chip:gray|Other}}. A chip shows only when some payment in the month came that way.

## What a day's figure means

Each payment sits on one day.

- A Stripe payment sits on the day the customer paid.
- A check or a transfer matched to a deposit sits on the day the deposit posted at the bank.
- A payment someone typed in sits on the day that person named.

The figure is what each payment took off its bill.

Stripe keeps a fee before the bank gets the money. The fee is not taken off on this page.

A tile reads **Next Stripe payout to the bank**. The tile shows what Stripe sends next and the day the money arrives.

The tile reads *None on its way* when Stripe has no payout coming. It reads *Stripe did not answer* when the app could not ask.

The payout is after Stripe's fee. The payout is less than the Stripe payments it carries.

A refund made in Stripe does not show on this page. A credit in kind is listed and not added.

A payment whose check came back stays on its day. It is marked *Came back* and is not added.

The mark stays while the return case is open in **Accounts Receivable**. The Dashboard's **Money in** leaves that payment out too.

A bank deposit that is on no bill yet is named under its day and not added.

A day that holds a credit and no money reads *1 credit*. On a phone the day reads *credit*. The day is not green, because no money came.

## Move between months

A button sits on each side of the month's name. Each button names the month it opens.

Press {{button:outline|‹ Oct}} to go back a month. Press {{button:outline|Dec ›}} to come forward again.

The newest month is this one, so it has no button to go forward. A day that has not come cannot be pressed.

A month opens on the newest day money came. This month opens on today once money has come in today.

The address keeps the day, the month and the chip. Save the address to come back to the same day.

Press {{button:outline|Print}} to print the month. The page opens with the month of days. Each day's payments follow, newest day first.

Press {{button:outline|Download CSV}} to save one row for each payment. The print and the file hold payments only, so a deposit on no bill is in neither.

## What the list cannot know

A bill handed over on site leaves no record. A bill emailed from a person's own mailbox leaves none either.

Those bills show in the yellow box until someone says how the bill went.

To find other papers we sent, see [find a copy of what we sent someone](/help/find-a-copy-of-what-we-sent).
