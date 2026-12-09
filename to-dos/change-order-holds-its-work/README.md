---
name: "A change order holds its work"
number: 507
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built · it waits on the change order train of card 491
summary: >
  The field notes on the site say open RFIs and unpriced changes are visible against the tasks they block. An
  RFI holds its bar today. A change order that is not signed holds nothing, so a crew may build what nobody
  agreed to pay for. This card lets an unsigned change order hold the work it changes, counts the days until
  that stops a crew, and tells the crew in plain words.
next: The change order train of card 491 lands first. Then the owner's four picks, then PR 1, the hold.
ask: owner · decide · The office can let held work start unsigned, with a reason kept. Is that allowed, and who may press it?
size: M as a train of three (M · S · S)
blocker: Card 491's train, which is rebuilding the change order's screens. Then the four calls. PR 1 owes one migration push.
---

# A change order holds its work

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file. Every name, place and figure in both is made up.

## The ask

> Can you take a look at https://clickconstruction.com and let me know what we might need to add to ClickTooling to add enough features to support many of the claims being made?

That was the question of 2026-12-08. The answer was a study of the site's 71 claims against the app, and a list of the smallest builds that back the most claims. Then:

> Help me come up with a plan to do all Smallest builds that back the most claims as I want to do claims 1, 21, 22, 23, 30, 33, 35, 42, 44, 58, 60 too

This card is one of the eleven claims named there.

And, as the cards were being written:

> For each of these cards, there needs to be mockups showing the before and after I can evaluate, for each card please make the mockup and then ask, is this the best we can do and save the revised mockup to the card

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

Drawn to these picks. None is the owner's yet.

1. **An unsigned change order holds the lines it changes,** as an RFI does. Its bar is hatched, so nobody misses it.
2. **The row counts the days left before the hold stops a crew.** *3 days until it stops the crew.* Age is not what matters.
3. **Two presses on the row:** **Remind the customer**, and **Let it start**, which asks why and keeps the reason and the name.
4. **Whose move it is, always:** the customer's when sent, ours when a draft.
5. **The crew's look-ahead says it in plain words,** and names only the added work: *Waits on the customer's signature for the two added hose bibs. Do not start the added work.* No dollar figure. A hold on two hose bibs does not stop a whole wall.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **Does every change order hold work?** Pick: only one whose lines are ticked. A credit or a paper change holds nothing.
2. **Does a draft hold, or only a sent one?** Pick: both. A draft says *not sent yet, our move*.
3. **Can the office let the work start unsigned?** Pick: yes, with a reason kept, as a move is.
4. **Does the hold cover the whole bar or only the added work?** Pick: the words say the added work. The bar is hatched so nobody misses it.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing showed the hold to the office alone. The field note's own picture is a crew standing in front of work it may not finish, so the crew's look-ahead is now drawn.
- The hold said *sent 6 days ago*. Now it counts the days left before the hold stops a crew.
- **Let it start** is now on the row. Call 3 allowed it, and the first drawing had no press for it.
- The crew's words name the added work only.

## Where it plugs in

**Exists.** The holds of an RFI and a submittal, and the kernel that reads what holds a bar. The look-ahead (`lookAheadWeeks`). The change order's own record and its signing. The moves and their reasons (`gc_schedule_moves`).

**New.** The lines a change order holds, kept the way an RFI's are. The hold read into what holds a bar. The row with its count and its two presses. The crew's words.

**Why it waits.** Punch list #491 is rebuilding the change order's list and its page in nine PRs. Ticking lines belongs on the page it leaves, so this starts when that train has landed.

## The plan

1. **The hold** (M). One migration: a change order's held lines, with the four fences. Ticking lines on the change order. The bar hatched, and the hold read by `chartHolds`. Signing lifts it.
2. **The row** (S). The count, **Remind the customer**, **Let it start** with its reason.
3. **The crew's words** (S). On the look-ahead, with no dollar figure. A guide.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On a ZZ Test GC project:

1. Write a change order, tick two lines of one bar, and send it. The bar is hatched, and the row counts the days until it stops the crew.
2. As a test crew member, open the look-ahead. The bar's words name the added work and carry no dollar figure.
3. Press **Let it start** and give a reason. The hatch lifts, and the reason and the name are kept on the schedule's moves.
4. On a second change order, sign it in the portal. The hold lifts by itself.

## What it rests on

Punch list #491. #494 tells the crew when the signature lands.
