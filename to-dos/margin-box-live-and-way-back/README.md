---
name: "Pricing's margin box: every step moves the figures, and one press goes back to the price she started from"
number: 508
group: close
status: asked 2026-12-08 (UTC) in the managing session of run 29 · studied the same day from the code, read only · the person said "Yes, build it" at the card's picks · the card and a mock-up written · all three PRs built 2026-12-08 as v2.9574, v2.9578 and v2.9582 · walked on the live site 2026-12-09, three findings (1067, 1068, 1069) · 1067 mended as v2.9593 and 1069 as v2.9595, both closed by their second looks · 1068 mended in PR #11169, in the merge queue · left: the look at 1068's mend
summary: >
  An estimator stepped the margin on Bids → Pricing and nothing else moved. Then she could not
  find her way back to the price she started from. The slider in the solver ring is live, and the
  number box beside it is not: its steppers wait for Enter. The box opens at 45 on every bid,
  whatever the bid is priced at, so her first touch proposed a much lower price. Under those
  drafts her own saved price was printed nowhere, and the press that returns to it is called
  Discard. This card makes every step live, opens the box at the bid's own margin, marks draft
  figures as drafts, and names the price she started from with a press that goes back to it.
next: The look at the mend of finding 1068 on a ZZ Test bid with labor and no takeoff, once PR #11169 is live. Then delete the folder.
ask: owner · look · Step the margin on a bid, press Apply, then press Back to $… and open History.
ver: v2.9574 · 9578 · 9582
size: M as a train of three (S · S · M)
blocker: A walk in the live app. The build session had no sign-in, so it tested the code and drew the strip, and never ran the app.
opinion: your call — the code is done and tested, and the first walk on a live bid is yours
mockup: "`mockup.html` in this folder. The solver ring in three states: as opened, mid-change with the live figures, and after Apply with the way back. Desk width and 375 px. Every name and figure on it is made up."
---

# Pricing's margin box: live steps and a way back (#508)

## The ask

The person running the managing session of run 29, 2026-12-08 (UTC), passing on an estimator's two notes with two screenshots of Bids → a bid's Pricing tab:

> When I click the margin up and down I want the corasponding numbers to change automatically

> Once I changed the margin I wasn't able to go back to my go price

and asking:

> how can we improve the app to accommodate her?

A study answered with three options for each note and a recommendation. Asked *Build the three-PR train with my picks?*, the person answered:

> Yes, build it

## What is wrong today

The panel is the solver ring on the Pricing workbench: `src/components/bids/BidsPricingTab.tsx` (the ring's render, `runWorkbenchSolve`, `applyWorkbenchPreview`) over the kernel `src/lib/bids/pricingWorkbenchSolver.ts`.

1. **The slider is live and the number box is not.** The slider calls `runWorkbenchSolve({ marginPct })` on every step. The box's `onChange` only sets `wbMarginPct`. The solve runs on Enter or on blur. A click on a stepper moves nothing else.
2. **The box always opens at 45.** `useState(45)`. Nothing reads the bid's own margin into it. The only sync is after a target-total solve.
3. **Two margins share one word.** The box is the margin on the costed rows. The MARGIN tile is the whole bid, where a row with no cost counts as all profit. On a bid with much revenue on rows with no cost the two are far apart, and one step barely moves the tile.
4. **Under drafts the saved price is printed nowhere as a price.** The figures row, the open price's card (which says *the GC sees this*) and "or total" all read the effective total, drafts included (`workbenchEffectiveTotals`, `cardRevenue`). The saved total shows only inside the *Kept on the bid as its priced margin* line.
5. **"or total" follows a margin solve and nothing else** (v2.2403). A typed price saves itself and moves the bid, and the box keeps the older total.
6. **The way back exists and does not say so.** Before Apply it is **Discard**. After Apply it is **History**, then **Undo** on the line of changed prices. "Go price" is not a term in the app, the glossary or the guides.

Why the solver is two steps, and why that stays: a solve re-prices many rows at once, and those are the prices the letter, Share, Print and CSV read, so a solve waits as drafts until Apply (v2.2203, v2.2354, v2.2379). A single typed price saves itself (v2.2373). This card removes the Enter step between the box and the drafts. It does not remove the drafts.

## The decision

The picks below are the study's, and the person's "Yes, build it" answered them as offered.

1. **"Go price" means** the saved price as it stood when she first moved the margin. Rejected for now: a price she marks on purpose (see *Later*).
2. **The box opens** at the bid's own margin on the costed rows in the solve's scope, rounded and held to 1 to 95. It opens at 45 only when no costed row has a price. With drafts restored from an earlier sitting it opens at the drafts' margin.
3. **Steppers and arrow keys solve at once. Typed digits solve after a short pause**, so a 6 on the way to 60 is never solved. Enter still solves at once.
4. **The open price's card keeps the saved price under drafts**, with the draft beside it as *draft $… · not applied*.
5. **Back after Apply is one press that writes.** History holds the Undo. It does not load the old prices as drafts for a second Apply.
6. **The way back is kept** until the bid is sent or she presses it.
7. **Solve stays**, since a typed total still needs Enter or Solve.

Rejected: keeping the Enter step with a hint (it does not give her what she asked for), and writing on every step with no drafts (every tick would write every costed row to the live bid).

## The mock-up

`mockup.html` beside this file. Three states.

- **As opened.** The box reads the bid's own margin. The slider's label reads *Margin on costed rows*. A line under the controls names where the bid stands: *This price is $80,000.00*, *60% on the 24 costed rows*, *75% on the whole bid*.
- **Mid-change.** Each tile says *draft* in its label with *was …* under the figure. "or total" reads the live total. The card on top keeps the saved price with *draft $70,000.00 · not applied*. The line reads *Drafts. Nothing is saved yet.*, *You started at $80,000.00*, *60% on costed rows*. The control is *24 drafts*, **Apply 24**, **↩ Back to $80,000**. A mark on the slider's track shows where she started.
- **After Apply.** The line reads *Applied.*, *You opened this price at $80,000.00*, *60% on costed rows*, with **↩ Back to $80,000**. The toast reads *24 prices applied. The price is now $70,000.*

The exact words:

| Where | Words |
|---|---|
| The slider's label | Margin on costed rows |
| The press, before and after Apply | ↩ Back to $80,000 |
| The line, as opened | This price is $80,000.00 · 60% on the 24 costed rows · 75% on the whole bid |
| The line, under drafts | Drafts. Nothing is saved yet. · You started at $80,000.00 · 60% on costed rows |
| The line, after Apply | Applied. · You opened this price at $80,000.00 · 60% on costed rows |
| The toast after Back | 24 prices put back. The price is $80,000 again. |
| A row added since | 2 rows added since keep their prices. |
| The box on a bid with no costed row | No row has a cost yet, so there is nothing to solve. |

## Where it plugs in

- `src/components/bids/BidsPricingTab.tsx`: the margin box (`wbMarginPct`), `runWorkbenchSolve`, `wbTargetTotalInput`, `previewControl` (the drafts, Apply, Discard), `applyWorkbenchPreview`, `setAndStashWbPreview`.
- `src/lib/bids/pricingWorkbenchSolver.ts`: `solveWorkbenchPrices`. Unchanged. One pass of arithmetic over the bid's rows, which the slider already runs on every tick of a drag.
- `src/lib/bids/workbenchEffectiveRows.ts`: `workbenchEffectiveTotals` gives the draft figures. The *was* figures are the same totals over the saved prices alone.
- `src/lib/bids/workbenchSolveScope.ts`: the base, one alternate or the whole bid. The opening margin reads the same scope.
- `src/lib/bids/workbenchPreviewStash.ts`: the drafts' local storage, per price. PR 3's kept prices sit beside it.
- `src/components/bids/PricingCardsRow.tsx`: the open price's card.
- `src/lib/bids/bidActionHeader.ts`: `BID_ACTIONS`. PR 3 adds one for the Back press, so History reads it as one line.
- `src/content/help/price-a-bid-with-the-workbench.md`: the guide.

New, all pure with tests: a kernel for the opening margin and the step rule (PR 1), the *was* totals and the line's words with each value marked by `val` (PR 2), the kept opening price with its reader and writer (PR 3).

## The plan

| PR | What | Size |
|---|---|---|
| 1 | The box solves on every step: steppers and arrow keys at once, typed digits after a short pause. The box opens at the bid's own margin. "or total" reads the live total whenever she is not typing in it. The guide says so. | S |
| 2 | Drafts say they are drafts: *draft* and *was …* on the tiles, the slider's label, the line under the controls, the card keeps the saved price, Discard becomes **↩ Back to $…**. Values in place. | S |
| 3 | The opening price kept on the device per price, from the first solve that touches it. **↩ Back to $…** after Apply writes the kept prices back under one History action. Rows added since keep their prices and are named. The mark is dropped at send and after Back. | M |

No migration and no edge function. Each PR ships its release note, its fragment and its guide change.

## How to verify

On a ZZ Test company's bid with at least a few costed rows and one priced row with no cost, at 1280 and at 375:

1. Open the solver. The box reads the bid's own margin, not 45, and the line names the price.
2. Click the stepper once. Revenue, Profit, Margin, Multiple and "or total" all move, and the drafts appear. Type a two-digit margin slowly: the first digit alone is never solved.
3. Type a price on the row with no cost. "or total" follows.
4. Press **↩ Back to $…** under drafts. The drafts go and every figure is the saved one again.
5. Step again and press Apply. The line names the price she opened at. Press **↩ Back to $…**. The prices are the opening ones, and History shows one line for it with an Undo.
6. Reload between 5's Apply and its Back. The way back is still there.

Gotchas: the solver rounds each unit price up to $5, so a margin and its total never match to the cent. A pinned row, a fixed-price row and a percent row are held by the solver, and Back must not write them. A sent bid's prices are locked, so the ring's presses stay refused there.

## Later

A go price she keeps on purpose: a press **Keep as go price** that copies the price into a private price card, which the app already has. It would follow her to any device. Worth a card of its own only if the estimator says the go price is a number she sets, not the one she happened to start from.

## Where it stands

**PR 1 is built, v2.9574.** The box solves on every step, opens at the bid's own margin, and "or total" reads the live total. Its rules are `src/lib/bids/marginBox.ts`. Two things it settled that the picks left open: leaving the box solves only a margin she typed, so tabbing through it makes no drafts, and Solve with no total typed prices at the margin in the box. Discard also puts the box back on the bid's own margin. The live walk found the pause solved one digit left alone (finding 1067): v2.9593 holds the pause to two digits or more, and Enter or leaving the box solves one digit.

**PR 2 is built, v2.9578.** The tiles say *draft* with *was …* under them, the line under the controls names where the price stands, the open price's card keeps the saved price with the draft beside it, and Discard is **↩ Back to $…**. Two things moved from the mock-up: the slider's label sits above its track, so a phone keeps the track's width, and the drafts control folds onto a second line inside its own border at 375 px. The strip was drawn from the real component over the render test's bid at 1280 px and 375 px. 
**PR 3 is built, v2.9582.** The first solve keeps the price she opened at on the device, per price. After Apply the line reads *Applied.* and names it, with **↩ Back to $…** beside it. One press writes each row's typed price back under the tag `price-back`, and Apply's writes carry `price-apply`, so History captions each as one line. It keeps a row's own typed price, not its price: a row that read the book reads the book again. Rows added since keep their prices and the message counts them. The way back goes after a clean Back, when unapplied drafts are dropped, and at send.

**The walk was made on 2026-12-09**, by the browser walker of run 30 on a ZZ Test bid on the live site. It found three things, each mended in a small change of its own.

- **Finding 1067**: one digit typed in the margin box and left alone was solved by the pause. v2.9593 holds the pause to two digits or more. Closed by its second look.
- **Finding 1068**: the figure for rows with no cost named the whole price. The Workbench had two rules under one name, *no cost at all* and *no takeoff cost*. PR #11169 makes the solve's chip sum the rows it counts and names the takeoff on the kept-margin line and in *Can't be scored*. No figure moved, and the scoring rule is as it was. Its look is owed.
- **Finding 1069**: after History's Undo of a Back the line *Kept on the bid as its priced margin* kept the old stamp. v2.9595 has the tab hear History's put back and stamp again once the prices land. Closed by its second look.

One call nobody has made, met in 1068: whether a bid costed by labor alone, with no takeoff, should be scored. Today it is held, as before.

**Before the walk, as the card stood:** no session had run this in the app. The step rule was tried in a real Chrome, and the strip was drawn from the real component. Steps 5 and 6 of *How to verify* are the ones no test can stand in for: that History shows the Apply as one line, that its Undo puts every price back, and that Back survives a reload.

The study read the code and did not run the app. That History shows an Apply as one line with one Undo is read from the History kernel's grouping rule (`src/lib/bids/bidHistory.ts`), not from a live bid: PR 3's builder checks it on a ZZ Test bid first.
