---
title: read the Usage dashboard
category: Getting Started
roles: dev, master_technician
keywords: usage, analytics, measurement, clicks, time on page, portal opens, estimate opens, quiet pages, settings
order: 81
---
**Settings → Usage** shows how the company actually uses the app. Design and cleanup decisions then follow evidence instead of hunches.

Usage sits in the System zone, for the owner and devs.

## Follow one bid

Developers can open [Bid Board](/bids?tab=bid-board), expand **Button history** and choose a bid. Choose **Page actions without a bid** for presses before a bid was selected or created. Press **Refresh** to check for new activity.

The list shows the latest 500 recorded presses, grouped by person and visit. Numbers show the order within a visit. A gap can mean someone switched bids or a press did not reach the app. Reopening Bids starts another visit. Person numbers apply only to the current list.

A button press records an attempt. Check the saved bid and its sent date for the result. The history leaves out what someone typed, the contents of links and actions outside Bids.

## The two views

- **Overview** has five panels:
  - *Where the time goes*: active minutes by page, with role filter chips. Past 8 pages, {{button:outline|Show all 23 pages →}} opens the rest, and **Show top 8 only** folds them again.
  - *What people pressed* ranks clicks. *What the app showed* counts automatic displays such as badges and errors. *Other events* keeps the rest separate. Each group has its own scale. The dashboard tabs and error details follow.
  - *Guides*: which guides were opened, how many times, and through which door. A door is the press that opened it. The Help list, its search, a link on a page and a walkthrough are doors. The line above the list counts how many of the guides nobody opened in the window. A link that points at a guide that no longer exists is listed in red.
  - *Customers*: portal statements and estimates opened, by week. Do they open what we send?
  - *Under 30 active minutes* shows time and visitors for each page or tab across the company. A short visit can be useful. Pages without recorded activity are missing from this list.
- **People**: the same time data by role, then by person. You tap a name to unfold their top pages.

The **7 / 30 / 60 days** chips set the window for everything at once.

## Reading it honestly

Each series starts on a different date, noted under the header. A series is one kind of data the app records. Time-on-page goes back to July 3. Nav clicks and portal views go back to August 26. Guide opens and error lines go back to October 26. Estimate opens go back to April. A panel that says "nothing recorded yet" means the series is young, not that the feature is broken.
