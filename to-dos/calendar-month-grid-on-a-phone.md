---
name: "Calendar on a phone: a day's chip is cut in the month grid"
number: 487
group: waiting
status: questions only, saved 2026-12-06 by run 24 · the owner answered on 2026-12-07 with the pick, a count and a dot for each kind · the mock-up drawn the same day by run 25, with the pick and two other shapes · nothing built · the build waits on the owner's look at the mock-up
summary: >
  On a phone the Calendar's month grid gives a day about 70 points. A bid's chip reads *Bid d…*
  and its status under it is cut at the cell's edge with no dots, *[not sent* with no closing
  bracket. The page no longer slides sideways and Upcoming under the grid reads whole, so
  nothing is lost, only cut. What a day's cell should show on a phone is a design call, and one
  question below asks it.
next: The owner looks at the mock-up and says which shape to build. Then the build, about a day for shape A or B, small for shape C.
size: S
blocker: The owner's look at the mock-up.
opinion: build the pick once answered — small, and the month grid is the first thing the page shows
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

**Answered by the owner on 2026-12-07: the pick, a count and a coloured dot for each kind with the day listed under the grid.** Not built. It wants a mock-up first and is about a day's work.

## The mock-up

[`calendar-month-grid-on-a-phone-mockup.html`](calendar-month-grid-on-a-phone-mockup.html), beside this file, drawn on 2026-12-07 by run 25. Every bid, job, person and day in it is made up. Each frame is a phone 375 points wide with weekends hidden, as the page opens, so a day's cell is about 70 points.

- **Today.** The grid as it reads now: the name cut, the status with no closing bracket.
- **A. A dot and a count for each kind.** The owner's answer. No name in a cell. A tap on a day lists that day under the grid, each row whole. Every day is the same height, and it still fits with weekends shown.
- **B. A count in words.** The same tap and list. The cell says *2 bids due* in place of a dot, so it needs no key. A busy day makes its whole week taller, and the words do not fit with weekends shown.
- **C. Keep the chips, mend the cut.** The smaller change. A bid's chip is its number alone and its status is a dot. No tap and no list: a name is read lower down, in **Upcoming**.

**Upcoming** stays under the grid in every shape. The page was rendered at 390 points and looked at: nothing slides sideways, no cell's words are cut, and a day's press in shape A is 66 points tall.

The build waits on the owner's look. One thing the look should settle beside the shape: the five kinds and their colours (bids due, stages, callbacks, follow-ups, time off).

## How to verify

`/calendar` on a phone at 375 points, a month with bids due: no word in a day's cell is cut without dots.
