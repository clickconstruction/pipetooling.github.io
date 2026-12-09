---
title: read the Estimating Health section
category: Office
roles: dev, master_technician, assistant, controller, estimator
keywords: estimating health, pulse, weekly bids sent, won rate, win rate, scoreboard, bands, charging too much, field, people cards, waiting, hide people, hidden, archived, bid size, won by size, no mark
order: 69
---
Estimating Health lives at the bottom of Bids → Bid Board. It is your estimating record, with every number one click from its bids.

The **Health** pill jumps there. The section is also called the **Pulse**. It replaced the old weekly table, sliders and Scoreboard layout. Same rules, same math.

## The pulse

Seven stat cards sit up top. **Sent** is the count and total $. **Avg / week** is the average sent value per week across the whole window. Quiet weeks count, so it's the honest run rate. **Won / week** is the same average for value you actually won. Then come **Last 4 weeks**, **Won rate by count** and **Won rate by $**. **Still waiting** is the outstanding pile. The two won rates answer different questions. By count treats every bid the same. By $ tells you whether you're winning the money.

Below them sits one bar per week, the last 26, oldest to newest. Each bar splits by the bids' current outcome:

- green is won. Started or complete counts as won, same as the Scoreboard.
- amber is still waiting on the GC, the general contractor.
- red is lost.

An amber tail on an older week is your follow-up list. Those bids have been waiting a while. **Click any bar** to list that week's bids and open one. Bar heights are √-scaled, on a square-root scale, so one huge week doesn't flatten the rest. The labels above each bar carry the true totals.

:::example Reading a week
A bar labeled **$8.2M · 7** that's mostly amber with a green cap: seven bids went out that week totaling $8.2M — one has been won, the rest are still waiting.
:::

## Where everyone stands

Your five interpretation bands are drawn once as a shared field. They are **Charging too much / Full on work / Balanced / Hungry for work / Charging too little**. Each person hangs under the bar at their won %. The dark **ALL** marker is the company. A dashed name means fewer than 5 decided bids. Read that as noise, not signal. Hover a name for the record. On a phone, names that crowd one end hang on a third row, so each stays whole.

## People

There is one card per person. Their **Estimator** and **Account Man** sides live on the same card, each on its own line:

- the header counts each bid **once**, even when they hold both roles on it,
- the little bars are their weekly sent volume,
- {{chip:green|W 8}} {{chip:red|L 21}} {{chip:yellow|⏳ 46}} click through to the actual bids,
- the marker on the mini-band is their won % for that role. The numbers after it read like ***28% · 23% $***, by count, then by dollars. A `*` marks a small sample. Hover the line for the full sentence.

Every number follows the same outcome rules the old Scoreboard used. So historic comparisons still hold. The Pulse just shows them at a glance.

## A person's breakdown

Press a card's name line, where it says **Breakdown**. A window opens over the board. On a phone it takes the whole screen.

The window follows the board. It reads the same bids, under the same trade and filters.

The top of the window lists the card's numbers. Each number has its rule beside it. So a number you doubt can be traced to its bids.

Under the numbers are the bids, in four groups. They are **Won**, **Lost**, **Waiting, under 90 days** and **Waiting 90 days or more**. Press a group to open it. Press a bid to open the bid. Close the bid and the breakdown is still there.

A person with both roles gets three picks at the top. **Both roles, each bid once** matches the card's header. **Estimator** and **Account manager** each match one role line.

**With age counted** is a second won rate. It counts a waiting bid as half lost after 90 days. It counts it as 95% lost after 180 days. The card's own rate leaves waiting bids out.

The window also has **By the size of the bid, against the company**. It has one row for each size of bid. The green bar is the person's won rate by dollars. The dark mark on the bar is the company's rate on the same board. The figure after the rate is the gap to the company, in points. A size with nothing marked won or lost reads **no read**. On a wide screen this block sits beside the bids.

Under it is **By GC, against the company**. Each GC has a row, the busiest first. The row gives the bids sent, won, lost and waiting. Then it gives the person's won rate by count and the company's. A rate with a star has under 5 marked bids. A dash means no bid with that GC is marked yet. The five busiest GCs are listed, and one row adds the rest up. Press that row to open them. Press a GC to list the person's bids with it. A phone leaves the won, lost and waiting columns out.

Last is **The weeks**. It has one bar for each of the last 26 weeks. A bar is the dollars the person sent that week. Green is won, amber is waiting and red is lost. Press a week to list its bids. On a phone, slide the bars sideways to reach an older week.

Your own card comes first and carries a **You** tag. The window has its own address. Press **Copy the link** at the foot of the window to keep it or to send it.

## Hiding people

The **✕** in a card's corner hides that person. Their card and their band marker disappear from your view. Each device remembers its own hides. Everyone you've hidden collects in a **Hidden:** row under the People heading. You click a name chip to bring them back, or **Show all** to reset.

People with **archived** accounts start hidden automatically. They show up in the Hidden row with an {{chip:yellow|archived}} tag. That happens if their old bids are still in the current view.

:::example What hiding does — and doesn't
Hide a former estimator and their card and marker vanish, but the weekly bars, the stat cards, and the dark **ALL** marker don't move — hiding is only about what *you* look at, never about the company math.
:::

## What we win, by the size of the bid

Under the Pulse, a chart reads what we win by the size of the bid. There is one row for each size. The sizes are under $10k, $10k to $50k, $50k to $500k and over $500k.

The green bar is the share won by dollars, among the bids of that size that were sent. The line under it counts the bids won, the bids lost and the bids with no mark.

A bid counts as won or lost only when it is marked. Started or complete counts as won. A bid with no mark counts as half lost after 90 days. It counts as 95% lost after 180 days.

The last line says how many sent bids have no mark. Mark them won or lost and the rates come true. The chart reads the bids the board is showing, so it follows the trade you pick.
