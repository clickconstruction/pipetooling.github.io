---
name: "Calendar on a phone: a day's chip is cut in the month grid"
number: 487
group: close
status: questions only, saved 2026-12-06 by run 24 · the owner answered on 2026-12-07 with the pick, then looked at the mock-up the same day and said "B. A count in words" · shape B built as v2.9446 by run 25 · the look on a phone is owed, and one pick, the kinds and their colours, is the owner's to change
summary: >
  On a phone the Calendar's month grid gives a day about 70 points. A bid's chip reads *Bid d…*
  and its status under it is cut at the cell's edge with no dots, *[not sent* with no closing
  bracket. The page no longer slides sideways and Upcoming under the grid reads whole, so
  nothing is lost, only cut. What a day's cell should show on a phone is a design call, and one
  question below asks it.
next: The look on a phone at 375 points, light and dark, weekends hidden and shown. Then the card closes, unless the owner changes a kind or a colour.
size: S
ver: v2.9446
blocker: Nothing.
opinion: built as the owner chose · read the two costs below once the look is in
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

**The owner's look, 2026-12-07, in their words: "B. A count in words".** They chose it with the two notes on B in front of them. So B is what was built, as drawn.

## What was built (v2.9446)

On a phone, at 640 px and under, a day's cell says a count in words, one tinted line a kind, in place of every chip. A tap rings the day and lists it under the month, above **Upcoming**: a row for each bid, stage, callback, follow-up and time off, each whole. Today is listed until a day is picked. A desk is unchanged.

One thing the mock-up did not know: a tap on a day already opened a day window, with recorded time, clock sessions and planned work. So nothing is lost, the list has **Open the day** at its foot, which opens that same window.

### How B's two costs read once built

Measured on the cells drawn with the app's own style sheet at 375 points. The look on a real phone is still owed.

- **A busy day makes its week taller.** A week of light days is 65 points tall. A week holding a day of four kinds is 100. The cell was a fixed 120 before, so a usual month is shorter than it was. Only an unusual day, five kinds or more, makes its week taller than before, and a day holding all nine kinds makes it 216.
- **The words with weekends shown.** A cell is about 50 points wide then. The words are drawn a point smaller, so every word fits whole. Most lines stand two lines tall, the number and then the word, and a week holding a day of four kinds is 125 points. No word is broken or cut. It reads, and it is denser than with weekends hidden.

### Picks made in the build

- **The kinds and their colours. Not answered by the owner yet.** Built as the mock-up drew them: bids due amber, stages blue, callbacks teal, follow-ups violet, time off grey. On a desk a callback's chip is indigo and a follow-up's is blue, so the phone and the desk differ here. A cell also holds four kinds the mock-up did not draw: a no-show, planned work, the workday and recorded time. Each says one word in the colour its chip has on a desk, and the day's list names them beside **Open the day** in place of a row. To change a kind's word, colour or place, a later PR edits one table, `MONTH_CELL_KINDS` in `src/lib/calendarMonthCellWords.ts`, and nothing else.
- A stage's row says *approved*, *completed*, *rejected* or *skipped* at its right. On a desk the chip's tint said so.
- A tap brings the list into view when it sits under the fold. It moves nothing when the list is already in view.

## How to verify

`/calendar` on a phone at 375 points, a month with bids due: no word in a day's cell is cut without dots. A tap on a day rings it and lists it under the month, each row opens what its chip opened on a desk, and **Open the day** opens the day window. The same with **Show weekends** on, and in dark.
