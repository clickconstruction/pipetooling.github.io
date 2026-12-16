---
title: release a filed lien after it is paid
category: Billing & Money
roles: dev, master_technician, assistant, controller
keywords: payoff, payoffs, paid, someone paid, paid off, one check, several bills, several jobs, spread, check number, release, release of record, filed lien, lien paid, county, clerk, notary, instrument, stamp, check, clears, cleared, at the bank, waits for the bank, deposit, posted, came back, lien desk, payoff card, five stops, written request, asked in writing, release due, ten days, bank confirmed the funds, funds, copies sent, returned check, bounced, do not record, money came back, counsel, print for the notary, notarized, releases, the run, held, short
where: /lien-desk
---
When someone pays off a filed lien, the Lien desk tells you what to do next. You press one button at a time.

A filed lien stays on the county's record until its release is recorded there. Paying the bill does not remove it. This guide walks the three steps.

## Open Payoffs

Open the [Lien desk](/lien-desk). A line named **Payoffs** sits above the lists. The line says how many liens are paid and still on record. On a phone the line is the first thing in the list and scrolls away with the list. Press {{button:blue|Someone paid ›}}.

A window opens. It lists every filed lien under its place. A place is one property. The line under the place says how much pays its liens off.

## Read a lien's row

Each row is one filed lien. It shows the job, the amount on the affidavit and the county's instrument number. Three small rounds stand for the three steps. A tick means the step is done. The blue round is the step you are on.

One sentence says where the lien stands. One button says what to do next.

## Read the payoff card

Each place with a lien still on record has a card with five stops. The stops read **Money recorded**, **Check clears**, **Releases**, **Recorded at the county** and **Copies sent**. A tick means the stop is done. The blue stop is the one you are on. A red stop needs care.

One line under the stops says what to do today. On a day the payoff needs nothing, the line says so.

Two days sit under the line. **Release due** shows once a written request is on record. **Check clears** shows the day the bank names for the check, once the money is recorded.

**Copies sent** lights once the county has recorded a release. Mail the stamped copy to the payer. Then press the value beside **Copies sent**, pick the day and press **Keep**. The place stays in the open list until the copies are out.

## Step 1, record the payment

The row says how much is still open on the job's bills. Press {{button:blue|Record the payment ›}}. The job opens on its Bill tab. Record the payment there on each bill it pays.

Close the job when you are done. The row moves to step 2 by itself.

Some jobs show nothing open and still have no payment recorded. A job brought in from HouseCall Pro can read that way. The row then reads *No payment is recorded on this job.* The app knows money came in only from a payment. So the lien stays on step 1, and the Board keeps it under **Lien in place**. Press {{button:blue|Record the payment ›}} and record the payment on the job. Are many jobs like that? Read [Backfill payment history from HCP](/help/backfill-payment-history-from-hcp).

Are the filed lien's copies not served yet? The job's *Next on the path* then names the copies and their day first. It asks for the payment once the copies are served.

## Record one check that pays several bills

One check may pay several bills on several jobs. Type it once. Press {{button:outline|One check for this place ›}} beside the place's name.

Type the **Check amount**, the **Check number** and the day it was **Received**. The amount starts on what pays the liens off. Change it to what the check says.

The app places the check on the bills with a lien first, oldest first. Three totals show the check, what is placed and what is left to place. To change what a bill gets, press its amount, type the new one and press **Keep**. Press **Spread it again** to undo that.

Then press the green button. It reads like {{button:green|Record 4 payments}}. Each bill gets a payment with the same check number and day.

A line may read *Part of a Stripe bill is recorded on the bill itself.* That line is held. Press *Record it on the bill ›* beside it and record that part on the bill.

A line under the place may say more money is open there on a job with no lien. The check does not pay it unless you place money on it. A release does not cover it.

## Record the day a release was asked for in writing

A payer may ask for the release in writing. The release is then due ten days after that request.

Press the value beside **Asked for a release in writing** on the place's card. Pick the day the request came and press **Keep**. The card then shows **Release due** and counts the days left.

The check pane has the same field. Type the day there when the request comes with the check.

## Wait for the bank to clear a check

A check is not money until the bank clears it. Checks have come back before. So a check waits seven days from the day the bank shows the deposit. The bank may name a later day. The later of the two days is the day the wait ends. The check has cleared once the bank has posted it and that day has come.

After you deposit a check, look at the place in Payoffs. A line may read *Check 1184 for $16,455.50 is at the bank.* It names the day the wait ends. There is nothing to record until then.

Press {{button:outline|One check for this place ›}} to see the check. The amount, the number and the day are already filled in from the bank. The green button waits, and a line says the day you can record it.

On that day the Payoffs line on the Lien desk turns amber. It reads *1 check has cleared for liens on record. Record it.* Open the place and record the check. Each lien then moves to step 2.

A row may read {{chip:yellow|Waits for the bank}}. Its bills read paid by a check that has not cleared. The row has no button until the bank clears the check.

A line may say the bank shows no deposit of the check. The seven days start when the bank shows the deposit. A check in a drawer starts no clock. So the release waits, however many days pass. Deposit the check and the wait begins.

Is the check good and the bank will never show it here? A leader, a controller or a dev has two ways out. One is {{button:outline|The bank confirmed the funds ›}} on the place's card. The other is **Release it anyway…** on the **Release of record** tab. Both are below.

The wait can run close to a release's due day. Payoffs then adds a line under the place's stops. It reads like *The check's wait ends Dec 2. That leaves 2 days before the release is due. Ask the bank or counsel.* It shows when the wait ends within three days of the due day, or after it.

A line may say the check came back. Press {{button:blue|Open the bills ›}} and take the payment off the bill.

## Tell the app the bank confirmed the funds

A leader, a controller or a dev may call the bank about a check. Suppose the bank says the funds are good. Press {{button:outline|The bank confirmed the funds ›}} on the place's card. Type what the bank said and press {{button:green|Confirm the funds}}.

Each lien paid by that check then moves to step 2. The **Release of record** tab lets the release go. The card keeps your name and the day.

The word is about that one check. Take the payment off the job and the lien waits for the bank again. Record another check and the button comes back for it.

Other roles do not see the button.

## Step 2, make the release

The row reads *Paid*, with the day and how the money came. Press {{button:blue|Make the release ›}}. The job's Lien window opens on **Release of record**.

The window's blue press {{button:blue|Go to the release of record ›}} takes you to the same tab. It scrolls to the print and save buttons and lights them for a moment.

A line at the top says what the money says. Green means a payment is recorded and nothing is open. Amber means a check has not cleared, and the buttons wait. Red means money is still open or no payment is recorded, and the buttons wait.

The payment date is already the day of the last payment. It prints on the paper, so check it. The buttons wait while the date is empty or a day still to come. A date before the day the lien was filed asks you once. Press **Keep this date** if it is right. A saved release keeps its date. You can correct it under **The paper** until the county records the release. Press **Print for notarization**. Then press **Save release record**. A lien takes one release, so the save press goes away once it is saved.

The paper names the county, the owner, the legal description and the property address. A line above the buttons says when the paper has a blank line for one of them. It reads like *The paper has a blank line for the owner of record.* Property facts are fixed in the customer's address book. Fix them before you print. The buttons do not wait on it.

A saved release keeps the facts it was saved with. Was the owner or the legal description fixed after the save? **The paper** then lists each fact with what the record says now. Press the counted press under them, like {{button:outline|Use 2 facts from the record}}. The paper takes them. A fact the record does not hold is left as the paper has it.

Did the paper change after it was printed? A line under **The paper** says what changed and the day of the print. It reads like *The payment date changed after this release was printed Dec 2.* Print it again, so the notary signs the paper the app holds. The line goes away after the print.

The leader signs the paper before a notary.

You can print the release with the day's other releases. Read [Print the releases in the run](#print-the-releases-in-the-run) below.

A job with two filed liens asks **Which lien** first. Pick the one that was paid. A press on a lien's own row in **Payoffs** opens the tab on that lien. The tab stays on it while you keep the county's day and number.

## Release a lien with money still open

Sometimes a lien is settled for less than the bills. The red line holds the buttons. The office can release it anyway. That is a leader, a controller, a dev or an assistant.

Wait until the funds land if you can. Release early only when there is a legal reason. A released lien cannot be put back.

:::steps

1. Press **Release it anyway…** under the red line. A window opens. It shows the job, how it was paid and what is still open.
2. Read the three boxes and tick each one. The first says there is no way to lien again. The second says you checked that the money cleared. The third says everyone in your chain of command agrees.
3. Type the legal reason. Then type your note. Say what you checked and who you spoke with.
4. Read the line over the buttons. It counts what is left. It reads *Still to do: nothing.* when you are done.
5. Press {{button:red|Release it anyway}}. It stays grey until every box is ticked and both fields hold words.
6. Press {{button:green|Save release record}}. The print and the download wake once the release is saved.

:::

{{button:blue|Keep waiting}} closes the window and keeps nothing. So does a press outside the window.

The saved release keeps your name, the day and time, the three boxes, the reason and the note. Anyone who opens the release reads them there.

The boxes serve one release. Was that release voided? A new one asks for the boxes, the reason and the note again.

Changed your mind before the save? Press **Keep waiting** beside the amber line. The release is held again.

Does the red line read *No payment is recorded on this job.*? Record the payment if you can. The office can release that job through the same window. The window then shows no amount still open.

Is the job's last check still at the bank? Then the window is not offered. A grey line says who can release it. Read the next section.

Anyone outside the office sees no press there. A grey line says the office can release it.

The three buttons stay grey while the money is open. A line under them says they open once the payment is recorded.

## Release a lien before its check clears

A leader, a controller or a dev may decide a release goes out before the bank clears the check. A cashier's check is one case. The amber line holds the buttons. Press **Release it anyway…** and type why. The reason is saved with the release. There are no boxes here. Nobody can say the money cleared while the check is still at the bank.

Anyone else sees no press there. A grey line says who can release it. Ask one of them, or wait for the day the line names.

**Print for notarization**, **Download PDF** and **Save release record** stay grey until the check clears. A line under them names the day they open. It reads like *Print, download and save open Dec 2, once the check clears.*

The top of the Lien window says the same thing. It reads *Paid. The release waits for the check to clear Dec 2.* and *Waiting on the bank*. Nothing is broken. The release is waiting for the bank. The job's path on the Lien desk reads the same way.

## Step 3, record it at the county

Take the notarized release to the county clerk. The clerk records it and stamps it.

Back on the Lien desk, press {{button:blue|Record the county’s stamp ›}} on the row. The tab shows **The county's stamp**. Press the value beside **Recorded on**, set the day and press **Keep**. Do the same beside **Instrument number**. The row then reads *Released*.

Until that day is kept, nothing reads *Released*. The top of the Lien window says *The release was made* with its day. The job's row in Accounts Receivable reads *Release saved*. The lien stands on the county's record until the county records the release.

Under **Filings on this job** the release's line names its lien by instrument number. It shows the day the release was saved and says *not yet recorded*. After the county's day is kept it shows that day and the release's own instrument number.

The stamped copy goes on the release's line under **Filings on this job**. Press *link the saved copy* there. Then press {{button:outline|Upload the scanned PDF}} and pick the scan from this computer. The scan goes in the job's Drive folder and its link is kept on the line. A Drive link can be pasted there too.

## Print the releases in the run

The run prints every saved release in one press. Open the [Lien desk](/lien-desk) and open the run. A card named **Releases** sits under **Out the door**.

The card lists each saved release under what it needs next. The four heads are **Print for the notary**, **At the notary**, **Record at the county** and **Send the copies**. A line at the top counts them.

Press the blue button under **Print for the notary**. The button reads like {{button:blue|Print 3 releases for the notary}}. One print opens, with a release on each sheet. The leader signs each before a notary.

Some releases may be held. The button then reads like {{button:blue|Print 2 releases for the notary · 1 is short ▸}}. The ready ones print. The held one stays with its reason in red. *Short* means the job's bills owe money again. A release is also held when its check came back. The **Release of record** tab holds the same release. Its two print buttons wait, and the reason stands under them. A release printed or downloaded from that tab counts as printed here too. The lien's own row in the list says the same. It reads *It is held. Do not sign it or record it yet.* The lien counts as unpaid again until a payment is back. Its chip on the Board returns to *Lien in place* and reads *release held*. The job's Lien window says it too. Its **Release** step reads *held*, and the line under the head asks for the payment. A job may have two liens. The window then follows the lien that has no release. Its **Release** step still counts the held one. It reads *1 saved on another lien · held*.

## Record the notary and the copies in the run

A printed release moves under **At the notary**. Press the value beside **Notarized**, pick the day and press **Keep**. The release moves under **Record at the county**.

Press **Record the county’s stamp ›** on that release. The release's tab opens. Set the day and the instrument number there. The steps are in [Step 3](#step-3-record-it-at-the-county).

A recorded release moves under **Send the copies**. Mail the stamped copy to the payer. Then press the value beside **Copies sent**, pick the day and press **Keep**. The release leaves the card.

## If the check comes back after a release is made

A check can come back after its release is saved, printed or recorded. The app then says so in three places.

In Payoffs the lien's row turns red. A saved release reads *Do not record it*. Press {{button:blue|Open the bills ›}} and take the payment off the bill.

A release the county already recorded reads *Released, money came back*. The app cannot undo the county's record. Ask counsel what to do. The place stays in the open list until the payment is off the job.

The **Release of record** tab shows the same words in red over **The county's stamp**. You can still set the day and the number there. A stamp the clerk already gave is a fact to keep.

The office takes a returned check off its job in Accounts Receivable. The check's case there has a button that marks each saved release. A marked release stays held here after the payment is off the job. Its place stays in the open list while it is held. The row then reads *The release waits for a payment that holds.* Record the new payment on the bill. The release is let go once that payment clears.

Accounts Receivable shows the liens too. The check's case has a box named **Liens on this money**. Read [the liens on a check that came back](/help/match-bank-deposits-to-bills#the-liens-on-a-check-that-came-back).

## Void a release

A release is voided on its line under **Filings on this job**. Press **Void**, then **Confirm void**. You can then make the release again.

Has the county already recorded the release? **Void** opens a window first. It says that voiding the release here does not undo the county's record. Press {{button:blue|Keep the release}} to leave it as it is. Press {{button:red|Void the release anyway}} only after you ask counsel.

A lien that has a release is not voided first. The app sends you to the release. Read [file a lien and never miss its deadlines](/help/file-a-lien-and-never-miss-its-deadlines).

## What the window does not do

The window does not make the paper. The Lien window's **Release of record** tab does that. A single payment is recorded on the job's Bill tab. The window says which one to open and when.

The app counts days. It does not give legal advice.
