---
name: "How long a question waited"
number: 493
group: ready
status: asked 2026-12-08 · a mock-up and its second pass the same day · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day · PR 1, the kernel, built 2026-12-11 as v2.9705
summary: >
  The site says communication delays fell by 35 percent. Messages already reads how fast a customer's message
  is answered, for the last 7 days and for the office. Nothing reads an RFI, a customer's waiting request or a
  trade's late notice, and nothing looks back three months. This card adds those three kinds and that window:
  one kernel over the reading that exists, a card on the Bridge that opens with what waits now, and the same
  reading where the answer is given.
next: PR 2, the Bridge card, with its one read function by migration. The kernel's picks and PR 2's calls, 493-a to 493-k, are with Taunya.
size: M as a train of four (S · M · S · XS)
blocker: Nothing. PR 1 owes nothing on prod. PR 2 owes one migration push.
---

# How long a question waited

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file, and the map by person is [`map.html`](map.html). Every name, place and figure in them is made up.

## The ask

> Can you take a look at https://clickconstruction.com and let me know what we might need to add to ClickTooling to add enough features to support many of the claims being made?

That was the question of 2026-12-08. The answer was a study of the site's 71 claims against the app, and a list of the smallest builds that back the most claims. Then:

> Help me come up with a plan to do all Smallest builds that back the most claims as I want to do claims 1, 21, 22, 23, 30, 33, 35, 42, 44, 58, 60 too

This card is one of the *smallest builds that back the most claims*.

And, as the cards were being written:

> For each of these cards, there needs to be mockups showing the before and after I can evaluate, for each card please make the mockup and then ask, is this the best we can do and save the revised mockup to the card

And once the fifteen were written:

> All of these cards are just wonderful, for each one I would like us to map out in the app how we should add them and what they should look like based on all the users that use them and where buttons live and where we should add more buttons and surfaces after that do a pass of them thinking holistically, and asking ourselves "is this the best we can do" and then I can answer any questions on them while we get to the point they are ready to build

And on 2026-12-08, with the maps and the twelve questions of card 510 in hand:

> I like all of your picks, save them

## The claim it backs

The row numbers are the study's, which read the site as it stood on 2026-12-08.

| Row | The site's words | Today |
|---|---|---|
| 16 | *Proven 35% reduction in communication delays* | Missing. No measure exists. |
| 6 | *Time savings, cost reduction, quality assurance* | Outcomes, not software. This reading is the nearest proof. |

## What is there today

- Messages already reads the last 7 days (`src/lib/messages/weekStrip.ts`, punch list #140): *Answered within an hour*, with last week beside it, and *Longest wait right now*. It reads a customer's, a sub's or a trade's message, for the office.
- An RFI keeps the day it was asked and the day it was answered (`gc_rfis`). Nothing reads the gap.
- A customer's waiting request is drawn on the Customer Waiting banner and the Needs you card while it waits (`src/lib/customerWaiting.ts`). Once answered, how long it waited is never shown.
- A trade's late notice keeps its day (`gc_schedule_late_notices`).
- Nothing looks back further than two weeks. The Bridge, the owner's page at `/bridge`, has no reading of any of them.

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **No one blended number.** Four kinds that run from minutes to days do not have a middle that means anything. Each kind is read alone.
2. **Each kind is read against the three months before**, with the change as a percent, since a percent is what the site says.
3. **The card opens with what waits now** and whose move it is, with one press that opens them. A reading that only looks back gives the owner nothing to press.
4. **The card says what it cannot know.** The app cannot read the months before it was used, so this is a trend and not a before and after.
5. **Messages are read by the kernel that exists.** The Bridge's line for a message and the Messages tile come from one reading (`turns`), so they cannot disagree.
6. **The reading also sits where the answer is given.** The Messages tile opens its thirteen weeks, and a project's RFIs say their middle wait.

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **Which records count as a question?** Answer: the four drawn. A tagged job note joins later.
2. **What does the site say if no kind reads 35%?** Answer: one true line, such as *a customer's wait is half what it was in the summer*, with its months.
3. **Middle or average?** Answer: the middle wait, so one forgotten question does not move the month.
4. **Who reads the trend?** Answer: the owner on the Bridge, and the office on the Messages tile and on a project's RFIs.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing led with one number, 6 hours, the middle of four kinds that run from minutes to days. That number means nothing, and it was not the percent the site claims.
- Now each kind is read alone, with the change as a percent.
- Now the card opens with what waits today and whose move it is.
- Added the line that says the app cannot read the time before it was used.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

The reading sits in three places: where the owner reads the company, where the office answers messages, and where an RFI is answered.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| The owner | The Bridge, under What to do now (`/bridge`) | One card: what waits now and whose move it is, then each kind against the three months before. | **Open them** |
| The office | Messages, The last 7 days (`/messages`) | The tile that exists opens its own thirteen weeks. The Bridge reads messages through this tile's kernel, so the two never disagree. | **Show** |
| The office and estimators | GC projects, a project's RFIs (`/gc`) | The list says how long an answer has been taking, where the answer is chased. It opens with Building's door, card 495. | none |
| Anyone with the tile | The Dashboard, My numbers (`/dashboard`) | Card 506's tile is this reading's door for one person. | none |

**The new presses, and where each lives.**

- **Open them**: the Bridge's new card, on its first row. For the owner.
- **Show**: the Answered within an hour tile on Messages. For the office.

**Who does not meet it.**

- A helper or a sub. They answer no customer's question in these four kinds.
- The customer and the trade. The reading is ours. Nobody outside reads how long we took.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- A correction. The card said nothing reads the gap. Messages already has **The last 7 days**, with *Answered within an hour* and *Longest wait right now* (punch list #140).
- So this card is not a first reading. It adds the three kinds Messages does not hold, and a longer window. The Bridge reads messages through the kernel that tile uses.
- The owner alone opens the Bridge, and the owner answers none of these. The reading now also sits where the answering is done: on the Messages tile and on a project's RFIs.

## Where it plugs in

**Exists.** Messages' own reading of the last 7 days (`src/lib/messages/weekStrip.ts`, its `turns` and `answers`). The dates: `gc_rfis`, `gc_schedule_late_notices`, the customer's waiting requests behind `src/lib/customerWaiting.ts`. The Bridge at `/bridge`, open to the owner and a dev. The Needs you card (`src/lib/dashboard/needsYouDeck.ts`) and `src/lib/dashboard/waitingOnLeader.ts`, which already say whose move a waiting thing is.

**New.** One pure kernel, *the question's wait*: rows of *kind, asked, answered* in, and out the count waiting now with the oldest, the middle wait per kind per window, and the change. For messages it reads the turns `weekStrip.ts` already makes. One read on the database that hands the Bridge those rows without the questions' words. One card on the Bridge, the thirteen weeks behind the Messages tile, and one line on a project's RFIs.

The kernel is shared. #499 counts a site visitor's wait with it, and #506 draws *A customer waited* from it.

## The plan

1. **The kernel** (S). `questionWaits` with unit tests: the middle of each kind, the window before, the percent, *the same* when the change is small, and the too-few-to-say case. Messages come in as the turns `weekStrip.ts` makes. Owes nothing on prod. Built 2026-12-11 as v2.9705, `src/lib/questionWaits/questionWaits.ts`.
2. **The Bridge card** (M). One read function, by migration, that returns the four kinds' dates to the owner and a dev. The card as drawn, with **Open the N**. A guide.
3. **Where the answer is given** (S). The thirteen weeks behind the Messages tile, and the middle wait on a project's RFIs.
4. **The site's line** (XS, the site's repository). The 35% comes off, and one true line with its months goes on, read from the card on the day.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

**What PR 1 decided.** These are the builder's picks, sent to Taunya on 2026-12-11 and not yet answered. Each is one name in the kernel, and no screen reads any of them before PR 2. The two windows roll: the last 30 days against the 90 days before them, where the mock-up draws a calendar month, since a month just begun has too few questions (493-a). A question is read in the window it was asked in (493-b). One still waiting counts at its wait so far (493-c). A change under ten percent reads *the same* (493-d). Fewer than five questions of a kind in either window reads *too few to say* (493-e). A wait is said in Messages' own words, *2 d 4 h* (493-f).

**What PR 2 has to settle.** The message kind's name, where the mock-up says *A message nobody answered* over a middle wait of answered ones (493-g). What answers a trade's late notice: the office pushing it back or taking it with a move, since keeping it is the trade's own word (493-h, corrected on 2026-12-11). An RFI keeps days and not hours, so its wait reads in whole days (493-i). Whose move a waiting one is, for the card's first line (493-j). Where the turns are worked out: in the database, since the span of the two windows is past the row limit of Messages' week read (493-k).

## How to verify

1. On the Bridge, the card's first line counts what waits now. Press **Open the 6** and count the rows.
2. Pick one RFI on a ZZ Test project, answer it, and reload. The count drops by one and the RFI kind's middle moves or holds as the arithmetic says.
3. Read the card as a role that is not the owner. It is not drawn.

## What it rests on

Nothing. Its kernel is used by #499 and #506.
