---
name: "The Bridge in three tabs: The Bridge, The Console, The Punch list"
number: 463
group: ready
status: asked 2026-12-01 by the owner · both pages looked at on the live site the same day · the card and the mock-up written · nothing built · the Console's own page is not designed, and gets a card of its own
summary: >
  The owner wants a new page, the Console, as a sister to the Bridge, the way the Punch list is one
  already. The first step is a row of three tabs: The Bridge, as it is today, The Console, and The
  Punch list, as it is today. Today the two pages are joined by one press in the Bridge's corner,
  and the Punch list has no way back. The pick is one row drawn on all three pages, in the app's
  own tab style, with each tab keeping an address of its own, so every link that works today still
  works. This card is the row. What the Console holds is a card of its own, not yet written.
next: Step 1. The row with The Bridge and The Punch list on both pages, and the Bridge's mark in the app's bar lit on both. The Console's tab joins the row with the Console's first screen.
size: S as a train of two (S · S)
blocker: Nothing for step 1. Step 2 waits on the Console's own card.
opinion: build — step 1 is worth having with no Console at all, since it gives the Punch list its way back to the Bridge
---

# The Bridge in three tabs (#463)

## The ask, in the owner's words

2026-12-01:

> the next separate things I want to make is a concept called "the console" that will be a sister
> page to the bridge (https://clicktooling.com/bridge) just like punch list is accessable from the
> bridge and therefor I am calling it a sister page
>
> First we should make the bridge 3 tabs, the first still called "the bridge" which will be the
> same page it currently is, the 2nd is "the console" which will be the page we're about to
> mockup, and the 3rd is "the punchlist" as it currently stands
>
> remember we're not building this now, we're just mocking up and making punchlist cards for
> everything

So this card is the three tabs. Nothing is built.

## What is there today

Looked at on the live site on 2026-12-01, at 1,280 px wide, looking only.

- **The Bridge** is `/bridge` (`src/pages/Bridge.tsx`). Its first line holds the name, the day, **Refresh** and one press, **Punch list**, in the top right corner (`BridgePunchListLink`). That press is the whole link between the two pages.
- **The Punch list** is `/punch-list` (`src/pages/PunchList.tsx`). It has no press back to the Bridge. A person goes back through the app's bar or the browser.
- **The app's bar** has a mark for the Bridge. It is lit on `/bridge` and not on `/punch-list`, so on the Punch list nothing in the bar says where you are.
- **Who opens them** is the same pair on both: the owner and a dev (`isOwnerOrDev` for the Bridge, `canOpenPunchList` for the Punch list).
- **The two pages are not the same width.** The Bridge runs the full width, 24 px from the left edge. The Punch list is a centred column 1,016 px wide, which starts 132 px from the left edge. A row of tabs drawn inside each page's own column would jump sideways on every press.
- **The two pages name themselves differently.** The Bridge says *THE BRIDGE* in small capitals on its first line. The Punch list says *Punch list* in large type under a small line.

## The mock-up

[`mockup.html`](mockup.html). Today's two pages, then the pick as a window whose tabs can be pressed, at a laptop's width and a phone's. Every number, day and card in it is made up.

## The pick

**One row of three tabs, the same on all three pages, each tab a page of its own.**

- **The names** are *The Bridge*, *The Console* and *The Punch list*, in that order. The app writes *Punch list* as two words everywhere, so the tab does too.
- **The look** is the app's own page tabs, `pageTabStyle` in `src/lib/pageTabStyle.ts`: the open tab is a blue pill with white bold words, the others are quiet words. Jobs and People draw their rows with it.
- **The place** is the top of the page, at the page's left edge, above everything a page draws itself. It is the same spot on all three, so the row does not move when the Punch list's column is narrower than the Bridge.
- **Each tab keeps its own address:** `/bridge`, `/console` and `/punch-list`. A tab is a link, so a modified click opens it in a new browser tab, and Back goes to the tab before.
- **The open tab is the page's name.** The Bridge's first line keeps its day and **Refresh** and loses *THE BRIDGE*. The Punch list keeps its line about `main` and its counts and loses the large *Punch list*. Each page still has one heading for a screen reader, the open tab's own words.
- **The Punch list press in the Bridge's corner goes.** The tab is the one door.
- **The Bridge's mark in the app's bar is lit on all three pages.**
- **On a phone** the three tabs fit one line at 375 px, each 44 px tall.
- **Who sees which tab** follows each page's own rule. Today that is the same pair for the Bridge and the Punch list. The Console's rule is for the Console's card to say. A tab a login cannot open is not drawn.

Nothing else on the Bridge or the Punch list changes. The owner's words are that each stays the page it is.

## Is this the best we can do?

Four other shapes were weighed.

- **One page with `?tab=`.** `/bridge?tab=console` and `/bridge?tab=punch-list`, the way Jobs and People hold their tabs. It makes the three one page in the address too. It loses because the Punch list's addresses are already in use: `/punch-list#n462` from the search, `/punch-list?view=number&q=ledger`, `/punch-list#burndown`, and the Bridge has `?door=` of its own. Every one would need a redirect that carries its hash and its words, and the Bridge's file, 2,108 lines today, would have to host two more pages. The pick gets the same look with no address changed.
- **Pages under the Bridge:** `/bridge/console` and `/bridge/punch-list`, with the old Punch list address sent on. Tidier to read. It moves the same addresses for no gain a person would see.
- **Three marks in the app's bar.** The bar is full on a laptop and has no room on a phone. And the three would not read as one family.
- **Keep the corner press and add a second one.** It is the smallest change. It leaves the Punch list with no way back, gives the Console the same fault from its first day, and says nothing of where you are.

Three smaller things were looked at and left out of step 1.

- **A count on a tab,** such as the open cards on *The Punch list*. The number is on the page already. A tab that shows a count should show one that asks for a press, and that is a question for after the Console exists.
- **The row staying in view as the page scrolls.** The Bridge is a long page. But the row is navigation, not a tool, and the app's bar already stays. It can be added later with one line.
- **Keeping the Bridge's reading between tabs.** The Bridge reads eight weeks each time it opens, so a press on *The Punch list* and back reads again. That is true today through the corner press. It is a card of its own if it bothers anyone.

## Two things to settle in the Console's card

They do not hold up step 1.

1. **The name is taken.** The app already has a *Console*: Bids → Robots → Console (`/bids?tab=robot-console`, dev only), with its own entry in `docs/GLOSSARY.md`, *Console (Bids → 🤖 Robots)*. The search door for it answers to the word *console*. Two pages with one name is the kind of thing a person trips on. The pick: the new page is *The Console*, and the robots' page is written *Robot console* in full wherever a person reads it, the search door and the Glossary first.
2. **When the tab appears.** A tab that opens an empty page breaks the app's own rule that an empty state names the next press. The pick: the row ships with two tabs, and *The Console* joins it in the same change as the Console's first screen. If the owner would sooner see the third tab from the first day, the Console's page needs one honest sentence and a way back, and that is a small change to step 1.

## Where it plugs in

All of it is client only. No table, no function and no rule about who may open what changes in step 1.

| File | What it holds | What changes |
|---|---|---|
| new `src/lib/bridge/sisterPages.ts` and its test | nothing yet | step 1: the kernel. The three pages in order, each with its label, its address and its rule for who sees it, and which one an address belongs to |
| new `src/components/bridge/BridgeSisterTabs.tsx` and its render smoke | nothing yet | step 1: the row, drawn with `pageTabStyle`, each tab a `NavLink` |
| `src/pages/Bridge.tsx`, the first line, near line 1490 | the name, the day, **Refresh**, `BridgePunchListLink` | step 1: the row above it, the name and the corner press gone |
| `src/components/bridge/BridgePunchListLink.tsx` and its test | the corner press | step 1: goes |
| `src/pages/PunchList.tsx`, the `header` near line 226 | the small line, the large name, the line about `main` | step 1: the row above the column, the large name gone |
| `src/components/Layout.tsx`, near lines 954 and 1208 | the Bridge's mark, lit on `/bridge` alone | step 1: lit on every sister page, from the kernel |
| `src/App.tsx`, near lines 491 and 514 | the two routes | step 2: the Console's route |
| `src/lib/todos/punchListAccess.ts`, `src/lib/doorRoles.ts` | who opens each page | not changed |
| `src/lib/search/doors.ts`, `src/lib/settings/devDoors.ts`, `src/lib/roleGate.ts` | the search doors, the list of dev doors, where a refused role lands | step 2: the Console's rows, and *Robot console* by its full name |
| `docs/twins/APP_DIRECTORY.md`, `docs/PROJECT_DOCUMENTATION.md`, `docs/GLOSSARY.md`, `docs/ACCESS_CONTROL.md` | the pages and who opens them | step 1: the row, in the Bridge's and the Punch list's entries · step 2: the Console's page |
| `src/content/help/the-bridge.md` | the Bridge's guide, which does not name the Punch list today | step 1: a short section on the row and its three pages |

## The plan

Each step is one pull request with its release note and its fragment.

1. **The row, with two tabs (S).** The kernel, the row, both pages' first lines, the app's bar, the corner press retired, the docs and the guide.
2. **The Console's tab (S).** The third row of the kernel, the route, the search and dev doors, the directory. It ships in the same change as the Console's first screen, which the Console's own card plans.

## How to verify

A local preview reads the live site. Look only.

- Open `/bridge`. The row is at the top with *The Bridge* lit. The corner has **Refresh** alone.
- Press *The Punch list*. The address is `/punch-list`, the row has not moved sideways, *The Punch list* is lit, and the Bridge's mark in the app's bar is still lit.
- Press *The Bridge*. Back in the browser returns to the Punch list.
- Open `/punch-list#n462` and `/punch-list?view=number&q=ledger`. Each lands where it does today.
- At a phone's width the row is one line and nothing runs off the side.
- Signed in as a role that opens neither page, both addresses land where they do today.

## What this card leaves alone

- What the Console is and holds. That is the next card.
- Everything under the row on the Bridge and on the Punch list.
- The four Bridge cards that are open: #334, the Bridge as a pulse, and the cards in `to-dos/bridge-narrowest-step`, `bridge-stage-desks` and `bridge-truck-thresholds`. Each changes the Bridge's body, not its first line. Run `npm run sessions` before step 1 all the same.
