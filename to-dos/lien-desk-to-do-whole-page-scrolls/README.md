---
name: "Lien desk To do: the whole page scrolls, on a tall screen too"
number: 462
group: waiting
status: asked 2026-12-01 by the owner with a picture · measured on the live desk the same day · the card and the mock-up written · the owner's answer to the one call the same day, the Payoffs line and the tab row stay · step 1 built 2026-12-02 (v2.9152): one page on every screen · step 2 built the same day (v2.9155): the window stays still · left: the clean-up after a few days of use (step 3) · measured again on the live desk 2026-12-07 by the walker of run 26, reads only, a pass
summary: >
  On a tall screen the Lien desk's To do view holds the Board in place and scrolls only the list
  under it. The owner does not like this and wants to scroll the whole page with nothing locked at
  the top. Measured on the live desk, the list on his screen has 406 px for 1,762 px of rows. A
  laptop already scrolls the Board and the list as one page. Only a window about 1,460 px tall or
  taller holds the Board, so the biggest screens get the smallest list. The pick is one page on
  every screen. The parts are built and in use on shorter screens. The same look found a second
  fault: the window itself moves 56 px on every view of the desk. The owner answered the one call
  the same day: the Payoffs line and the tab row stay at the top. No call is open.
next: Step 3, after the owner has used step 1 for a few days. Until then nothing is built here.
size: S as a train of three (S · XS · S)
blocker: A few days of use of step 1, so that it can still go back with one line.
ver: v2.9155
opinion: build — the rule that holds the Board helps no screen today, and what replaces it is already built and used on every laptop
---

# Lien desk To do: the whole page scrolls (#462)

## The ask, in the owner's words

2026-12-01, with a picture of the Lien desk's To do view. A red box in the picture is drawn around the list under the Board:

> the first one will be in the lien desk, this section at the boom on the lien desk to do page is
> the only section that scrolls, I don't like this, I think the user should be able to scroll
> down the entire page and not have the top section locked in place

*Boom* is *bottom*. The owner asked for a card, so that someone else can do the work. Nothing is built.

## What the picture shows

The picture is the desk in a window about 1,960 px wide and 1,590 px tall. The Board fills the top two thirds. The find box and the *This run* line sit under it. The list of rows has the strip that is left, and it is the only part the wheel moves. The first row in the strip is cut off at its top.

The picture shows one more thing. The app's own bar is missing from its top, and a grey band holds the *Tell the dev* pill at its bottom. The window itself had moved. That is the second fault, below.

## What was measured

Measured 2026-12-01 on the live desk through a local preview, looking only. The Board stood 925 px tall and the find box's bar 47 px. The list held 20 rows, 1,762 px of them.

| Window, px | The frame | Left for the list | What scrolls |
|---|---|---|---|
| 1,440 by 900 | 731 | none | the Board and the list, as one page |
| 1,920 by 1,080 | 911 | none | the Board and the list, as one page |
| 1,600 by 1,300 | 1,131 | 159 | the Board and the list, as one page |
| 1,960 by 1,400 | 1,231 | 259 | the Board and the list, as one page |
| 1,960 by 1,590 | 1,421 | 449 | the list alone, in a strip 406 px tall |

*The frame* is the To do view's box, `[data-lien-do-now]`. *Left for the list* is the frame less the Board less the bar, which is `lienDoNowListRoom`. The strip is 406 px and not 449 because the *This run* line stands in it too.

So the Board is held only where the list keeps 320 px or more. That takes a frame of 1,292 px, which is a window about 1,460 px tall. Every shorter screen already scrolls as one page.

## Why it is this way

The rule is in [`lienDoNowFrame.ts`](../../src/lib/jobs/lienDoNowFrame.ts). The Board took the top of To do in v2.7332. Under it the list had 91 px on a 1,440 by 900 screen. Punch list #362, step 1 (v2.7367) made To do one page wherever the list would have under 320 px (`LIEN_DO_NOW_MIN_LIST_PX`), and kept the Board in place on *a screen tall enough to show the picture and a working list together*.

Two things have changed since. The Board was about 600 px tall then and is 925 px now, since it gained bins. And 320 px was meant as the least a list can work in, about five rows. A screen that just clears the line gets that least. The owner's screen shows four or five rows of twenty. A 1,440 by 900 laptop, once the Board has scrolled away, shows the list in 684 px.

The guide says the rule out loud. [`read-the-board-on-the-lien-desk.md`](../../src/content/help/read-the-board-on-the-lien-desk.md), under *Scroll down to the list*: *On a very tall screen the Board and the list fit together. There the Board stays put and the list scrolls under it.*

## The mock-up

[`mockup.html`](mockup.html). Three windows the reader can scroll, on one set of made-up rows. Each stands for the tall screen at about half size. A red dashed box marks what the wheel moves.

1. **Today, on a tall screen.** The Board is held and the rows move in a strip.
2. **The pick.** To do is one page. The Board leaves as the list comes up. The find box stays at the top with the Board's numbers and **↑ The Board**.
3. **The other answer, set aside.** The whole window scrolls. The app's bar, Payoffs and the tab row leave too.

A table under them sets the three side by side.

## The pick

**To do is one page on every screen.** `lienDoNowFrame` answers `one-page` on a computer whatever the height. Everything a tall screen then does is what a laptop does today:

- The Board, the *This run* line and the rows scroll together inside the frame. Nothing else in the frame scrolls.
- The find box stays at the top of the frame (`LienDoNowBar`). Once the Board has left it shows the Board's numbers as presses, the two prints in short form, and **↑ The Board**.
- A pressed bin or tile brings the list up under the find box (`lienDoNowListTop`).
- The app's bar, the Payoffs line and the tab row stay where they are. The owner said so on 2026-12-01, below.

A phone is not changed. It has been one page since v2.7196.

## Is this the best we can do?

Five answers were weighed.

- **One page on every screen. The pick.** It is what the owner asked for inside the To do view. It removes a rule that no screen is better for. Every part is built and has been in daily use on laptops since v2.7367. The step is one kernel and its tests.
- **Keep the rule and raise the line.** Hold the Board only where the list keeps half the frame, say. No screen in the office would qualify, so it is the pick with a dead branch left in. And the owner did not ask for a bigger strip. He asked for nothing locked.
- **A press that folds the Board to its four tiles.** The Lien window got *Hide the steps* this way (v2.9088). It gives the list room, and it keeps a locked top, which is what the owner does not like. It is one more control to learn. It could be a card of its own if the Board is ever wanted in view while reading rows.
- **The Board beside the list on a wide screen.** The Board's two columns already take the width. Its bins would have to become one column, which is the stacked Board a tablet draws, about twice as tall.
- **The whole window scrolls.** The mock-up's third window. It is the plainest reading of *scroll down the entire page*. It loses on three counts. The tab row leaves the screen, and it is the way to **Date**, **Paper** and **Job**. Those three views each fill the window with two panes that scroll by themselves, so the page's height rule would have to differ by view, and the place a reader stood would jump on every switch. And every part that reads the frame as its scroller would have to read the window: the find box's bar, the pressed bin, the row's hover card, a phone's pinned line. It is a medium piece of work where the pick is a small one. The owner's answer below set it aside.

One thing the pick changes that is easy to miss. On a tall screen a pressed bin narrows the list in place today, since the list is in view. With one page a pressed bin also scrolls the Board away, as on a laptop. On a screen tall enough to show the Board and the first rows together that jump may not be wanted. Whoever builds step 1 should look at it on a tall window. The pick: bring the list up only when under 320 px of it is in view at the press.

## The call, answered

One call was put to the owner on 2026-12-01, after the mock-up: *When To do scrolls as one page, do the Payoffs line and the tab row stay at the top?* The two answers offered were *They stay*, the pick, and *Scroll them too*.

The owner's answer the same day:

> They stay

So the Payoffs line and the tab row keep their place, and the app's bar above them with them. They take the first 161 px of 1,590 on the owner's screen. The tabs stay one press away. A laptop works this way today. The mock-up's third window, the whole window scrolling, is set aside.

## A second fault: the window itself moves

The desk's page is built so the document never scrolls. `LienDeskPage.tsx` says so above its root, which takes the window's height less its top edge less 8 px (`PAGE_BOTTOM_GAP_PX`). But `.appMain` has a foot pad of its own: `max(var(--app-main-pad), var(--tell-the-dev-reach))` in `index.css`. With the *Tell the dev* pill up that pad is 64 px (`PILL_REACH_PX` in [`pillReach.ts`](../../src/lib/tellTheDev/pillReach.ts)).

So the document is 56 px taller than the window, and the wheel over the title bar or the Payoffs line moves the whole window by 56 px. Measured: the document was 1,646 px in a 1,590 px window and 1,356 px in a 1,300 px one. With the pill off the same sum gives 16 px, 24 less 8. That was not measured.

This is the trap `lienDoNowFrame.ts` warns of, two things that scroll with one inside the other. It is on all four views of the desk, **Date**, **Paper** and **Job** as well as To do. The owner's picture shows it: the window had moved, so the app's bar was off the top.

The pick: the page's root takes off the main area's real foot pad, so the document is exactly the window and nothing but the frame moves. The desk then ends above the pill, so the pill no longer covers the bottom left corner of the list. It costs 56 px of height for a login with the pill up, and 16 px for one without.

The other way: the root runs to the window's bottom, `.appMain` has no foot pad on this page, and the pad goes inside whatever scrolls so the last row clears the pill. It keeps the height. It needs a way for one page to switch the main area's pad off, and a pad inside each of the four views.

## Where it plugs in

All of it is client only. No table, no function, no paper and no date changes.

| File | What it holds | What changes |
|---|---|---|
| [`src/lib/jobs/lienDoNowFrame.ts`](../../src/lib/jobs/lienDoNowFrame.ts) | `lienDoNowFrame(oneColumn, room)`, the `PINNED` and `ONE_PAGE` frames, `LIEN_DO_NOW_MIN_LIST_PX`, `lienDoNowListRoom`, `lienDoNowBarStuck`, `lienDoNowListTop` | step 1: a computer answers `one-page` whatever `room` says · step 3: `PINNED`, the room and the line go |
| `src/lib/jobs/lienDoNowFrame.test.ts` | the tests that expect `pinned` at and over the line, and on an unmeasured desk | step 1 |
| `src/components/jobs/useLienDeskBoard.ts`, lines 258 to 261 and 322 to 335 on 2026-12-01 | measures the room, picks the frame, says whether the bar pins, and brings the list up on a pressed bin | step 1: the bar pins on every wide desk · the pressed bin's jump, if the pick above is built |
| `src/components/jobs/useLienDoNowRoom.ts` | measures the frame, the Board and the bar | step 3: goes, unless the pressed bin's rule reads it |
| `src/components/jobs/LienDesk.tsx`, lines 3181 to 3190 on 2026-12-01 | draws the frame and hands `scrolls={doNow.listScrolls}` to `LienGetItRightHost` and `LienDeskNextUp` | step 3: the `scrolls` prop is always false on To do and goes from the three components |
| `src/components/jobs/LienDesk.render.test.tsx`, line 1133 | expects `data-lien-do-now` to read `pinned` on an unmeasured desk | step 1 |
| `src/components/jobs/LienDoNowBar.tsx` and its render test | the find box's bar, stuck or not | not changed |
| `src/pages/LienDeskPage.tsx`, lines 72 and 356 | the page's height | step 2 |
| `src/index.css`, line 1057 | `.appMain`'s foot pad | step 2, only if the other way is built |
| `docs/LIEN_DESK_ARCHITECTURE.md`, the paragraph that starts *v2.7196 (To do scrolls as one page on a phone…)* | says when a computer is one page | step 1 amends its second sentence |
| `src/content/help/read-the-board-on-the-lien-desk.md`, *Scroll down to the list* | the two sentences about a very tall screen | step 1 takes them out |

## The plan

Smallest first. Each step is one pull request with its release note and its fragment.

1. **One page on every screen (S). Built, v2.9152.** A pressed bin keeps the page's place only where the list's start is on screen with 320 px or more under it, the pick above. The kernel, its tests, the render test, the map's sentence and the guide's two sentences. Look at a pressed bin on a tall window and build the pick above if the jump reads badly.
2. **The window stays still (XS). Built, v2.9155.** The page's height takes off the main area's foot pad. A render test cannot see layout, so the proof is the measurement in *How to verify*.
3. **Take out what step 1 left unused (S).** `PINNED`, `LienDoNowRoom`, `lienDoNowListRoom`, `LIEN_DO_NOW_MIN_LIST_PX`, `useLienDoNowRoom.ts` and the `scrolls` prop, with their tests and the map's lines. Wait until the owner has used step 1 for a few days, so that step 1 still goes back with one revert until then.

There is no step 4. Scrolling the whole window was the other answer to the call, and the owner's answer set it aside.

## How to verify

A local preview reads the live desk. Look only. Press nothing that sends, files or saves.

Set the window to 1,960 by 1,590 and open `/lien-desk`. Then run this in the page:

```js
const f = document.querySelector('[data-lien-do-now]')
const moving = [...document.querySelectorAll('*')].filter((e) => {
  const s = getComputedStyle(e)
  return (s.overflowY === 'auto' || s.overflowY === 'scroll') && e.scrollHeight > e.clientHeight + 2 && e.clientHeight > 0
})
;({ mode: f.dataset.lienDoNow, moving: moving.map((e) => Object.keys(e.dataset)[0]), extra: document.documentElement.scrollHeight - innerHeight })
```

- Before step 1 it answers `pinned`, `['lienNextUp']` and `56`.
- After step 1 it answers `one-page` and `['lienDoNow']`. Turn the wheel over the Board: the Board moves. The find box stops at the top with the Board's numbers. **↑ The Board** goes back.
- After step 2 `extra` is `0`, on **Date**, **Paper** and **Job** as well. The wheel over the title bar moves nothing.
- At 1,440 by 900 nothing reads differently before and after step 1.
- On a phone nothing reads differently.

Gotchas from the look of 2026-12-01. The preview pane must be on screen: a hidden pane reads its width as 0 and draws the phone's desk. The Board takes a few seconds to draw, and until it has, the frame reads `pinned` with no Board measured.

## What this card leaves alone

- The rows, their words and their presses. That is punch list #460, which has pull requests open on `LienDeskNextUp.tsx` and `LienDesk.tsx`. Run `npm run sessions` before step 1 and expect to rebase.
- The Board's own height. At 925 px it is taller than most screens, and it is what makes the question matter. Making it shorter is another card.
- **Date**, **Paper** and **Job**, apart from the 56 px of step 2.
