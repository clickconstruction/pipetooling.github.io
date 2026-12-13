---
name: "A change order holds its work"
number: 507
group: ready
status: asked 2026-12-08 · a mock-up and its second pass the same day · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day · PR 1a, the migration, built 2026-12-10 as v2.9656 · PR 1b, the client, built 2026-12-10 as v2.9660 · PR 2, the row, built 2026-12-10 as v2.9672 · the Needs you line built 2026-12-10 as v2.9674 · PR 3a, the two portals, built 2026-12-10 as v2.9675 · PR 3b, the crew's line, built 2026-12-10 as v2.9678 and pushed the same day · three small things on the window mended 2026-12-10 as v2.9683 · findings 1094 and 1095 from its look mended 2026-12-10 as v2.9691 · every PR of the plan walked and passed by 2026-12-10 · call 5, a change order written for one of our own jobs, built 2026-12-13 as v2.9723 on the builder's picks 507-p, q, r and s, pushed the same day, the server's read passed its look, and the Job Mode card passed its look from the Sample helper's seat the same day · finding 1109, met on that look, mended on the client 2026-12-13 as v2.9732, its look passed the same day · the row and the Needs you line walked again 2026-12-11 and passed, with finding 1101 met · finding 1101 mended 2026-12-11 as v2.9710, its look passed the same day on steps 1, 2, 5 and 6, the *about to* title and the mixed title not seen
summary: >
  The field notes on the site say open RFIs and unpriced changes are visible against the tasks they block. An
  RFI holds its bar today. A change order that is not signed holds nothing, so a crew may build what nobody
  agreed to pay for. This card lets an unsigned change order hold the work it changes, counts the days until
  that stops a crew, and tells the crew in plain words.
next: The person's word on the picks 507-p, q, r and s, and on 507-credit, whether a change order's total may go below $0, which is a migration and a build lane's work. The look at the Job Mode card's line for a change order on one of our own jobs (v2.9723) passed on 2026-12-13 from the Sample helper's seat on ZZ Test job 1113: the card read *added work on hold* with the line *Waits on a change order we have not sent yet*, and lost both when the draft was deleted. The look at finding 1109's mend (v2.9732) passed the same day on its five steps. Not seen and not to be pressed without the person's typed yes: the half handed to the office, since **Send to Dispatch** pushes the real Dispatch group. Not seen for want of an address the mail provider takes: the sent half of that card's line, the mail on Send and the reminder's send. A credit alone cannot be saved, so its step has no row to see. Two of the mended title's forms (v2.9710), *about to* and the mixed one, are still to be walked.
size: M as a train of three (M · S · S)
blocker: None. Call 5 is built on picks the person may still change, each undone by one migration.
---

# A change order holds its work

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file, and the map by person is [`map.html`](map.html). Every name, place and figure in them is made up.

## The ask

> Can you take a look at https://clickconstruction.com and let me know what we might need to add to ClickTooling to add enough features to support many of the claims being made?

That was the question of 2026-12-08. The answer was a study of the site's 71 claims against the app, and a list of the smallest builds that back the most claims. Then:

> Help me come up with a plan to do all Smallest builds that back the most claims as I want to do claims 1, 21, 22, 23, 30, 33, 35, 42, 44, 58, 60 too

This card is one of the eleven claims named there.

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
| 60 | *Open RFIs and unpriced changes are visible against the tasks they block* | On a card. RFIs and submittals hold their scope lines today. The change order side is #491, which lists them and does not put one against the work it blocks. |

## What is there today

- An RFI holds the lines it is about (`gc_rfis`, `gc_rfi_holds`). A submittal does the same (`gc_submittal_holds`). The bar is drawn held, and the schedule says what holds it (`src/lib/gc/schedule/chartHolds.ts`).
- A GC job's change order (`gc_change_orders`) holds nothing. Sent six days ago and not signed, its work reads clear to run.
- A signed change order's days are read into the schedule (`changeOrderDays.ts`), and the baseline is retaken.
- The crew may build what nobody agreed to pay for.

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **An unsigned change order holds the lines it changes,** as an RFI does. Its bar is hatched, so nobody misses it.
2. **The row counts the days left before the hold stops a crew.** *3 days until it stops the crew.* Age is not what matters.
3. **Two presses on the row:** **Remind the customer**, and **Let it start**, which asks why and keeps the reason and the name.
4. **Whose move it is, always:** the customer's when sent, ours when a draft.
5. **The look-ahead says it in plain words,** and names only the added work: *Waits on the customer's signature for the two added hose bibs. Do not start the added work.* No dollar figure. The look-ahead is the trade partner's, on its portal. Our own crew reads the same words on the Job Mode card's one line.
6. **The customer is told what waits on them.** The change order they are asked to sign reads *This work waits on your signature. It is planned for Mon Dec 14.*
7. **What reaches whom.** A hold within three days of stopping a crew joins the office's Needs you card. The crew's line does not push. The signature, when it lands, is card 494's push.

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **Does every change order hold work?** Answer: only one whose lines are ticked. A credit or a paper change holds nothing.
2. **Does a draft hold, or only a sent one?** Answer: both. A draft says *not sent yet, our move*.
3. **Can the office let the work start unsigned?** Answer: yes, with a reason kept, as a move is.
4. **Does the hold cover the whole bar or only the added work?** Answer: the words say the added work. The bar is hatched so nobody misses it.
5. **Our own jobs too?** A change order written from the field on one of our jobs has no schedule bar. Answer: yes, as the same words on that job's card, with nothing to hatch.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing showed the hold to the office alone. The field note's own picture is a crew standing in front of work it may not finish, so the crew's look-ahead is now drawn.
- The hold said *sent 6 days ago*. Now it counts the days left before the hold stops a crew.
- **Let it start** is now on the row. Call 3 allowed it, and the first drawing had no press for it.
- The crew's words name the added work only.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

Four seats read one hold. The office sees the days left. The customer sees what waits on them. The trade and our own crew see what not to start.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| The office and estimators | The change order's row (`/developments/:id, Change orders`) | The row counts the days until the hold stops work, with two presses. | **Remind the customer** |
| The customer | Their portal, the change order to sign (`the customer's portal link`) | The person whose move it is reads what waits on them, and from when. | **Sign** |
| A trade partner | Its portal, the look-ahead (`the portal's link`) | The look-ahead that exists says it in plain words, with no dollar figure. | none |
| Our own crew | The Job Mode card (`/dashboard`) | The same words on the card's one line, for the work we do ourselves. | none |
| The office | The Schedule window (`/gc, Schedule`) | The hold reads into what holds a bar, as an RFI's does. | none |

**The new presses, and where each lives.**

- **Remind the customer**: the change order's row. For the office.
- **Let it start**: the same row. For the office, with a reason kept.

**Who does not meet it.**

- A crew, on the money. No seat in the field reads the change order's dollars.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- The card told everyone but the person holding the work. The customer's page now says what waits on their signature, and the day it is planned for.
- The card called the look-ahead the crew's. It is the trade partner's, on its portal. Our own crew reads the same words on the Job Mode card's one line.
- A new call: a change order written from the field on one of our own jobs has no schedule bar. The map draws the same words on that job's card. Is that wanted?

## Where it plugs in

**Exists.** The holds of an RFI and a submittal, and the kernel that reads what holds a bar. The look-ahead (`lookAheadWeeks`). The change order's own record and its signing. The moves and their reasons (`gc_schedule_moves`).

**New.** The lines a change order holds, kept the way an RFI's are. The hold read into what holds a bar. The row with its count and its two presses. The crew's words.

**Why it waited.** Punch list #491 rebuilt the change order's list and its page in nine PRs. Ticking lines belongs on the page it left, and that train is on main, so this has started.

## The plan

1. **The hold** (M), in two PRs. **1a** is the migration: a change order's held lines and the one let start, with the four fences. Built 2026-12-10 as v2.9656. It owes one push and a types PR. **1b** is the client, built 2026-12-10 as v2.9660: ticking lines on the change order, the bar hatched, and the hold read by `chartHolds`. Signing lifts it. It merges only after 1a's push.
2. **The row** (S). The count, **Remind the customer**, **Let it start** with its reason. Built 2026-12-10 as v2.9672, client only. The Needs you line for a hold within three days followed the same day as v2.9674, shown to the GC money team alone until the person says whether the whole office sees it.
3. **The crew's words** (S). On the look-ahead, with no dollar figure. A guide. Cut in two on 2026-12-10. PR 3a, v2.9675: the trade partner's look-ahead and the customer's change order to sign, owing the redeploy of four edge functions. PR 3b, v2.9678: our own crew's line on the Job Mode card, and the guide, owing one migration push and a types PR. Both merged on 2026-12-10. 3a's four functions were redeployed and 3b's migration was pushed the same day.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

**What PR 1a decided.** These are the builder's picks, sent to the owner on 2026-12-10 and not yet answered. Ticks may change until the change order is signed or declined. A declined one lifts its hold. The GC money team ticks and the GC office team reads. **Let it start** keeps its reason and name in a table of its own, because a row of `gc_schedule_moves` needs a bar's four dates and makes a schedule version. It is kept once a change order, and a second press is refused. A line an RFI or a submittal also holds shows that one.

**What PR 1b decided.** These are the builder's picks too, each one function of `src/lib/gc/changeOrderHolds.ts`. A draft's bar reads *waits on change order 3, not sent yet, our move*, and a sent one's reads *not signed yet, the customer's move*, since the chart writes *waits on* before every hold's words. No hold is late yet: PR 2's count decides that. On the schedule's call list a sent one is a line under the customer and a draft is an aside under the trade, never the trade's to clear. A lift row is honoured before **Let it start** has a press. A failed read of the holds leaves the Schedule and the window whole, and each says so.

## Left to do

Read on 2026-12-11, hand-off run 34, against main and the walkers' notes of runs 32 and 33.

**Built 2026-12-13 as [v2.9723](../../docs/recent-features/v2.9723.md): call 5.** A change order written from the field on one of our own jobs has no GC project and no schedule bar. It is an estimate of the change order kind that names its job. The function `gc_crew_job_holds` now answers the job's own unsigned change orders too, so the Job Mode card says the words it says today. One migration, one push, no types PR and no change to the page's code. It was built on the builder's picks, which the person has not answered. Each is listed in the fragment under *Picks taken* with its undo.

- **507-p, which ones hold.** An unsigned one, a draft or a sent one, that names the job and has a line that adds money. A credit alone holds nothing. Finding 1109 (2026-12-13): a draft that is a credit alone cannot be saved at all, since the database holds a total at $0 or more, and since v2.9732 the editor says so in plain words and makes no write. Whether it may be saved is the owner's call, 507-credit, and owes a migration.
- **507-q, a draft nobody sent.** It holds too, as call 2 says, and its words say *we have not sent yet*.
- **507-r, no Let it start.** The line goes when the change order is signed, declined, replaced or deleted.
- **507-s, the field's write-up holds before it is priced.** The wizard saves every line at $0, so 507-p alone would say nothing until the office priced it. A write-up handed to Dispatch holds while no line is priced. This one is run 36's builder's, and it is with the person too.

Its look is owed, by the road in the fragment.

**The builder's picks still with Taunya,** each built as written, under *The builder's picks* of the fragment shown: 507-f and 507-g ([v2.9672](../../docs/recent-features/v2.9672.md)), 507-i to 507-l ([v2.9674](../../docs/recent-features/v2.9674.md)), 507-n ([v2.9675](../../docs/recent-features/v2.9675.md)) and 507-o ([v2.9678](../../docs/recent-features/v2.9678.md)).

**Not seen by a walker yet.**

- The mail on **Send for signature**, the reminder's send and the *Reminded* line. The mail provider refuses an example.com address (finding 1095), so they need a ZZ Test customer whose billing email the provider takes.
- The customer's own press of **Sign it** on their page. Run 33 lifted the hold by the office's **They signed**.
- **Let it start** on a sent change order. It was pressed on a draft alone, since a sent one has no undo.

**Finding 1101, mended 2026-12-11 as v2.9710** (the Needs you line of v2.9674). The line's title said *about to stop a crew* of a hold whose work was planned to start a day ago, while its second line and the row said it had stopped the crew. The title now reads *has stopped a crew* once the start day has passed, and says both when some have and some have not (`gcHoldsStopCrewTitle`). Its look is owed, by the road in [v2.9710](../../docs/recent-features/v2.9710.md).

## How to verify

On a ZZ Test GC project:

1. Write a change order, tick two lines of one bar, and send it. The bar is hatched, and the row counts the days until it stops the crew.
2. Open the trade partner's portal as the office and read *Your next three weeks*. The held line's words name the added work and carry no dollar figure. On a trade we do ourselves, the Job Mode card of a crew member on the linked job says the same words.
3. Press **Let it start** and give a reason. The hatch lifts, and the reason and the name are kept beside the change order, in the table PR 1a made for them.
4. On a second change order, sign it in the portal. The hold lifts by itself.
5. On a draft that holds two lines, press the held lines on its row, untick one and press **Hold 1 line**. That bar's hatch lifts. The other bar reads *not sent yet, our move*, and reads *not signed yet, the customer's move* once it is sent.

## What it rests on

Punch list #491. #494 tells the crew when the signature lands.
