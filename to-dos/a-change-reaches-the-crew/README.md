---
name: "A change reaches the job's people"
number: 494
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site says change orders, RFIs and schedule shifts reach the whole crew in seconds. Today each one is saved,
  and nobody on the job is told. This card pushes a signed change order, an answered RFI and a moved bar to the
  people on that job, in words that say what it changes for the reader, with an I saw it press and a line for
  the office that names who has not seen it.
next: The owner's three picks, then PR 1, the job's people and the push's words as kernels.
ask: owner · decide · A change pushes to the job's team and whoever is scheduled on it this week. Are those the right people?
size: M as a train of four (S · S · M · S)
blocker: The three calls. PR 2 owes one function deploy and PR 3 one migration push.
---

# A change reaches the job's people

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
| 1 | *Change orders, RFIs and schedule shifts reach the whole crew in seconds* | Partly. Each is written and kept. Nothing pushes it to the job's people. |
| 8 | *Updates from office or field reach stakeholders within seconds* | Backed for the customer and the trade. Not for the crew. |
| 24 | *Push notifications for critical updates* | Backed for dispatch, reports, checklists, note tags, replies, signed papers and reminders. |
| 69 | *It tells us right away when something is off* | Backed for the office. |

## What is there today

- A customer signs a change order in their portal. The office sees it when it next opens the job. The crew learns of it by a call, or not at all.
- An RFI is answered and its hold lifts (`gc_rfis`, `gc_rfi_holds`). The person who asked is not told.
- A bar moves and the move is kept with its reason (`gc_schedule_moves`). The trades are told by **Tell the trades**, a press the office makes. The crew is not.
- Push exists and works: `supabase/functions/_shared/webPushSend.ts` (`vapidReady()`, `webPushSender`). Senders exist for dispatch, reports, checklists, note tags, replies, signed papers, reminders, bid marks and a lien's approval. None is for a signed change order, an answered RFI or a moved bar.
- Nobody can say who knows.

## The decision

Drawn to these picks. None is the owner's yet.

1. **A push says what it changes for the reader.** *Your Friday is now a day longer*, not *CO-004 signed*.
2. **A moved bar pushes only to the people whose own days change.** A push for every moved bar to everyone would be muted within a week.
3. **I saw it.** The job shows *Changed today* with one press a row. Without a receipt the app could say it sent a change and never that it reached anyone.
4. **The office reads one line:** *Told 5 on this job at 2:13 pm. 4 have seen it.* It names the one who has not, with **Call** beside the name.
5. **A person who missed the push still finds it on the job.**

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **Who are the job's people?** Pick: the job's team and whoever is scheduled on it this week.
2. **Which changes push?** Pick: a signed change order, an answered RFI, and a moved bar that changes that person's own days.
3. **Quiet hours?** Pick: nothing between 8 pm and 6 am. It waits for the morning.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing pushed three lines to everyone, one for every moved bar. A crew would mute it within a week.
- Now a moved bar pushes only to the people whose own days it changes, and each line says what it changes for them.
- Added **I saw it** and the office's count. Without a receipt the app could say it sent a change, and never that it reached anyone.
- The office's line names the one person who has not seen it, with the call beside the name.

## Where it plugs in

**Exists.** The push sender in `_shared/webPushSend.ts`. The job's team in `jobs_ledger_team_members`. The schedule's days a person is on a job. The records that change: `estimates` with `doc_kind = 'change_order'`, `gc_change_orders`, `gc_rfis`, `gc_schedule_moves`.

**New.** A kernel, *the job's people*: a job in, the people out, with why each is on the list. A kernel for the push's words. One edge function that sends. One table of receipts: who was told of which change, when, and when they pressed **I saw it**. The *Changed today* card on the job and the office's line on the change.

*The job's people* is shared. #498 and #502 send to the same list.

## The plan

1. **The two kernels** (S). The job's people, and the words of each push, with unit tests. Owes nothing on prod.
2. **The sender, and the first event** (S). One edge function over `webPushSender`. A signed change order fires it. One function deploy, and its section in `docs/EDGE_FUNCTIONS.md`.
3. **The receipt** (M). One migration: the receipts table with the four fences. *Changed today* on the job with **I saw it**. The office's line with **Call**. An answered RFI joins.
4. **A moved bar, and quiet hours** (S). Only to people whose own days change. A guide.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On a ZZ Test job with two test people on its team:

1. Sign a test change order in the customer's portal. Both phones get the push within a minute, and its words say what changes.
2. Press **I saw it** on one phone. The office's line reads *2 told, 1 has seen it* and names the other.
3. Move a bar that touches one person's days. Only that person's phone gets it.
4. Sign one at 9 pm. Nothing arrives until the morning.

## What it rests on

Nothing. #498, #502 and #507 lean on its kernel of the job's people and on its receipt.
