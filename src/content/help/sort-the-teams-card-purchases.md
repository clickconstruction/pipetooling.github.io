---
title: sort the team's card purchases from the office
category: Billing & Money
roles: dev, master_technician, assistant, controller
keywords: team purchases, follow-up, texted, no text, receipt text, text again, third text, got it, needs you, fill them in, card purchases, mercury, assign, backcharge, invoices, link invoices, more than one invoice, sorted, recent transactions, change, tally, job parts tally, team, day card, likely, sort the day, split evenly, undo, receipt link, copy the receipt link, ticket, receipt
where: /tally?tab=transactions
order: 60
---
When someone buys on a company card and does not sort the purchase themselves, it waits for the office. On the Dashboard, the **Needs you** card says *Team purchases waiting to be sorted*. {{button:amber|Sort for the team}} opens the **Team purchases follow-up** window.

## The three lists

- {{chip:blue|To sort}} is every purchase still waiting, grouped by the person whose card it was on.
- {{chip:gray|Stale}} is the same list, only the ones older than the cutoff. They are tinted red.
- {{chip:gray|Sorted}} is what was sorted in the last 30 days, newest first. Use it to go back to a purchase after it has left the first list.

## Sorting a purchase

1. Find the purchase under the person's name.
2. Press {{button:outline|Assign}} and pick the job. Pick two or more jobs to split the cost.
3. If the purchase was personal, press {{button:outline|Backcharge}} instead. It goes to the Office job and opens a pay offset for that person.

## When the purchase paid supply house invoices

Some card charges pay invoices that are already in the app. Press {{button:outline|Assign}}, then **choose invoices**.

1. Tick the first invoice. It moves to a **Chosen** box at the top.
2. Search for the next invoice and tick it too. The ones you chose stay in the box while you search.
3. Read the line under the box. It is green when the invoices add up to the charge. It is amber when part of the charge has no invoice yet, and it says how much.
4. Press **Save 2 invoices**. The button counts the invoices you chose.

:::example One charge, two invoices
A $595.54 charge at The Home Depot paid invoice #88231 for $412.10 and invoice #88240 for $183.44. Tick both. The line reads *The invoices add up to the charge*.
:::

## Going back to a purchase you already sorted

Open {{chip:gray|Sorted}}. Each row says where the purchase went, who sorted it and when.

- {{button:outline|Add invoice}} shows on a purchase whose invoices add up to less than the charge. It opens the invoices with the ones already chosen ticked. Tick the missing one and save.
- {{button:outline|Invoices}} opens the same window on a purchase that already adds up.
- {{button:outline|Change}} opens the job picker on a purchase that went to a job.

An amber line at the top counts the purchases whose invoices do not add up. **Show only those** narrows the list to them.

## From Job Parts Tally

The same purchases wait in [Job Parts Tally](/tally?tab=transactions) under {{chip:blue|Team}}. There is one card per person per day.

1. Read the line at the top of a card. It says when the person clocked in and on which job.
2. Look at the first button. It is the likely job, marked *likely*, with the reason under it.
3. Tap the job that fits the day. The purchases on the card take it. A purchase with its own likely job waits for its own tap.
4. Press {{button:green|Sort the day}}. The button counts the purchases it will save.

Nothing is picked until you tap. A purchase can go somewhere else than the rest of its day. Use **Pick a job** on its line, or {{button:outline|Another job…}} for the full job picker. {{button:outline|Invoices}} and {{button:outline|Backcharge}} work as they do in the window.

On a day with two jobs, {{chip:blue|Split evenly}} splits each purchase between them. Under the amounts, **Split by hours instead** splits by the hours on each job.

If a purchase cannot be saved, it stays picked and says why. The rest of the day is saved. {{chip:gray|Sorted}} at the top is the same 30-day list as in the window. {{chip:gray|My card}} shows only the purchases on your own card.

## A ticket on the charge

A tech can photograph the supply house ticket at the counter. Read [take a photo of a supply house ticket](/help/take-a-photo-of-a-supply-house-ticket) for that press. The app ties the ticket to the charge by the minute of the swipe.

On the Team queue, a charge with a ticket wears a green chip, like {{chip:green|Ticket · JP1042 first}}. The ticket's job is the first choice on that line. Press the chip to see the photo.

When one charge fits loosely, the line asks a question. The question reads like **is it $228.58 at Ridgeway Supply?** Press {{button:blue|It is}} or {{button:outline|It is not}}.

The **Tickets** tab holds every ticket that is not sitting on its charge.

- A ticket the app can only ask about. Answer the question, or pick the charge from the list.
- A ticket whose job is not where you sent the charge. Press {{button:blue|Change it to JP1042}} to move the charge, or {{button:outline|Leave it on JP1038}} to keep it.
- A ticket with no job, or for no one job. Press {{button:blue|Pick a job}}.
- A ticket with no charge. Pick the charge from the holder's charges, or press **Paid another way…** and say how.
- A ticket on a PO code. The bill closes it.

Once you sort a charge with its ticket in front, the ticket is used. The tech can no longer move it or remove it.

A tech hands you the paper instead? Press **+ Ticket** on the charge's line and pick the scan, the photo or the PDF. The paper lands on that charge with the tech named as its taker.

## Send a receipt link

The tech has the receipt and is not at the office? Send them a receipt link.

1. On the charge's line, press **Copy the receipt link**. A note says the link was copied.
2. Paste the link into a text or an email to the tech.

The link opens a page for that one charge. The page needs no sign-in. The tech takes a photo of the receipt there, as [take a photo of a supply house ticket](/help/take-a-photo-of-a-supply-house-ticket#a-receipt-link-from-the-office) explains.

The photo lands on the charge. The line then wears a green chip, like {{chip:green|Receipt from the link · JP1038 first}}.

The link opens for 14 days. The page shows that charge and nothing else. A charge with a ticket on it has no **Copy the receipt link**.

## What a line says about the text

The app can text the card's holder by itself when a charge posts. The owner turns those texts on in Settings. [Turn on receipt texts for card charges](/help/turn-on-receipt-texts-for-card-charges) shows how.

A charge that was texted wears a blue chip, like {{chip:blue|Texted 6:14 PM}}. The line under the charge says *No receipt yet.* After the reminder, the line also says when the reminder went. When the office texts the holder again, the line says that too, with the time.

A charge that could not be texted wears a yellow chip, {{chip:yellow|No text}}. The line under the charge gives the reason and what to do.

- *The card is tied to no one.* Tie the card to its holder on Banking.
- *Jordan has no cell on file.* Add the cell on People.
- *Jordan has left.* Tie the card to the person who holds it now.
- *Jordan replied STOP.* Ask for the receipt another way.
- *The text did not go.* Press **Copy the receipt link** and send the link yourself.

Fixing the reason does not text that charge again. The next charge on the card texts the holder.

With receipt texts off, the app sends no text. You send the link.

## The charges on Needs you

Some charges need you because the text cannot finish them. The **Needs you** card counts them as *N card charges wait on a receipt the text cannot get*.

On Quickfill, {{button:outline|Fill them in}} walks them one at a time. Each row says what happened.

- The holder has no cell on file. The row's door reads *Add Jordan's cell*.
- The card is tied to no one, or to a person who has left. The row's door reads *Tie the card*.
- The holder replied STOP. Ask for the receipt another way.
- The text did not go. Send the link yourself.
- The holder was texted twice and sent no receipt. The row has a press to text them again.

Press **Copy the receipt link** on a row to send the link yourself. The row stays.

Press {{button:blue|Got it}} when you have done what you can. The row leaves the list. The link stays open, and a receipt that comes later still lands on the charge. **Undo** under the card brings the row back.

A row also leaves the list when the receipt comes, or when its link closes after 14 days.

## Text the holder again

A holder who was texted twice and sent no receipt can get one more text from you. The row for that charge has {{button:outline|Text Jordan again}}. The press carries the holder's first name.

1. Press {{button:outline|Text Jordan again}}.
2. Read the window. The window says which text this is and which charge the text is about.
3. Press {{button:blue|Text Jordan again}} in the window. One real text goes to their phone, with a new link.

The row then leaves the list. The row has no **Undo**, because a text cannot be taken back.

The charge's line on the Team queue then says the office texted again, with the time. Anyone in the office can read that a third text went.

:::example The charge's line after your text
Reminded Tue 6:14 PM. The office texted again Wed 9:02 AM. No receipt yet.
:::

The row comes back twelve hours later when no receipt has come. You can text again once more. After two of your texts the press is gone, and the row says to ask another way.

:::example The text the holder gets
The office still needs the receipt for $228.58 at Ridgeway Supply. Snap it here: my.clickplumbing.com/r/k7m2p9xq4d
:::

Sometimes no text goes. The app then says why, and the row stays. Receipt texts or **Send texts** may be off in Settings. The holder may have replied STOP, or may have no cell on file now. The charge may have its receipt already.

## The receipt on Banking and Job Summary

A card charge shows its receipt in two more places. The chip sits beside the charge.

- On **Banking**, the ledger and By spender show the chip after the store's name.
- On **Job Summary**, a cost cell's list of card charges has a **Receipt** column.

The chip reads {{chip:green|Ticket}} or {{chip:green|Receipt from the link}} for a charge with its paper. A texted charge reads like {{chip:blue|Texted 6:14 PM}}. A charge the app could not text reads {{chip:yellow|No text}}.

Rest the pointer on a chip to read the reason. Only charges from the last 60 days show a chip.

The card's holder gets the text. [Answer the text about a charge on your card](/help/answer-the-text-about-a-charge-on-your-card) shows what they see.

A ticket on account has {{button:blue|Record as a bill}}. The press opens Add invoice on that ticket at its supply house. Read [record a supply-house bill from its PDF](/help/record-a-supply-house-bill-from-its-pdf) for that window.

## Undo a sort in Job Parts Tally

Picked the wrong job? Press **Undo** on the message that says the day is sorted. The purchases go back to sort.

- A purchase already sorted shows under its card. {{button:outline|Undo}} beside it puts it back on the card.
- In {{chip:gray|Sorted}} under {{chip:blue|Team}}, {{button:outline|Undo}} shows on each purchase that went to a job.

Undo is only on purchases that went to a job. A purchase matched to invoices keeps {{button:outline|Invoices}}.
