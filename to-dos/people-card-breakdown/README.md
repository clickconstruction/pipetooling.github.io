---
name: "Bid Board Health: press a person's card and see the bids and the rules behind its numbers"
number: 509
group: close
status: asked 2026-12-08 (UTC) by an estimator, with a picture of the People cards · studied the same day from the code, read only · the person said "Yes, picks stand" to the window and the seven picks · the card and a mock-up written · PR 1 and PR 2, the kernel and the window with the press, are one change, v2.9575 (2026-12-09) · PR 3 goes as three small changes, and the first, by size against the company with the two columns, is v2.9585 (2026-12-09) · the second, by GC against the company, is v2.9587 (2026-12-09) · the third, the weeks with Copy the link, is v2.9589 (2026-12-09), so PR 3 is built · every part looked at on the live site 2026-12-09 at desk width and on a phone, and the looks hold, with findings 1066 and 1075 mended as v2.9590 and v2.9598 · PR 4, the mock-up's retirement, done the same day · left: the look at v2.9598 and two things not seen
summary: >
  An estimator wants to press her card in the Bid Board's Health section and see a breakdown.
  Today only the W, L and waiting chips are presses, and the card itself does nothing. The
  full sentence behind a role line shows on hover alone, so a phone never sees it. This card
  gives each card a named press, Breakdown, on its name line. It opens a window over the board
  with its own address. The window lists the person's bids behind every number in four groups,
  states the rule beside each figure, and sets their win rate by bid size and by GC against the
  company's. It reads the bids the board already holds, so there is no migration.
next: The look at v2.9598, the mend of finding 1075. Two things were not seen and stay open, the line for a person with no bid in 26 weeks and the clipboard taking the address for real. Then delete the folder.
size: L as a train of four (S · M · M · S); left: one look (S)
blocker: None. PR 2 and PR 3 write the Pulse section's file on Bids, so they go one at a time, behind any other lane writing that file.
opinion: build — client only, no migration, and the kernel stands alone
mockup: not required — the window is built and on the live site; the mock-up was retired once the looks held and lives in git history at the commit that deleted it
---

# Bid Board Health: press a person's card and see the breakdown

## The ask

An estimator, 2026-12-08, with a picture of the People cards on Bids → Bid Board:

> i want to be able to click on my card and see a breakdown

## What is there today

- **Where**: Bids → Bid Board (`/bids?tab=bid-board`), the **Health** section at the foot. `BidsBidBoardTab.tsx` mounts `BidBoardEstimatingHealthSection`. That draws `BidBoardEstimatingPulseSection` and, under it, `BidBoardWonBySizeSection`.
- **One card**: `PersonCard` in `src/components/bids/BidBoardEstimatingPulseSection.tsx`, with `RoleLine` and `PersonSparkline`.
- **Its numbers**: `buildPulsePersonRows` in `src/lib/bids/estimatingPulse.ts`.
- **Touched**: a bid with a sent date that names the person as estimator or account manager. The ids go in a set, so a bid held in both roles counts once in the header. Dollars are the bid value. The count is every sent bid in the board's filter, not a window of weeks.
- **A role line**: W is marked won, or started or complete. L is marked lost. The hourglass is every other sent bid. The two percents are won over won plus lost, by count and then by dollars. Waiting bids are left out of both.
- **The asterisk**: fewer than 5 decided bids in that role (`PULSE_SMALL_SAMPLE_DECIDED`).
- **The small bars**: the person's dollars sent per company week, the last 26 weeks.
- **Presses**: a chip opens `BidBoardWeeklySentCellModal`, a list of those bids. A row opens the bid and closes the list. The ✕ hides the card on this device. The card itself does nothing.
- **Hover**: a role line's `title` holds the full sentence. A phone has no hover, so a phone cannot read it.
- **Who sees it**: dev, master_technician, assistant, controller and estimator. A primary and a superintendent open Bids without the Health section (`showEstimatingHealth` in `Bids.tsx`). A subcontractor and a helper never open Bids.
- **Her card or everyone's**: an estimator sees every person's card. Nothing marks which one is hers, and the order is by bids touched.

### Two sections, two rules

The 90 and 180 day rule is **not** on the cards. It belongs to the chart below them, *What we win, by the size of the bid*, which reads the Bridge's `bidWins.ts`. That chart differs from the cards in three ways:

| | The cards | The by-size chart |
|---|---|---|
| A bid with no mark | left out of the rate | 50% lost after 90 days, 95% after 180 |
| The amount | the bid value | the agreed value, else the bid value |
| ZZ test bids | counted | left out |

So a card's percent and the chart's percent can differ on the same bids. The window says which rule made each figure. Bringing the two sections onto one rule is not this card.

## The decision

The person's answer on 2026-12-08, to the question *Build the breakdown as the window with its own address?* and the seven picks under it: "Yes, picks stand".

1. **Where it opens**: a window over the Bid Board with its own address. Full screen on a phone.
2. **Whose breakdown**: any of the five roles who see the cards may open any person's. They already see every card and every chip's list, and the browser already holds the bids, so a gate would hide nothing real.
3. **The press**: the card's name line, with the word **Breakdown**. The whole card is not the press, because the chips and the ✕ keep their own.
4. **Her own card**: first in the row, with a **You** tag.
5. **The age rule on a person**: shown in the window as a second rate, *With age counted*, and as the group *Waiting 90 days or more*. The card's own percent does not change.
6. **The amount**: the card's rule, the bid value over every sent bid, so the window's sums match the card.
7. **The rate in the comparisons**: by dollars for size, as the board's chart reads. By count for GC, where the numbers are small.

Rejected:

- **A fold under the card.** Cheapest, but it has no address to keep, no room for the comparisons, and on a phone it pushes the other cards down the page.
- **A page of its own.** Most room, but it needs a new route, its own read of the bids and its own filters, and it leaves the board's trade and filters behind. It can come later on this card's kernel.

## The mock-up

`mockup.html` was retired on 2026-12-09, once the looks on the live site held. It lives in git history at the commit that deleted it. It was drawn over made-up people and round figures, and it showed this:

- **The card**: the name line reads the name, a **You** tag on the reader's own, and **Breakdown ›**. The chips and the ✕ are as today.
- **The head**: the person's name, the line *Follows the board*, and three pills. **Both roles, each bid once** is the default and matches the card's header. **Estimator** and **Account manager** match the two role lines.
- **The numbers, and the rule behind each**: one fact a line, the values in a column, the rule in muted words beside it. Bids touched, worth, won, lost, waiting, won rate by count, won rate by dollars, with age counted.
- **The bids behind them**: four groups, each with its count and its dollars. Won, Lost, Waiting under 90 days, Waiting 90 days or more. A bid's row has its name, its GC, the day it was sent, the person's role on it, its amount and, in the last group, its age and the share the rule counts as lost. A row opens the bid.
- **By the size of the bid, against the company**: the four sizes of `BID_SIZES`. A green bar for the person, a mark for the company, and the difference in points.
- **By GC, against the company**: one row a GC, the busiest first, the rest folded under *N more GCs*.
- **The weeks**: the last 26, stacked by outcome as the board's chart is. A week is a press that lists its bids.
- **The foot**: the line that says the window has its own address, and **Copy the link**.

## Where it plugs in

- **New kernel** beside `src/lib/bids/estimatingPulse.ts`. It takes the board's bids, a person's id, a role pick and today's date. It returns the figures with their rule lines, the four groups of bid ids, the size rows, the GC rows and the weeks, for the person and for the company. It reuses `classifyPulseOutcome`, `PULSE_SMALL_SAMPLE_DECIDED`, `BID_AGING` and `BID_SIZES`, and writes no rule of its own.
- **`PersonCard`** gains the name-line press. `BidBoardEstimatingPulseSection` sorts the reader's own card first and holds which person is open.
- **New window component** in `src/components/bids/`. It reads `filteredBids`, the same list the cards read, so it follows the board's trade and filters.
- **The address**: a `person` parameter beside `tab=bid-board`. Opening sets it, Close and Back clear it, and a link with it opens the window once the bids are read.
- **A bid's door**: the section's own `openBid`, as the chip's list uses.
- **No table, no function, no policy.** Nothing to push.

## The plan

1. **PR 1 (S), the kernel.** Pure, with unit tests: a bid in both roles once, the three role picks, the four groups and their sums, the age rule at 89, 90, 179 and 180 days, a size and a GC with nothing decided, a person with one role. No screen.
2. **PR 2 (M), the press and the window.** The name-line press, the reader's card first with **You**, the window with the head, the numbers and the four groups, the address, the phone's full screen. A render smoke. The guide `read-estimating-health` gains the press and the window.
3. **PR 3 (M), the comparisons.** By size and by GC against the company, and the weeks with a press on a week. The guide gains them.
4. **PR 4 (S), the tidy.** The Glossary's entry for the section and its cards. The guide's roles line gains controller, who sees the section today. The role line's hover sentence stays for a mouse, since the window now says it on a phone.

Each PR ships its release note and its fragment. The rules it keeps: values in place with `ValueLines` and `WorkedOutValue`, amounts through `Money`, an empty group in `EmptyState`'s good-state words such as *Nothing lost in this view*, theme tokens for every neutral, presses of 44 px on a phone, and a window whose button says **Close**.

## How to verify

- On the live Bid Board as a dev, open a person's breakdown and add up a group by hand against its chip on the card. The window's sums under **Estimator** and **Account manager** equal that role line. Under **Both roles** they equal the card's header.
- Open a bid from a group, close it, and the window is still there.
- Copy the link, open it in a new tab, and the window opens on the same person.
- View as an estimator: every card shows **Breakdown**, hers is first with **You**.
- At 375 px, in light and in dark: one column, no sideways scroll, every press 44 px.
- A ZZ Test bid sent to a made-up GC, marked won and then lost, moves between the groups.

## Later

- One rule for the cards and the by-size chart: the amount, the ZZ test bids and the age rule.
- A page of its own for a person's bids, if the window grows past its room.

## Where it stands

PR 1 and PR 2 are built as one change, v2.9575: the kernel `pulsePersonBreakdown.ts`, the words `pulseBreakdownWords.ts`, the window `BidBoardPersonBreakdownModal.tsx`, the press on the card's name line, the reader's card first with **You**, the address, the guide's new section with controller in its roles, and the Glossary's two lines.

Three things differ from the mock-up, each for a reason:

- The window's name reads *Avery: the bids behind the card*, not *Avery's bids*, so a name ending in s reads right.
- The role picks are drawn only for a person who holds both roles. With one role there is nothing to pick.
- A group with no bid is a dead header reading *0 bids*. It writes no empty sentence.

Left:

- **PR 3** goes as three small changes, one a comparison. The first is built, v2.9585: the window draws `sizes` as *By the size of the bid, against the company*, and on a desk it is two columns, 1080 px wide at most. It differs from the mock-up in one thing: the gap reads `+12 pts`, not `+12`, so a phone with no hover can tell what the figure is.
- The second is built too, v2.9587: the window draws `gcs` as *By GC, against the company*, the five busiest listed and the rest added up in one row that opens them. A GC lists the person's bids with it in the board's own *Sent bids* list. A small sample is marked with a star, where the mock-up said it in a line under the table alone.
- The third is built too, v2.9589: the window draws `weeks` as *The weeks*, a week as a press that lists its bids, and the foot's **Copy the link**. Two things differ from the mock-up. The head reads *The weeks*, not the person's name with an s. On a phone a bar is 44 px wide and the bars scroll sideways in their own box, as the board's weekly chart does, since 26 presses of 44 px do not fit a phone's width.
- **The looks on the live site hold.** The browser walker of run 30 and the simulator looked at every part on 2026-12-09, at desk width and on a phone: the window (v2.9575), by size (v2.9585), by GC (v2.9587) and the weeks with **Copy the link** (v2.9589). Two findings came of it and both are mended. Finding 1066: the rule beside Worth read *those 1 bid* (v2.9590, closed by its second look). Finding 1075: a dash in By GC was explained nowhere on the screen, and the company's rate never carried the star (v2.9598, its look owed). Not seen, and still open: the line *No bid was sent in the last 26 weeks, in this view.* and the clipboard taking the address for real.
- **PR 4 is done.** The guide's roles and the Glossary went with v2.9575, and the mock-up was retired on 2026-12-09 on the managing session's word that the looks hold.

The study's note is in the hand-off folder as `people-card-breakdown-run29.md`.
