---
name: "The Bridge under one story"
number: 303
group: gated
status: asked 2026-11-10 · the October design recovered from history, the page walked at desk and phone width, its loop read through the dev seat · three stories and a pick drawn as thirteen frames the same day · the owner chose the pick the same day and said build it · PR 1, the first screen above the page as it is, shipped as v2.6832 · the owner said the bank is the whole bank and asked for every account, so v2.6838 lists them with a switch on each and turns the cash rule on · PR 2, the doors with the six cuts, shipped as v2.6840 · PR 3, the strip of pipe, shipped as v2.6847 · PR 4, the call reaches its people, shipped as v2.6864 · PR 5, the Monday email is the first screen, shipped as v2.6888 and switched on at his word
mockup: to-dos/bridge-one-story/mockup.html
summary: >
  The Bridge has been drawn three times, each on top of the last: a chart table in September,
  field contribution per week on Oct 10, the weakest link on Oct 11. It is 13.7 screens on a
  phone and tells three stories at one volume. The press the October design called the product,
  the week's call, sits five phone screens down and has never been pressed. The weekly email has
  never been sent. This card draws three stories the page could tell instead: one decision a
  week, cash first, and the flow as one picture. The pick is the first, with the picture as one
  strip and one rule from the second: when cash goes under the floor, cash leads. Nothing built
  is deleted. It moves behind three doors.
next: the train is built. The four-Monday read of whether the call gets pressed will not happen: on the owner's word of 2026-11-12 the call came off the page in v2.7105 (punch list #334, `to-dos/bridge-pulse/`). His calls 3 and 7 are still open, each with a pick drawn on 2026-11-11. Call 7's reason and half its pick named the week's call, which is off the page, so what is left of it is whether anyone but the owner and the devs opens the page.
size: L as a train of five (M · M · S · M · S); left: none
blocker: None.
opinion: build the pick, PR 1 first, and give it four Mondays. If the call is still unpressed on the first screen with the moves reaching people, the ritual is the problem and the page falls back to three numbers and one list.
---

# The Bridge under one story (#303)

**Picked on the default, run 10 (2026-11-29, UTC).** Picked on the default by the managing session, run 10, on the person's word of 2026-11-29: *"I would like for you to ask me less questions going forward and choose for yourself."* Call 3, the first number, stays as built: *Made last week* from Sunday to Thursday and *Made this week so far* on Friday and Saturday. Call 7, who else opens the page, stays with the owner and the devs. The weekly call that named office people came off the page in v2.7105, so the middle way has nothing to show. Nothing is built for either, and no call is left open on this card. Each pick can still be changed.

## The ask

Asked 2026-11-10: *"I feel like the bridge page could be better. How could we make it better? I
think we need to look at it holistically, even if it means we refresh it under a new narrative."*

Design only when asked. Built since as v2.6832 to v2.6888, with v2.6902 after them (see Where it stands).

## What was drawn before

Three drawings, each layered on the last.

- **September, the chart table**: three cards, net position, the truth check, Vectors, the cash
  forecast, bills and receipts.
- **Oct 10, the redraw** (`docs/recent-features/v2.5216.md` to `v2.5224.md`): the page opens on
  the number we maximize, field contribution per week, with two lights. Cash is read from the
  bank. *This week* and *Fix the reading* move up. The people tables fold. The Monday sheet.
- **Oct 11, the weakest link** (`v2.5232.md` to `v2.5243.md`): one rule, five stages with the
  link lit, a dial, three resources, a desk that records the week's call, Friday's answer, the
  usual fixes as presses, a breakdown behind every number. On Oct 26 a desk behind every stage
  card (#192, `to-dos/bridge-stage-desks/`, still open on two yes-or-no writes).

The October design lived on a canvas this account cannot open (artboard E, 77 versions). Its
card and a static render are in history: `git show 'd38ed492d^:to-dos/bridge-weakest-link/README.md'`
and `…/prototype.html`. What matters from it now:

- **He picked every piece and asked that nothing be excluded**: *"I want everything built to be
  added so I can begin making suggestions that don't exclude anything."* That instruction is why
  the page is long. This ask is the first that allows a cut.
- **He loved the eight bars**: *"I love the Last 8 pay weeks chart, let's keep that."*
- **He turned down**: the six buckets as a page of their own, a three stop walk as the opening,
  a one sentence lever under the slider, a seven row list of the other links' levers, and the
  four usual fixes under the dial.
- **Its own third pass said**: *"The calls are the product; everything else is a reading."* It
  also named Friday as the missing half of the loop, and two cash figures on one page as a
  defect.

## Today's page, measured

Walked 2026-11-10 in a local preview as the dev account, at 1440 × 900 and 375 × 812. The counts
measure the page, not the company.

| | Desk | Phone |
|---|---|---|
| Height | 5.2 screens | 13.7 screens |
| First screen | 584 words, 88 numbers | 163 words, 33 numbers, no stage |
| Whole page | 2,597 words, 414 numbers | the same |
| The press that records the call | 1,027 words and 124 numbers come first | 5 screens down, 34 px tall |

- **Three stories, one under the other.** The rule line says *find the slowest step*. The panel
  under it says *what we maximize*. The oldest third, at the bottom, is about cash and net
  position. Section 1 of the mock-up draws the scroll in bars, coloured by drawing.
- **The same thing, many times.** 27 figures are printed in two or more sections. Six sections
  ask for the hours to be approved, five for the percents, three for prices, three for the
  finished work to be billed.
- **Five lists of things to do**: the piles on you, the desk's moves, the usual fixes, *This
  week*, *Fix the reading*.
- **Four readings of "are we making money"**, with different signs on the same day: the week's
  contribution, the daily profit rate, net position's change and profit on paper. The Oct 10
  redraw said the daily rate reads approved hours only and shows a loss when hours wait. The card
  stayed.
- **The longest block is at the very bottom**: bills due and receipts expected, 2.1 phone screens.
- **The Monday sheet** says *one screen*. It is 3.1 screens on a phone, with 88 numbers.
- **Phone presses**: 42 of 61 are under 36 px tall.

## Is the page's own loop used?

Read 2026-11-10 through the dev seat.

- **`bridge_calls`: 0 rows.** The page itself reads *No call yet*. Card #190 found the same in
  late October. The call shipped on Oct 11. Five Mondays have passed.
- **The weekly email has never been sent.** `bridge_weekly_sheet_on_v1` is `false` and
  `bridge_weekly_sheet_last_run_v1` is empty. It shipped on Oct 26.
- **One account has opened the page**: a dev, on 23 days in 90, about 1,065 minutes in
  `user_app_activity_page_daily`. The long days are the days the page was being built (Sep 3,
  Sep 11, Oct 25 to 27, Oct 30, Nov 2, Nov 9), and a preview walk by a session signs in as that
  account, so some of those minutes are sessions like this one. That account was on the page on
  three of the five Mondays and recorded no call.
- **The page was dev only until v2.6763** (2026-11-08). The owner's role can open it and record a
  call since then. No visit by it is on record yet.

So the loop has never run. Three reasons are visible on the page: the press is buried, a call
asks for a name typed on every move, and a name typed there reaches no one.

## Three stories, drawn

`mockup.html` beside this card: made-up figures, the app's token names, a Light and Dark switch.
Each story is its first screen on a phone and at a desk, then what sits behind its doors.

### A · One decision a week (frames A1 to A4)

Three numbers say where we stand: earned last week, cash's low point against the floor, the
slowest step. One card names the step and proposes two or three moves, each with a person and a
door. One press makes it the week's call. On Friday the same card asks whether it moved.

- **Leaves the scroll**: everything else, behind three doors. *The flow* holds the five stages,
  their desks, the dial and the usual fixes as *Try a change*. *Money* holds cash, bills,
  receipts, net position with the truth check inside it, and what is owed. *People* holds
  Vectors, the day grid and crew hours. *Soft numbers* is one list in place of *Fix the reading*
  and the piles. The Monday sheet retires as a view, because the first screen is the sheet.
- **Reuses**: `buildStageFlow` for the step, `callForWeek`, `fridayAsks`, `buildScorecard`,
  `streakFor` and `moveDone` for the call and Friday, `LINK_DESK`'s move presets and
  `buildThisWeek` for the moves and their doors, `buildHeadline` for the bars, `cashLight` and
  `buildCashForecast` for the cash tile, `buildReadingGaps` for the soft numbers.
- **New**: one kernel that builds the first screen, and its component.
- **Costs**: M · M · S. No migration.
- **Its risk**: it makes the one thing nobody has used the whole page.

### B · Cash first (frames B1 to B3)

The page opens on the day cash goes under the floor. Under it are the few moves that change that
day, each one marked *enough*, *not alone* or *December*.

- **Leaves the scroll**: the weakest link, whole, to a door named for what it answers: is enough
  work coming after these eight weeks. Net position and People each get a door. The bills and
  receipts lists shrink to the next 14 days.
- **Reuses**: `buildCashForecast`, `receiptsConfidence`, `carryingDay`, `buildCashPanel`,
  `loadMercuryCash`, the Collect desk's what-if.
- **New**: a kernel that finds the day, and runs the forecast again with one move applied.
- **Costs**: M · M · S. No migration.
- **Its risk**: it stands on the bank's balance being the whole bank, and most of what the
  window expects is late money the page assumes will land. The loudest number would be the
  softest. It never looks past eight weeks. In a good month it has nothing to say.

### C · The flow as one picture (frames C1 to C3)

The five steps drawn as one line of pipe. A section is as wide as the dollars it moves in a week.
The narrowest is lit. Bars under it show the weeks of work that wait in front of each section. A
tap opens the section's desk.

- **Leaves the scroll**: the five cards become the picture. The dial becomes a drag on a
  section. Money sits at the bank end of the pipe. People sits behind the earned number.
- **Reuses**: `buildStageFlow`, `todayPace`, `applyDial`, the five desks.
- **New**: a geometry kernel and an SVG in two shapes, across at a desk and down on a phone.
- **Costs**: L · M · S. The costliest, and the easiest to get wrong.
- **Its risk**: a picture shows where and tells no one what to do. Two of its five sections,
  Market and Sales, have no pile to draw. On a phone it fills the first screen and the words
  beside it do the work.

## The pick (frames P1 to P3)

The owner, 2026-11-10, on the frames: *"this is the right way to look at it. Please help me build
it."* The pick is the direction.

**A is the story, with two borrowings.**

- **From C, one strip.** The pipe as a single line in place of five cards of about seventy words
  each. Where we stand should be seen, not read. As a strip it costs one line on a phone.
- **From B, one rule.** When the forecast goes under the floor inside the eight weeks, the cash
  tile leads, the first moves are cash moves, and the slowest step is the move after them (frame
  P2). The page's two constraints already say this. Nothing on it acts on them.
- **One thing none of the three had: the call reaches people.** Each move on a recorded call
  lands in its person's *Needs you*, with its door, and clears when the number moves. Today a
  name is a word in a box.

Why A: the page's trouble is that it has readings and no reader. A is the only story that asks a
person to do something and then asks whether it worked. B and C are better readings.

The pick's first phone screen (P1) holds 139 words and 22 numbers, with the step, two moves and
the press. Today's holds 163 and 33, with none of them. Its desk screen (P3) holds 256 words and
40 numbers against 584 and 88.

## The second look: is this the best we can do?

What could still be wrong with the pick.

1. **The call is what has gone unused, and the pick makes it the page.** The bet is that it went
   unused because it was buried, dev only, and reached no one. The test is four Mondays. If the
   call is still unpressed, the ritual is the problem, and the page falls back to three numbers
   and one list.
2. **"Earned last week" is new.** The page leads with this week so far, which is nearly empty on
   the Monday the call is made. The last full pay week is the fairer number. It changes a figure
   the owner chose, so it is his call.
3. **The October choices.** He turned down a three stop walk as the opening. The pick is one
   screen, not a walk. He moved the four usual fixes out from under the dial. Here the fixes and
   the dial leave the first page together.
4. **Two moves on a phone, three at a desk.** A fourth is a list again.
5. **A budget, held by a test.** The first screen's words come from one kernel. A unit test can
   hold a phone's first screen to 150 words and 24 numbers, the way `plainWords.ts` holds a guide.
6. **The cash rule needs the bank answer.** Until the owner says the bank read is the whole
   bank, the cash tile shows and does not lead.

### What I would cut even if nothing else changed

Each is small and stands alone.

1. **The Daily profit rate card.** It shows a loss beside a headline that shows a gain.
2. **Four of the five lists.** One list, each row saying what it moves.
3. **The truth check as its own panel.** It explains the net position line and belongs inside
   that line's *Break it down*.
4. **The bills and receipts lists on the page.** Show 14 days. Keep the rest behind the chart.
5. **The owner box on every move.** Fill it from who did that work, and let a tap change it.
6. **The Monday sheet as a second view.** A first screen that fits needs no sheet.

## The plan, for the pick

| PR | What | Touches | Size |
|---|---|---|---|
| 1 · shipped v2.6832 | **The first screen.** A kernel builds the three tiles, the proposed call with its moves, people and doors, the cash-leads rule and Friday's state. Drawn above the page as it is, so nothing moves yet. A budget test and the plain words test hold its sentences. | `src/lib/bridge/weekCall.ts` + test, `BridgeWeek.tsx` + render smoke, `Bridge.tsx` | M |
| 2 · shipped v2.6840 | **The doors.** The scroll becomes *The flow*, *Money* and *People*, with *Soft numbers* as one list. The six cuts above. | `Bridge.tsx`, `softNumbers.ts` + test, the guide *read the Bridge* | M |
| 3 · shipped v2.6847 | **The strip of pipe.** A geometry kernel and one SVG, with words for a screen reader. A tap opens the desk already built. | `flowStrip.ts` + test, `BridgeFlowStrip.tsx` | S |
| 4 · shipped v2.6864 | **The call reaches people.** A move carries its person's id. Each person reads their own moves in *Needs you*. One migration: a function that hands a caller only their own moves, since office roles cannot read `bridge_calls`. | migration + its doc page, `calls.ts`, the Needs you card | M |
| 5 · shipped v2.6888 | **The Monday email is the first screen.** `?view=monday` retires. The mail carries the screen and a link to make the call. The function is redeployed. | `mondaySheet.ts`, `bridge-weekly-sheet`, `docs/EDGE_FUNCTIONS.md` | S |

PR 1 ships by itself and is the cheapest way to learn whether the bet is right.

## How to verify

- **The frames**: add a gitignored entry to `.claude/launch.json` that runs
  `python3 -m http.server 8763 --directory to-dos/bridge-one-story`, start it, open
  `http://localhost:8763/mockup.html`. Add `?v=2` after an edit, since the pane caches the page.
- **The page**: `http://localhost:5173/dev-login?as=1&to=/bridge` on the dev server. It reads
  prod. Press nothing that records. A walk adds to the page minutes as the dev account.
- **The counts**: numbers are matched as `$?\d[\d,.]*(k|M|h|%|d)?` over the page's text. The
  first screen is every text node whose box crosses the top 900 px at a desk, or 812 on a phone.
- **The loop**: `bridge_calls` and `user_app_activity_page_daily` (page `bridge`) through the dev
  seat's `read_rows`, and the two `bridge_weekly_sheet_*` rows of `app_settings`.

## Found in passing, not fixed

- The page's loading line still ends *Dev only* (`Bridge.tsx`). The owner opens it since v2.6763.
- The Monday sheet's header says *one screen, three lights, five moves* and runs to 3.1 phone
  screens.
- The typed cash figure still in `app_settings` is dated 2026-09-03. It is only the fallback.

## The calls that are the owner's

1. **The story.** Answered 2026-11-10: the pick.
2. **Is the bank the page reads the whole bank?** Answered 2026-11-10: yes, and he wants each account's balance, since he sometimes counts *Accounts Payable* in cash and sometimes does not. Shipped as v2.6838.
3. **The first number.** Earned last week, the last full pay week. Or this week so far, as today.
4. **Who a move reaches.** Answered 2026-11-10: each named person gets the move in their
   *Needs you*. Shipped as v2.6864.
5. **The Monday email.** Answered 2026-11-10: yes, on, to the owner and the devs, carrying the first screen. Shipped as v2.6888.
6. **The cuts.** Answered 2026-11-10: yes, with the doors. Shipped as v2.6840.
7. **Who else opens it.** Owner and dev today. The reason given was that the week's call named office people who cannot see the page. The call came off the page in v2.7105, and its Needs you line with it, so that reason is gone. Whether anyone else opens the page is still his word.

## Where it stands

Drawn 2026-11-10 and chosen the same day. PR 1 shipped as v2.6832 (`docs/recent-features/v2.6832.md`): the first screen sits above the page as it was, and the tile the frames call *Earned last week* reads *Made last week*, since the number is earned less wages. On a phone the record press is on the first screen and the three doors sit just under it until PR 2 takes the Monday sheet's row out of the header. v2.6838 (`docs/recent-features/v2.6838.md`) answered his call 2: the cash rule is on, and under the cash chart every bank account is listed by its Mercury name with a switch for whether it counts as cash on hand. The floor, the typed cash and the account choice saved for a dev only until v2.6964 (`docs/recent-features/v2.6964.md`), which lets the owner's role save all three. PR 2 shipped as v2.6840 (`docs/recent-features/v2.6840.md`): the first screen is the whole page, the rest sits behind The flow, Money, People and the soft numbers, and the six cuts are made. The three resources stay whole behind The flow for now. After PR 2 the owner asked whether the cuts took tools worth keeping. A second sheet, [`dig-ins.html`](dig-ins.html), draws the three pieces the cuts removed outright put back behind a press (profit after overhead under the eight week chart, a dollar size on the usual fixes with the bids due, every move for a step on its desk) and a note on the call, each before and after. He said yes to all four the same day, and they shipped in the same PR. PR 3 shipped as v2.6847 (`docs/recent-features/v2.6847.md`): the strip of pipe is on the first screen. The frames drew the narrowest section lit; on the real numbers the step with the most weeks waiting is not always the one that moves the fewest dollars, so the strip draws both, the width for the dollars and a block on top for the weeks, and lights the page's reading. PR 4 shipped as v2.6864 (`docs/recent-features/v2.6864.md`): the chip on a move picks an account, the person reads the move on their Needs you card and presses Done, and the Bridge says who marked it. Two things differ from the plan's row: the Done press is there so a finished move leaves the card without waiting for the number, and `calls.ts` was not touched, since it is copied to the edge functions and the account rides in the same jsonb. PR 5 shipped as v2.6888 (`docs/recent-features/v2.6888.md`): the weekly email is the first screen, the tiles, the strip drawn as a table since a mail app draws no SVG, and the call with its moves. It leaves out the accounts he left out of cash, and its one press opens the Bridge, since a mail records nothing. He said to switch it on, so it goes out on Mondays at 6 AM Central. The page's own *Email me this sheet* function had no caller after PR 2. v2.6902 retired it with the old sheet's kernel, and the Team emails page now shows the weekly email as the first screen. #192's two yes-or-no writes are untouched by this card: its desks
sit behind *The flow* in every story.

## The four items left open, looked at 2026-11-11

A third sheet, [`open-items.html`](open-items.html), draws each as the page is and as it would be, with a pick.

| Item | What the look found | The pick | Where it stands |
|---|---|---|---|
| His call 3, the first number | Built as both: *Made last week* from Sunday to Thursday, *Made this week so far* from Friday (`madeTile` in `weekCall.ts`). Nobody had said yes to that. | Keep it as built. | Open: his word. |
| His call 7, who else opens it | Half solved by v2.6864: a named person reads their own move on Needs you, not the step or the other moves. No call has been recorded, so nobody has been named. Opening the page to a controller is one migration over the wage and pay stub tables, and RLS would hide rows without an error. | Leave it to the owner and the devs. If people ask for the rest of the call, show the whole call on Needs you. | Open: his word. Since v2.7105 the page keeps no call and Needs you has no Bridge line, so the half solved by v2.6864 and the pick's second sentence no longer hold. |
| Profit after overhead reads recorded time | The breakdown reads approved hours and the headline reads recorded time. The warning's *with them* figure adds what the waiting hours earn and leaves out their wages. The page already holds every recorded hour, so the loader need not change. | Build it on the page's side. | Built in PR #7710: today's approved figures with what the waiting hours earn and cost added, so nothing moves when no hours wait. |
| The floor, the typed cash and the account choice | Confirmed dev only: no policy named the three keys. The floor had never been saved. | Build it first, before the first Monday email. | Shipped as v2.6964. |
