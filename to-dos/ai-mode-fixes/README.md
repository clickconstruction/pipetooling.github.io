---
name: "AI mode on Bids: point at the bids that need someone, and mend what the review found"
number: 517
group: ready
status: asked 2026-12-17 · AI mode (v2.9830) read and walked the same day on live bids, with every write refused · 21 findings, 11 of them bugs, 10 of those reproduced · the mock-up drawn · pick 1 answered the same day, as recommended · PR 1 built as v2.9847 on `claude/ai-mode-right-bids` (findings 1, 2, 11 and 12) · PR 2 built as v2.9848 on `claude/ai-mode-honest-reads` (findings 3 and 6) · PR 4 built as v2.9850 on `claude/ai-mode-open-bid` (findings 7, 8, 9 and 20) · pick 3 answered the same day, *Yes, remember it* · PR 3 built as v2.9851 on `claude/ai-mode-keep-place` (findings 4, 5 and 10) · PR 5 built as v2.9852 on `claude/ai-mode-board-look-b2dcb8` (findings 16 to 19 and 21) · pick 2 answered the same day, *Everyone sees all bids* · PR 6 built as v2.9855 on `claude/ai-mode-phone-details-791ea7` (findings 13 and 15) · PR 7 is next, in the same session
summary: >
  AI mode lists the open bids of a trade and says what each one needs next. The review made 21
  findings. PR 1 mended the first four: "Needs your attention" holds the bids the robot cannot start,
  and the next step is right and opens what it names. PR 2 made the board say what it could not read.
  PR 3 keeps a person's place and remembers the mode. PR 4 mended the open bid: a phone shows it whole,
  Escape always closes it and it has one way back. PR 5 gave the board its filters, the GC, the amount, the
  address and lateness in words. PR 6 opens the details over the list on a phone and gives the drawing the
  screen. Still open: Plans lacks Human's tools. This card holds the findings with the file
  and line of each, the three picks that are a person's, and a train of seven small PRs.
next: PR 7, plan tools (finding 14), once PR 6 merges. It is the last one and retires the card.
size: M · one PR left of seven (M)
blocker: None. All three picks are answered. PR 7 starts from a main that holds v2.9855.
opinion: build — one ordinary PR is left
---

# AI mode on Bids: the review's findings (#517)

## The ask

2026-12-17, the person at the keyboard:

> Can you please look at bids, and the new human/ai mode, Can you look through AI mode and look for
> any bugs or things that we should change to make it better visually, make it work better for the
> user, or anything like that?

Then, with the report in hand:

> Can you save all of these changes to a punch list card So that any session can pick it up?

## Where it stands

PRs 1 to 6 are built as v2.9847, v2.9848, v2.9851, v2.9850, v2.9852 and v2.9855, and their findings are struck below. PR 7 is left. Read the
line numbers as of v2.9830.

The drawing is [mockup.html](mockup.html): the board, a phone, the open bid and a failed read. Every
bid in it is made up.

## What AI mode is made of

| Piece | Where |
|---|---|
| Which bids show, their group, their next step, their order, the filters and the words for lateness | `src/lib/bids/aiBoard.ts` (`onAiBoard`, `priority`, `nextStep`, `describeBid`, `orderRows`, `inFilter`, `aiDue`) and its test |
| The list and the details beside it, or over it on a phone | `src/components/bids/AiBidBoard.tsx`, `AiBidSheet.tsx`, `aiBoard.css` |
| One bid, full screen, around the ordinary tabs | `src/components/bids/AiBidWorkspace.tsx` |
| Plans | `src/components/bids/AiBidPlans.tsx`, `aiPlans.css` |
| The switch, the open bid and the address | `src/pages/Bids.tsx` (`aiMode`, `workspace`, `openWorkspace`, `selectBidAndSyncUrl`) |
| The robot's line and its groups | `src/lib/bids/robotLine.ts` (`none`, `working`, `waits`, `done`, `blind`, `left`) |
| Astra's line | `src/lib/bids/astraFleet.ts` (its `press` is always `null`; `astraAsks` says what it waits for) |
| The progress reads | `src/hooks/useBidFlowFacts.ts`, `src/lib/bids/bidFlow.ts` |
| The robot's questions | `src/hooks/useBidRobotLayer.ts` |

Docs: the *AI mode* section of `docs/BIDS_SYSTEM.md`. Guide: `src/content/help/read-the-bid-board.md`.
Both change with any PR here that changes what a person sees.

## The bugs, worst first

All were reproduced in the app except 11, which was only read in the code. S is a few lines, M is one
ordinary PR.

**1. ~~"Needs your attention" holds the wrong bids (S).~~** Done in v2.9847. `aiBoard.ts:64`, `priority`.
On the day of the review the board said 1 bid needed attention, while 11 of its 20 plumbing bids said
*No robot can start*. Those bids have the line's group `none`, which `priority` does not count. A bid
whose robot price is sealed has the group `blind`, which it does count, though nobody can act on it
until the bid is sent.
*Mend:* count a `none` line that carries the press `needs`. Do not count one with no press: that is
*No robot yet*, or a trade the robot does not bid. Drop `blind` unless a question is open. This is
pick 1 below, and it is answered.

**2. ~~The next step is often wrong (S).~~** Done in v2.9847. `aiBoard.ts:106`, `next` in `describeBid`.
16 of 20 bids said *Confirm deadline*, and 9 of those had no deadline at all. A bid due the next day
with no plans said *Send RFQ*, because the plans step in `bidFlow.ts` is done by the Drive folder link
alone. Every Astra item that waits on a person says *Review status*, an answer and a draft alike,
because `astraFleet.ts:118` gives no press.
*Mend:* ask in this order. An open question, then what stops the robot (*Add plans*), then what Astra
waits for in its own words, then the next step of the bid. A missing or past date belongs in the date's
own words (finding 21) and is the next step only when nothing else is left.

**3. ~~A failed read looks like good news (M).~~** Done in v2.9848. `useBidRobotLayer.ts:139`, `useAstraSurface.tsx:39`,
`useBidFlowFacts.ts:60`.
With the robot's reads refused, the board said *0 need attention* and showed no error. With Astra's
read refused on a Refresh, the count fell from 4 to 1 without a word, and only a dev is ever told. With
the progress read refused, bids with a date ahead say *Check progress*, with no reason and no Retry.
*Mend:* each hook hands back its failure, worded by `formatErrorMessage`. The board says which part
could not be read and offers Retry, and it does not print a count it could not read.

**4. ~~*Back to board* loses your place (S).~~** Done in v2.9851. `Bids.tsx:2187`.
The board is `hidden` while a bid is open, so the page shrinks and the scroll goes to 0. Scrolled to
1,166 px, both ways out came back to the top, and the focus fell to the page body.
*Mend:* keep the scroll when a bid opens, put it back on the way out, and focus the row it came from.

**5. ~~The mode and the way back are forgotten (M).~~** Done in v2.9851. `Bids.tsx:248`, `Bids.tsx:845`, `Bids.tsx:875`.
A reload, or leaving Bids, returns to Human. A reload inside an open bid lands in Human's tab. The
browser's Back leaves Bids, because every change of the address uses `replace: true`. Switching to
Human and back clears the search and the estimator.
*Mend:* carry the mode and the open bid in the address, push one entry when a bid opens, and remember
the mode as pick 3 says. Keep the filters above the component that unmounts.

**6. ~~*Refresh* does not read the robot's questions again (S).~~** Done in v2.9848. `Bids.tsx:2190`.
It reads the bids, the files and Astra. A question answered elsewhere still showed after a press.
*Mend:* hand `loadRobotQuestions` out of the hook and call it there too.

**7. ~~Counts and Labor are cut off at both edges on a phone (S).~~** Done in v2.9850. `aiBoard.css:366`.
At 375 px the tab's content ran from 2 px left of the screen to 10 px past its right side. Human mode
fits. The ordinary tabs expect the page's own padding, and the workspace gives them 6 px.
*Mend:* give `.aiTabBody` the padding the page has at that width.

**8. ~~Escape stops working after a press on an empty area (S).~~** Done in v2.9850. `AiBidWorkspace.tsx:63`.
The press moves the focus to the body, and the listener only hears keys from inside the workspace.
*Mend:* take a key whose target is the body while the workspace is on top, or give the root
`tabIndex={-1}` so the focus stays inside.

**9. ~~*Tell the dev* covers the open bid (S).~~** Done in v2.9850. `aiBoard.css:269`.
The button hides the foot of the sheet index and the lower left of each tab. Pages leave room through
the `--tell-the-dev-reach` variable, and the workspace does not read it.
*Mend:* leave that room in the workspace too.

**10. ~~A link to a bid selects nothing in AI mode (S).~~** Done in v2.9851. `AiBidBoard.tsx`, `choice`.
Already in AI mode, a change of `bidId` in the address shows nothing on the board. This was tried by
changing the address, not by a real link.
*Mend:* select the bid the address names, and scroll to it.

**11. ~~A bid still owed to a second GC drops off (S, read in the code only).~~** Done in v2.9847, held by
tests; no live bid was like this. `aiBoard.ts:53`,
`onAiBoard`.
A bid sent to one GC and still owed to another leaves AI mode. Human keeps it (`teamTask` in
`teamBoard.ts`). No live bid was like this on the day.
*Mend:* use Human's rule, with a test.

## What would make it work better

- **12. ~~The next step opens the thing it names (M).~~** Done in v2.9847. Today a press only selects the bid (`onClick={() =>
  show(row)}`). The doors exist: the edit window opens on the plans field through `openEditBid(bid,
  { focus: 'plansLink' })`, and the questions open through `robot.onOpenNeeds(bid)`. A step with a tab
  opens that tab.
- **13. ~~The details open as a sheet on a phone (M).~~** Done in v2.9855. They sit under the whole list, so one press
  moved the page about 4,300 px. A sheet over the list keeps the place.
- **14. Plans gets Human's plan tools (M).** `BidPlansPanel.tsx` searches the words on the sheets, shows
  the schedules and asks the robot. AI mode searches sheet names and numbers only. With no drawings
  it says to go back and edit the bid, and offers no button.
- **15. ~~More room for the drawing on a phone (S).~~** Done in v2.9855. The links, the sheet index and the controls take the
  top 45% of the screen. Fold the index and the links behind one button.
- **16. ~~One line that says what the mode is for, and filters (M).~~** Done in v2.9852. For example: *Open bids, sorted by
  what needs you. Nothing here starts a robot.* Filters: Needs you, Robot working, Past due, My bids,
  each with its count. The count in the header must follow the filter, which it does not today.
- **17. ~~The GC, the amount and the address come back (S).~~** Done in v2.9852. The list shows no GC and no amount, and the
  search finds nothing by address.

## What would make it look better

- **18. ~~Headings and the selected bid look different (S).~~** Done in v2.9852. Both use the same pale blue
  (`aiBoard.css:154`), so a heading looks like part of the row above it.
- **19. ~~The step names stay in sight (S).~~** Done in v2.9852, with the name in each step. After a scroll each row is six boxes with no names. Keep the
  labels at the top of the list, or write the name in each step as the mock-up does.
- **20. ~~The open bid is tidy (S).~~** Done in v2.9850, on all nine tabs, since each drew the same ×. Every plan link has `margin-left: auto` (`aiPlans.css:53`), so the
  links spread over the full width. Counts has three ways to close: *Back to board*, an X, and the
  card's own X. Keep the first.
- **21. ~~Lateness is plain (S).~~** Done in v2.9852. *Nov 2* should read *45 days past due* in red, and a near date *Due
  tomorrow*.

## The picks that are a person's

All three are answered.

1. **What counts as "needs you"?** Answered 2026-12-17 by the person at the keyboard: *Yes, as
   recommended.* "Needs your attention" includes the bids the robot cannot start, and drops the sealed
   ones with no open question.
2. **Whose bids show first?** Answered 2026-12-17 by the person at the keyboard: *Everyone sees all bids.*
   The list starts on **All** for every person, and **My bids** is one press away. The card had recommended
   that an estimator start on their own.
3. **Does the app remember AI mode?** Answered 2026-12-17 by the person at the keyboard: *Yes, remember
   it.* Each device keeps it, with Human on a first visit.

## The train

Each PR stands alone and can be taken in any order, except where it says.

| PR | Findings | Size | Touches | After |
|---|---|---|---|---|
| ~~1 · Right bids, right next step~~ · v2.9847 | 1, 2, 11, 12 | M | `aiBoard.ts` and its test, `AiBidBoard.tsx`, the doors in `Bids.tsx` | nothing |
| ~~2 · Honest reads and Refresh~~ · v2.9848 | 3, 6 | M | the three hooks, `AiBidBoard.tsx`, `Bids.tsx` | nothing |
| ~~3 · Keep my place~~ · v2.9851 | 4, 5, 10 | M | `Bids.tsx`, `AiBidBoard.tsx`, `aiModePlace.ts`, `holdBack.ts` | pick 3 |
| ~~4 · The open bid's faults~~ · v2.9850 | 7, 8, 9, 20 | S | `AiBidWorkspace.tsx`, `aiBoard.css`, `aiPlans.css`, the × of the nine bid tabs | nothing |
| ~~5 · The board's look and filters~~ · v2.9852 | 16, 17, 18, 19, 21 | M | `AiBidBoard.tsx`, `aiBoard.ts`, `aiBoard.css`, `useAiListPlace.ts` | PR 1, pick 2 |
| ~~6 · Phone details~~ · v2.9855 | 13, 15 | M | `AiBidBoard.tsx`, `AiBidSheet.tsx`, `useAiOverlayKeys.ts`, `AiBidPlans.tsx`, `aiModePlace.ts`, the styles | PR 5 |
| 7 · Plan tools | 14 | M | `AiBidPlans.tsx`, `BidPlansPanel.tsx` | PR 6 |

The trade picker (#11457, v2.9834) merged the same day and changed the header in `Bids.tsx`, so its line
numbers here may sit a little off. Open PRs near these files on 2026-12-17: #11396 (a bid beside Astra,
`Bids.tsx` and `useAstraSurface.tsx`) and #11454 (the AI mode spike, kept to read and never to merge).

## How to verify

- **Units first.** The groups, the next step and the order are pure (`src/lib/bids/aiBoard.test.ts`).
  The wiring has a block in `src/pages/Bids.render.test.tsx`, *AI mode on the live Bids page*.
- **The board.** Sign in on a dev server as a dev, open `/bids?tab=bid-board`, pick Plumbing and press
  AI mode. Compare each row with the same bid in Human.
- **A failed read.** Refuse one request at a time in the browser: `twin_questions`, the `astra_fleet`
  read, then the progress tables (`bid_pricing_assignments`, `bid_proposal_rooms`). Press Refresh. The
  board must name what it could not read.
- **The phone.** 375 px wide: Counts, Labor and Plans, then a press on a bid near the foot of the list.
- **The way back.** Scroll down, open a step, leave by *Back to board*, by the browser's Back and by
  Escape, and look for the same row each time.

Gotchas from the review:

- Opening a real drawing in Plans writes to the bid: `plan-fetch` records whether the set could be
  read. Use a ZZ Test bid or a sample PDF.
- AI mode leaves out bids named *ZZ Test* on purpose, so its count can be lower than Human's. To walk a
  test bid in it, the name must not begin that way.
- A worktree whose `node_modules` is a symlink cannot draw a PDF. Use a real copy.
- The dark theme held on the board, as did 1024 px.
- A row of the board stacks by the width of the list (`@container` in `aiBoard.css`), not of the window.
- Opening any bid that has no takeoff book writes the default one to it (`selected_takeoff_book_version_id`).
  Human does the same. Block writes on a walk, or use a test bid.

Not checked in the review: real drawings, saving an edit inside a tab, Safari, a real iPhone, and the
server's own rules for each role. The switch was seen as a dev, an estimator and an assistant. The tests
hold a primary and a superintendent to Human.
