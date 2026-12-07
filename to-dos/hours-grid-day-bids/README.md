---
name: "People → Hours: a day's bids in the week grid and the Pending window"
number: 488
group: close
status: asked 2026-12-07 (UTC) by the owner after a mock-up in chat · the card and the mock-up written the same day · the one call answered the same day with the pick, no · step 1, the Pending window, is v2.9433 · step 2, the week grid's strip and the total's line, is v2.9436 · both looks owed
summary: >
  People → Hours draws a day's bids in two places today: the folded Sessions list, and the day
  editor behind View in My Time. The week grid's day cells and the Pending window say nothing of
  them, so the office approves an estimator's day without seeing what the day was spent on. This
  card adds a thin strip of the bids' colours to a day's cell, one muted line in the week's total
  and the bids' labels in the Pending window. Nothing on the page is taken away or moved. Only a
  day whose list was kept shows bids, as everywhere else.
next: The two looks on the live site, with a ZZ Test person who works on bids. Then the card closes.
size: S as two client-only PRs, no migration
ver: v2.9436
blocker: Nothing.
opinion: build — the kept rows are read on this page already for the Sessions list, and the two places the office looks first are the two that do not show them
---

# People → Hours: a day's bids in the week grid and the Pending window (#488)

This card extends punch list #469 ([`bids-on-my-time`](../bids-on-my-time/README.md)), which drew a
day's bids as labels on the Sessions list, on My time and on the Schedule.

## The ask, in the owner's words

2026-12-07 (UTC), of the People → Hours week grid with a day's Pending window open:

> I want to see it on this page, how can we add it in a tasteful way?

Then, after the mock-up:

> add it to a punch list card, I don't want to loose any functionality, I just want to improve it to show it

So the first rule of this card: **nothing on the page is taken away or moved.** This only adds a
way to see a day's bids.

## What exists today

Read on `origin/main` on 2026-12-07.

- **The Sessions list.** People → Hours has a folded **Sessions** list
  (`src/components/people/PeopleHoursSessions.tsx`). It draws a session's bids where its note sits,
  through `useSessionsBidDay` (`src/hooks/useSessionsBidDay.ts`) and `SessionBidLabels`
  (`src/components/clock-sessions/SessionBidLabels.tsx`). The words come from the kernel
  `src/lib/clock/bidDayLabels.ts` and the colours from `BID_DAY_COLORS` in `src/lib/clock/bidDay.ts`.
- **View in My Time.** It opens the day editor, which draws the day's bids with `MyTimeDayBids`
  (`src/components/my-time-day-editor/MyTimeDayBids.tsx`).
- **The Schedule.** An office block reads *Bids · N* (`src/lib/schedule/scheduleBidDays.ts`) and a
  press opens `ScheduleBidDayWindow`.
- **Not drawn.** The week grid's day cells, the week's total column and the Pending window
  (`src/components/people/PeopleHoursPendingCellPopover.tsx`, mounted from `src/pages/People.tsx`).
  The Pending window names the session's job and nothing of the day's bids.
- **The rule on what shows.** Labels are drawn only for a day whose list was kept, at **Complete
  clock out** or with **Keep my list** on My Time. A typed entry never passes the clock-out list,
  so its day shows no bids unless the person kept the list on My Time. The kernel's rule is that
  the app does not guess a day's bids.

## The mock-up

[`mockup.html`](mockup.html), beside this file. Every person, bid, time and count in it is made up.

## The proposal

1. **Week grid, a day's cell.** A thin strip, about 4px, along the bottom of the cell. One block a
   bid, in the bids' own colours. No words go in the cell, so the hours stay what is read. A day
   with no kept list gets no strip. A hover or a press on the strip says *Bids · N*, and a press on
   the cell opens what the cell opens today.
2. **Week total column.** One muted line, "N bids", under the pending line.
3. **Pending window.** The job line reads *Bids · N* beside the office job's own words. The job's
   words are kept, not replaced. Under it sit the same labels the Sessions list draws, each opening
   its bid on the Bid Board. A label has a solid border for a bid that was changed and a dashed one
   for a bid only opened. The typed note, **Approve**, **View in My Time** and every other press
   stay as they are.
4. **Build shape.** One client-only PR with no migration. One read of the kept rows for the week's
   people and days, which is the read `useSessionsBidDay` already makes. Kernels first: the strip's
   blocks and the total's count come from a pure kernel with unit tests, and the words and colours
   from `bidDayLabels.ts` and `BID_DAY_COLORS`, never a second copy.

## The call, with a pick

**Should a day whose list was not kept also show what the app saw the person open, drawn dashed and
marked "not kept"?**

- **No (the pick).** Only a kept list shows, the rule everywhere else. The office approves pay from
  this page, and an unconfirmed list there would read as fact.
- Yes. The office would see something on every day, at the cost of showing a guess beside the
  hours it approves.

**Answered on 2026-12-07 with the pick: no.** The managing session of run 25 put the pick to the person, who opened the build on it. A day whose list was not kept shows nothing.

## How to verify (what a walker looks at)

Signed in as an office role, on People → Hours, with a ZZ Test person who works on bids:

- A day whose list was kept shows the strip in its cell, one block a bid, and the week's total
  reads "N bids".
- That day's Pending window reads *Bids · N* beside the office job's words and shows the labels. A
  press on a label opens that bid on the Bid Board. A changed bid has a solid border and an opened
  one a dashed border.
- A day with no kept list shows no strip, no count and no labels. A typed entry whose list was
  never kept is such a day.
- Nothing that was on the page is gone: the hours in every cell, the pending mark, the typed note,
  **Approve**, **View in My Time**, the Sessions list and its labels, and every other press read and
  act as before.
- The strip and the labels read in light and in dark.

## Where it stands

- **Step 1, the Pending window: built as v2.9433** (2026-12-07). The window says *Bids · N* beside the office job's words and draws the labels, from one read the page makes for the window and the Sessions list together. The window shows the labels alone: no sentence and no bar, as the mock-up drew it.
- **Step 2, the week grid's strip and the total's line: built as v2.9436** (2026-12-07). Three things the build settled, each small. The week's line counts each bid once, however many days kept it, as My time's week detail does. The strip's words show under the cell, not over the hours. Every block draws full: the first draw made an opened bid lighter, and it was too faint in dark.
- The look on the live site is owed for each step.

## What this card leaves alone

- The session stays on the office job. Pay and approval are not touched.
- The kept list, how it is kept and what the Sessions list, My time and the Schedule draw.
- No new table, column, function or migration.
