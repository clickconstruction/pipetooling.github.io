---
name: "A delivery has a day, an arrival and a place"
number: 502
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site promises delivery scheduling and tracking. Today a delivery is a line on one job's schedule card.
  Nobody sees every delivery of the week, and the crew is not told what arrives today. This card adds a
  Deliveries tab on Materials that sorts every job's loads by day with the late one that holds tomorrow's work
  first, and a press on the phone that says all of it is here or some is missing.
next: The owner's four picks, then PR 1, the list's kernel.
ask: owner · decide · The supplier's truck is not followed on a map, and the site's line says arrival, not GPS. Is that the claim you want?
size: M as a train of four (S · M · M · S)
blocker: The four calls. PR 3 owes one small migration push.
---

# A delivery has a day, an arrival and a place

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
| 35 | *Delivery scheduling and tracking* | Partly. A delivery is a wait that holds work, the procurement log keeps dates, and a delivery lands on the site's ledger. There is no list by day. |
| 23 | *GPS location tracking for deliveries and team members* | Partly. Nothing tracks a delivery. The team half is #504. |

## What is there today

- On a GC job, a delivery is a wait on the Schedule window (`src/lib/gc/schedule/waits.ts`): its expected day, the day the work needs it, and what it holds. Its presses are **Shipped today** and **A new expected day**.
- It is one job at a time, and only for the office.
- When the truck comes, nothing records the hour or where it was dropped.
- A late delivery looks the same as one on its way.
- The site's ledger (`src/lib/materials/onSite.ts`) takes a Delivered row, and the Deliveries panel (`deliveryWords.ts`, punch list #344) words it. A bill's lines land as Delivered rows only after the office looks (`manifest.ts`).

## The decision

Drawn to these picks. None is the owner's yet.

1. **Materials gets a Deliveries tab,** every job's loads by day.
2. **Needs a call is first:** a load due today and not in, whose work starts tomorrow. **Call the rep** is beside it. The app keeps a supply house's rep where one is on file, and says so where none is.
3. **Then today, then each day, then No day yet** with **Set the day**.
4. **The phone asks two things:** **All of it is here**, or **Some is missing**. A short load is the common trouble.
5. **The press keeps the time, where the person stands and a photo of the ticket,** which is the paper the office needs for the bill. The load goes to Unsorted on the site's ledger.
6. **The work it held is free to start, or the office is told what is missing.**
7. **No truck on a map.** The supplier's truck is not ours to follow.
8. **It reads the waits and the purchase orders that exist.** There is no new record to keep.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **Where does the list live?** Pick: a Deliveries tab on Materials.
2. **Who presses that a load is here?** Pick: anyone on the job. The office can press it too.
3. **Is the truck followed on a map?** Pick: no. The site's line should say *arrival*, not *GPS*.
4. **When is a delivery late?** Pick: when its day has passed, or it is due today and the work it holds starts tomorrow.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing was a calendar. A late load sat in **Today** as *Not in yet*, looking like any other row.
- Now a late load that holds tomorrow's work leads the page, with **Call the rep** beside it.
- The phone had one press, **Delivered**. A short load is the usual trouble, so it now asks: all of it, or some missing.
- The photo is now of the ticket, which is the paper the office needs for the bill.

## Where it plugs in

**Exists.** The waits (`gc_schedule_waits`) and what they hold (`chartHolds.ts`). Purchase orders and the procurement log. The site's ledger and its Unsorted place. The Materials page's tabs. A supply house's rep, where one is on file.

**New.** One kernel that turns waits and purchase orders into days, with the *needs a call* rule. The tab. *Arriving today* on the job, on the phone. What an arrival keeps: when, where, all or short, and the ticket's photo.

**Leftovers it meets.** Punch list #344, #304 and #398 each have a piece left on the ledger. This card reads them before PR 3 and builds on what is there.

The people told are #494's job's people. The ticket's photo carries #496's facts.

## The plan

1. **The kernel** (S). Loads by day and *needs a call*, with unit tests. Owes nothing on prod.
2. **The tab** (M). Materials → Deliveries, with **Call the rep** and **Set the day**.
3. **The arrival** (M). *Arriving today* and its two presses. One migration for what an arrival keeps. The Delivered row to Unsorted. The wait is freed, or the office is told what is short.
4. **Told, the guide, and the site's line back** (S). The job's people are told what arrives today.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On a ZZ Test GC project with two test deliveries, one due today that holds tomorrow's work:

1. Open Materials → Deliveries. That one is first, under *Needs a call*.
2. On a phone on that job, press **Some is missing** and take the ticket's photo. The office is told. The work stays held.
3. On the other, press **All of it is here**. The tab shows the hour. The site's ledger has the load in Unsorted. The work it held is free.

## What it rests on

#494 for who is told. #496 for the photo's facts. #503 reads the Delivered rows this makes.
