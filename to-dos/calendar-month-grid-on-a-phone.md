---
name: "Calendar on a phone: a day's chip is cut in the month grid"
number: 487
group: waiting
status: questions only, saved 2026-12-06 by run 24 · nothing built · the owner's answer picks the shape
summary: >
  On a phone the Calendar's month grid gives a day about 70 points. A bid's chip reads *Bid d…*
  and its status under it is cut at the cell's edge with no dots, *[not sent* with no closing
  bracket. The page no longer slides sideways and Upcoming under the grid reads whole, so
  nothing is lost, only cut. What a day's cell should show on a phone is a design call, and one
  question below asks it.
next: The owner answers the question under Questions for the person (run 24). Then one small PR.
size: S
blocker: The owner's pick of what a day's cell shows on a phone.
opinion: build the pick once answered — small, and the month grid is the first thing the page shows
mockup: not required — a question only; the answer says whether a picture is needed
---

# Calendar on a phone: a day's chip is cut in the month grid

Seen by run 23's walk on the iPhone Simulator at 375 points, beside finding 954, and read again in the code by run 24. It was saved as the simulator's question O and never built, because the mend is a choice of design.

## What is seen

`/calendar` on a phone, the month grid. A day's cell is about 70 points wide.

- A bid's chip reads *Bid d…*. The project's name is gone.
- The line under it holds the trade at the left and the status at the right. The trade shrinks to nothing. The status, *[on time]* or *[not sent]*, cannot shrink and is a bracket's width wider than the chip, so its last bracket is cut with no dots.

**Upcoming**, under the grid, reads each row whole since v2.9373. So every fact is on the page, lower down.

Picture: `/Users/Shared/pipetooling-handoff/review-run23/simulator/f953-again-calendar-fits-dark.png` (it shows real rows, so it is not copied here).

## Where it plugs in

`src/pages/Calendar.tsx`, the month grid's day cell: the `dayBids.map` chip. The status span is `flexShrink: 0` inside a chip with `overflow: hidden`, and the row has a 4 point gap.

## Questions for the person (run 24)

**1. What should a day's cell show in the month grid on a phone?**

- **A count and a coloured dot for each kind, and a tap on the day lists that day under the grid.** *The pick*, the simulator's and the build lane's. A 70 point cell cannot hold a name, so it should not try. This is the larger change, about a day's work, and it wants a mock-up first.
- Keep the chips and mend only the cut: take the gap out so the status fits, or let the status end in dots. Small. The chip still reads *Bid d…*, and nobody could prove on a real phone that the bracket then fits.
- Leave it. **Upcoming** under the grid reads whole.

**Answered by the owner on 2026-12-07: the pick, a count and a coloured dot for each kind with the day listed under the grid.** Not built. It wants a mock-up first and is about a day's work, so it is left for a later run.

## How to verify

`/calendar` on a phone at 375 points, a month with bids due: no word in a day's cell is cut without dots.
