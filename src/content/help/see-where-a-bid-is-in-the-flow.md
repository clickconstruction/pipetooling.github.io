---
title: see where a bid is in the estimating flow
category: Bids & Estimating
roles: dev, master_technician, assistant, controller, estimator, primary, superintendent
keywords: bid flow, fold, unfold, compact, poster, steps, progress, next step, hairline, bid board, counts, takeoffs, pricing, cover letter, RFQ, plans, drive, clicktooling, review, sent
order: 69
---
Every bid carries the office's estimating list of ten steps. The app checks each step off from what the bid already has.

## The ten steps

1. **Plans in Drive** is done when the bid has a project folder or a plans link.
2. **Request supplier prices** is done when the bid has a request for a quote. You can send the RFQ from the app or log it by hand.
3. **Check the Count Tooling link** is done when the bid has a CountTooling link.
4. **Enter fixture counts** is done when the bid has count rows. Counting happens in CountTooling. The app only sees the rows once they are imported. So the poster's two steps are one here.
5. **Takeoffs** is done when the bid has takeoff part lines. A takeoff is the list of parts pulled from the plans.
6. **Price** is done when the bid has a value, or price-book assignments on its rows.
7. **Review** is done when someone pressed {{button:blue|Record my review of this bid}} on the bid. See [mark a bid reviewed](?g=mark-a-bid-reviewed). The strip says who and when.
8. **Cover letter** is done when a bid room has been published, or the bid was sent.
9. **Save a copy of the bid PDF** is done when the bid has a submission link.
10. **Sent** is done when the bid's sent date is set. Sending, follow-up and marking sent all read this one date.

You hover any step to see exactly what the app read to decide it.

## On the Bid Board

Look under the five jump icons on each row. A thin bar of ten equal ticks sits there, one per step, evenly spaced. Green is done. Blue is the next move. Grey is not yet. A dashed outline means the app keeps no record of that step. You hover the bar for the summary, for example *7 of 10 done · next: Cover letter*. The icons still work exactly as before.

**Click a row** and the full strip appears above the bid's project, GC and address. GC means the general contractor. Each step is a door. The door lands you on the exact spot. The page or form opens as before. It scrolls to the field the step is about and puts the cursor in it. It rings the field in blue for a few seconds so you know where it is.

- **Plans in Drive** opens Edit Bid on the **Job Plans** link. **Check the Count Tooling link** opens it on the **CountTooling Plans** link.
- **Request supplier prices** opens Pricing at the price request. If there’s no request yet, it opens at the bid title. **Price** also takes you to the bid title.
- **Enter fixture counts** opens Counts with the **Import Counts** box already open and the cursor in it, ready to paste. Cancel closes it if you only wanted to look. **Takeoffs** opens Takeoffs on the part-lines table.
- **Cover letter** opens Cover Letter on {{button:blue|Copy & open in Google Docs}}. **Save a copy of the bid PDF** lands on the submission link box beside it. **Sent** lands on {{button:blue|Record as sent today}}.
- **Review** opens the Record my review of this bid prompt right there. There is nothing to scroll to.

:::example a bid that just came in
Its bar is one green tick and one blue. Hover: *1 of 10 done · next: Send RFQ*. Open the row to see **Request supplier prices** highlighted. You can ask for prices before you start counting.
:::

## On the workflow tabs

Since v2.3241 the strip is folded by default. It shows one line beside the bid's name. The line holds the ten ticks, *7 of 10 done · decided*, and the review stamp. You tap it to unfold the full strip with its doors. The phase labels show on every tab but Counts. You tap again to fold. Your device remembers which you prefer. While a bid is unreviewed, {{button:blue|Record my review of this bid}} sits right beside the line.

You pick a bid on **Counts, Takeoffs, Labor, Pricing** or **Cover Letter**. The same strip sits above the bid's title. So you can see what is left without leaving the tab. Its steps are the same doors. Click **Plans in Drive** from Counts and Edit Bid opens on the Job Plans link. Click **Sent** from Takeoffs and Cover Letter opens on Record as sent today.

## What "next" means

Next is the first unfinished step **after** the furthest finished one. A bid that was sent before the price-request desk existed reads *waiting on the GC*, not *next: Send RFQ*. The app does not nag about a step that no longer matters for that bid. Won, lost and started bids go quiet. Their strips show what got done and nothing is ringed.
