---
title: ask Astra to count plumbing fixtures
category: Bids & Estimating
roles: dev, master_technician, assistant, controller, estimator
keywords: Astra, robot, plumbing, fixtures, bid board, answer, test, Beside me, count
where: /bids
---
Astra can count plumbing fixtures on an unsent plumbing bid assigned to you. With automatic pickup on, Astra can start work even before a bid has an estimator. The checker looks for the next request once a minute while the Mac is awake, signed in and idle.

## Let Astra start ready bids

On the Bid Board a developer can switch **Automatic Astra pickup** on or off. The switch shows how many ready plumbing bids Astra can take. The checker handles requests and replies first. Astra takes one ready bid at a time. Priority requests come first, then bids with the nearest due date. Astra skips bids left to a person, bids another robot has taken and bids with missing or unreadable plans. The worker still needs one PDF of up to 16 pages and 12 MB.

Astra can repeat an automatic count when the plans or robot fixture book change. Plan changes include the link, plan set, drawing date, selected version and plan pages. A cancelled count stays cancelled. Turning pickup off leaves existing work alone. Stop the rounds in the Console to pause the worker.

## Choose when to see the work

Open the robot on your assigned bid. You can leave the slider alone while Astra counts.

- **Bid beside me** lets you see questions, draft an RFI and compare fixtures in Counts.
- **Choose later** keeps the work hidden while you decide.
- **Show me at the end** keeps the work hidden until the bid is marked sent. Reopen the robot for a read-only comparison.

For independent practice, a developer can turn off Beside me for an estimator in the robot Console. That person sees results only after sending. The worker can still count. Changing visibility does not restart a count. A question that needs a decision can pause a count while hidden.

## Request a count by hand

Save the bid with one readable PDF of up to 16 pages and 12 MB. Open the robot status on the bid. If the bid is Blind, choose **Change** and **Beside me**. Leave a blind estimate in progress alone. Changing the choice does not request work.

Open the robot on the [Bid Board](/bids) and choose {{button:purple|Ask Astra to count}}. You can close the sheet. The Bid Board shows your place in line. On the [Robot Board](/bids?tab=robot-board), the totals cover the whole queue. The rows below show your bids. **Last check** tells you when the Mac looked for work. While a count runs, check the update on that bid.

## Move a request

Press the queue position on your bid to see the whole line. Other people’s work can occupy a place without exposing their bid. Choose **Move to front** to go next. A later answer or move can take that place. Choose **Undo** before pickup to restore the previous priority.

## Answer a question

Open the robot again. The open sheet checks for changes every 15 seconds. If Astra needs your decision, type it and choose {{button:purple|Answer and resume}}. The question can wait as long as you need. Your answer puts this bid at the front of the queue. Astra finishes the current bid first. When several people answer, the latest answer goes first. Fresh requests keep their original order. **Answer saved** means Astra still needs to pick it up. **Needs you** takes you back to an open question or review.

## Read the five bars

On **Counts**, press any of the five robot bars to open the status window.
You can also focus the status and press Enter.
Press Escape to return to the same control.
The longer strip beside it opens your bid workflow.

The bars show plans, counts, takeoff, pricing and the final number.
Blue means working and amber needs your attention.
Green means done and gray means the step is still ahead.
A count can finish while the last three bars stay gray.

While Astra works, the timer shows the current turn.
After you answer, that timer restarts at pickup.
A finished draft shows **elapsed** time beside the bars.
It includes time in line and time waiting for answers.
Open the status for exact times.

## Compare fixtures in Counts

You can also ask Astra from **Counts** and answer questions there.
Keep working while you wait.
Choose **Review in Counts** on the robot sheet to return to your worksheet.

Check differences first.
Press a PDF reference in the draft or in Counts to preview the sheet.
Choose a room or detail to find its label.
If the label is unclear, check the whole page.
Choose **Fit** to zoom back out.
Close the preview to return to your count.
If the file has changed, check the plan set before using the draft.
Open **Assumptions and exclusions** for scope notes.
Keep your number or use the suggested quantity.
Check for another name before adding a new fixture.
Confirm a match or skip a new fixture to leave your worksheet alone.
Use **Hide review** to work on your own.

**Undo** works during review while the row is unchanged.
A new row with linked work must stay in place.
Check rows marked for manual review yourself.
Changes to quantities can affect totals.
Astra’s rates stay in the draft.

## Review the draft

Check every count against the PDF page and sheet. Verify the Robot Default rates, the work left out and anything marked for a second look. A row without a matching rate stays unpriced.

{{button:purple|Approve internal draft}} records your review here only. Approval ends the comparison and closes Undo. Nothing goes to a customer.

## If work stops

If an automatic count stops on the first plan read, Astra can try that file once more after ten minutes. Automatic pickup must still be on. A new plan set can start a new count. If the worker was interrupted, check the last turn with the operator. Choose **Request a fresh count** to start over. **Cancel request** closes this turn. Saved quantities stay in Counts.
