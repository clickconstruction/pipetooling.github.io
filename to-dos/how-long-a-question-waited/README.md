---
name: "How long a question waited"
number: 493
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site says communication delays fell by 35 percent. Nothing in the app measures that. The app does keep
  the two dates of every RFI, every customer's waiting request, every trade's late notice and every message,
  and adds none of them up. This card adds them up: one kernel, and one card on the Bridge that opens with
  what waits now and then reads each kind against the three months before.
next: The owner's three picks, then PR 1, the kernel with its tests.
ask: owner · decide · The Bridge card reads four kinds of question, each against the three months before. Are those the right four?
size: M as a train of three (S · M · XS)
blocker: The three calls. Nothing on prod is owed before PR 2.
---

# How long a question waited

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file. Every name, place and figure in both is made up.

## The ask

> Can you take a look at https://clickconstruction.com and let me know what we might need to add to ClickTooling to add enough features to support many of the claims being made?

That was the question of 2026-12-08. The answer was a study of the site's 71 claims against the app, and a list of the smallest builds that back the most claims. Then:

> Help me come up with a plan to do all Smallest builds that back the most claims as I want to do claims 1, 21, 22, 23, 30, 33, 35, 42, 44, 58, 60 too

This card is one of the *smallest builds that back the most claims*.

And, as the cards were being written:

> For each of these cards, there needs to be mockups showing the before and after I can evaluate, for each card please make the mockup and then ask, is this the best we can do and save the revised mockup to the card

## The claim it backs

The row numbers are the study's, which read the site as it stood on 2026-12-08.

| Row | The site's words | Today |
|---|---|---|
| 16 | *Proven 35% reduction in communication delays* | Missing. No measure exists. |
| 6 | *Time savings, cost reduction, quality assurance* | Outcomes, not software. This reading is the nearest proof. |

## What is there today

- An RFI keeps the day it was asked and the day it was answered (`gc_rfis`). Nothing reads the gap.
- A customer's waiting request is drawn on the Customer Waiting banner and the Needs you card while it waits (`src/lib/customerWaiting.ts`). Once answered, how long it waited is never shown.
- A trade's late notice keeps its day (`gc_schedule_late_notices`). A message keeps when it came and when it was answered.
- The Bridge, the owner's page at `/bridge`, has no reading of any of them.

## The decision

Drawn to these picks. None is the owner's yet.

1. **No one blended number.** Four kinds that run from minutes to days do not have a middle that means anything. Each kind is read alone.
2. **Each kind is read against the three months before**, with the change as a percent, since a percent is what the site says.
3. **The card opens with what waits now** and whose move it is, with one press that opens them. A reading that only looks back gives the owner nothing to press.
4. **The card says what it cannot know.** The app cannot read the months before it was used, so this is a trend and not a before and after.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **Which records count as a question?** Pick: the four drawn. A tagged job note joins later.
2. **What does the site say if no kind reads 35%?** Pick: one true line, such as *a customer's wait is half what it was in the summer*, with its months.
3. **Middle or average?** Pick: the middle wait, so one forgotten question does not move the month.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing led with one number, 6 hours, the middle of four kinds that run from minutes to days. That number means nothing, and it was not the percent the site claims.
- Now each kind is read alone, with the change as a percent.
- Now the card opens with what waits today and whose move it is.
- Added the line that says the app cannot read the time before it was used.

## Where it plugs in

**Exists.** The dates: `gc_rfis`, `gc_schedule_late_notices`, the customer's waiting requests behind `src/lib/customerWaiting.ts`, and Messages. The Bridge at `/bridge`, open to the owner and a dev. The Needs you card (`src/lib/dashboard/needsYouDeck.ts`) and `src/lib/dashboard/waitingOnLeader.ts`, which already say whose move a waiting thing is.

**New.** One pure kernel, *the question's wait*: rows of *kind, asked, answered* in, and out the count waiting now with the oldest, the middle wait per kind per window, and the change. One read on the database that hands the Bridge those rows without the questions' words. One card on the Bridge.

The kernel is shared. #499 counts a site visitor's wait with it, and #506 draws *A customer waited* from it.

## The plan

1. **The kernel** (S). `questionWaits` with unit tests: the middle of each kind, the window before, the percent, *the same* when the change is small, and the too-few-to-say case. Owes nothing on prod.
2. **The Bridge card** (M). One read function, by migration, that returns the four kinds' dates to the owner and a dev. The card as drawn, with **Open the N**. A guide.
3. **The site's line** (XS, the site's repository). The 35% comes off, and one true line with its months goes on, read from the card on the day.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

1. On the Bridge, the card's first line counts what waits now. Press **Open the 6** and count the rows.
2. Pick one RFI on a ZZ Test project, answer it, and reload. The count drops by one and the RFI kind's middle moves or holds as the arithmetic says.
3. Read the card as a role that is not the owner. It is not drawn.

## What it rests on

Nothing. Its kernel is used by #499 and #506.
