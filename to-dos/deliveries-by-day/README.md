---
name: "A delivery has a day, an arrival and a place"
number: 502
group: ready
status: asked 2026-12-08 · the owner took every pick the same day · PR 1, the list's kernel, built 2026-12-09 (v2.9639) · PR 2, the Deliveries tab on Materials, built 2026-12-09 (v2.9642) · PR 3a, the arrival's table and functions, built 2026-12-09 (v2.9650), pushed the same night · the walker's two findings on the tab, mended 2026-12-09 (v2.9651) · the mend's look passed 2026-12-10 · the types after PR 3a's push are on main the same day (#11244) · PR 3b, the arrival sheet, built 2026-12-10 (v2.9684) · PR 3b merged and live 2026-12-10 (#11281), its look owed · the Needs you line of loads that need a call built 2026-12-10 (v2.9689) · findings 1096 and 1097 from its look mended 2026-12-10 (v2.9696) · the owner answered 502-U1 and 502-P4 on 2026-12-10, each the first pick · the landing in Unsorted, the database’s half, built 2026-12-10 (v2.9699) · migration 20261210223800 pushed 2026-12-10 · the sheet lands an arrived order in Unsorted, built 2026-12-10 (v2.9700) · PR 4, the office told once when a load is called short, built 2026-12-10 (v2.9701), merged 2026-12-11 (#11300) with `notify-job-change` deployed the same day · the landing in Unsorted (v2.9700) seen live and passed 2026-12-11 · Taunya took the picks on 502-P4’s office and on 502-U2 on 2026-12-11 · call 502-U2, the database’s half, built 2026-12-13 (v2.9724): a line of the order log carries its purchase order and the landing reads it first, pushed the same day with its types (#11331) · call 502-U2, the screen’s half, built 2026-12-13 (v2.9725): the Purchase order pick on the Procure line, its look passed the same day · Retry inventory live in v2.9751 (#11363), generated types and catalog merged (#11370) · order names kept off shared receipts, the screen’s half (v2.9782, #11404) and the database’s half (v2.9788, #11409), merged and the migration pushed 2026-12-16 · the inventory retry after a saved delivery (v2.9751, 2026-12-14), and the order’s name kept from a reader who may not read it (v2.9782 on the screen, v2.9788 in the database, 2026-12-15)
summary: >
  The site promises delivery scheduling and tracking. Today a delivery is a line on one job's schedule card.
  Nobody sees every delivery of the week, and the crew is not told what arrives today. This card adds a
  Deliveries tab on Materials that sorts every job's loads by day with the late one that holds tomorrow's work
  first, and a press on the phone that says all of it is here or some is missing.
next: Check Procure #11381 and Deliveries #11382 together on test loads, with the Privacy line below walked as a recipient who cannot read the order. Both halves of the privacy fix are live since 2026-12-16: #11404 on the screen and #11409 in the database, its migration pushed. A real short-load office alert needs a separate typed yes.
size: M as a train of four (S · M · M · S)
blocker: None for #11382 since the two halves of the privacy fix went live on 2026-12-16 (#11404 and #11409). A real office notification for a short load requires separate, explicit typed approval.
---

# A delivery has a day, an arrival and a place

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
| 35 | *Delivery scheduling and tracking* | Partly. A delivery is a wait that holds work, the procurement log keeps dates, and a delivery lands on the site's ledger. There is no list by day. |
| 23 | *GPS location tracking for deliveries and team members* | Partly. Nothing tracks a delivery. The team half is #504. |

## What is there today

- On a GC job, a delivery is a wait on the Schedule window (`src/lib/gc/schedule/waits.ts`): its expected day, the day the work needs it, and what it holds. Its presses are **Shipped today** and **A new expected day**.
- It is one job at a time, and only for the office.
- When the truck comes, nothing records the hour or where it was dropped.
- A late delivery looks the same as one on its way.
- The site's ledger (`src/lib/materials/onSite.ts`) takes a Delivered row, and the Deliveries panel (`deliveryWords.ts`, punch list #344) words it. A bill's lines land as Delivered rows only after the office looks (`manifest.ts`).
- The Job Mode card has a **Ticket** line. Its camera files a supply house ticket to the job's Drive folder (guide `take-a-photo-of-a-supply-house-ticket`).
- A delivery the office lands waits in **Unsorted** on Tally → On site, and anyone on site puts it away.

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **Materials gets a Deliveries tab,** every job's loads by day.
2. **Needs a call is first:** a load due today and not in, whose work starts tomorrow. **Call the rep** is beside it. The app keeps a supply house's rep where one is on file, and says so where none is.
3. **Then today, then each day, then No day yet** with **Set the day**.
4. **The phone asks two things:** **All of it is here**, or **Some is missing**. A short load is the common trouble.
5. **The press keeps the time and where the person stands. The ticket's photo uses the camera the Job Mode card's Ticket line opens today,** and the ticket is the paper the office needs for the bill. The load waits in Unsorted on the site's ledger, where a delivery is put away today.
6. **The work it held is free to start, or the office is told what is missing.**
7. **No truck on a map.** The supplier's truck is not ours to follow.
8. **It reads the waits and the purchase orders that exist.** There is no new record to keep.
9. **The Job Mode card says it on its one line,** *On this job now · 1 load arrives today*, with **It's here** on the line.
10. **What reaches whom.** A load that needs a call joins the office's Needs you card. A load arriving counts on the Job Mode card's line and does not push a phone.

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **Where does the list live?** Answer: a Deliveries tab on Materials.
2. **Who presses that a load is here?** Answer: anyone on the job. The office can press it too.
3. **Is the truck followed on a map?** Answer: no. The site's line should say *arrival*, not *GPS*.
4. **When is a delivery late?** Answer: when its day has passed, or it is due today and the work it holds starts tomorrow.
5. **Does All of it is here land the lines?** Answer: yes on a purchase order of ours, since a person on site looked. On anything else the office lands it, as today.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing was a calendar. A late load sat in **Today** as *Not in yet*, looking like any other row.
- Now a late load that holds tomorrow's work leads the page, with **Call the rep** beside it.
- The phone had one press, **Delivered**. A short load is the usual trouble, so it now asks: all of it, or some missing.
- The photo is now of the ticket, which is the paper the office needs for the bill.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

The office reads every load by day. The person on site says it came, with the camera the app already has for a ticket.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| The office | Materials, a Deliveries tab (`/materials?tab=deliveries`) | A tab beside Purchase Orders, with the late load that holds tomorrow's work first. | **Call the rep** |
| A helper or a sub on the job | The Job Mode card (`/dashboard`) | The card's one line names the load. The press is on it. | **It's here** |
| The same person | The arrival sheet (`after It's here`) | Two answers and the ticket's photo. The time and the place are kept by the press. | **All of it is here** |
| The same person | Tally, On site (`/tally`) | Nothing new here. The load waits in Unsorted, where a delivery is put away today. | none |
| The office | GC projects, the Schedule window's wait (`/gc`) | The wait that exists reads the arrival, and frees the work it held. | none |

**The new presses, and where each lives.**

- **Call the rep**: a late load's row on Materials, Deliveries. For the office.
- **It's here**: the Job Mode card's line. For anyone on the job.
- **All of it is here / Some is missing**: the arrival sheet. For anyone on the job.

**Who does not meet it.**

- The supply house. Its rep is called. Nothing is built for the supplier, and no truck is followed.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- The card gave the arrival a camera of its own. The Job Mode card already has a **Ticket** line whose camera files a ticket to the job. The arrival uses it.
- The card sent a load straight to Unsorted. Today the office lands a delivery. A new call: does *All of it is here* on our own purchase order land its lines, since a person on site looked?
- The arrival is on the Job Mode card's one line, with the other things that are true of the job today.

## Where it plugs in

**Exists.** The waits (`gc_schedule_waits`) and what they hold (`chartHolds.ts`). Purchase orders and the procurement log. The site's ledger and its Unsorted place. The Materials page's tabs. A supply house's rep, where one is on file.

**New.** One kernel that turns waits and purchase orders into days, with the *needs a call* rule. The tab. *Arriving today* on the job, on the phone. What an arrival keeps: when, where, all or short, and the ticket's photo.

**Leftovers it meets.** Punch list #344, #304 and #398 each have a piece left on the ledger. This card reads them before PR 3 and builds on what is there.

The people told are #494's job's people. The ticket's photo carries #496's facts.

## The plan

1. **The kernel** (S). Loads by day and *needs a call*, with unit tests. Owes nothing on prod. **Built 2026-12-09, v2.9639** (`src/lib/materials/deliveriesByDay.ts`).
2. **The tab** (M). Materials → Deliveries, with **Call the rep** and **Set the day**. Owes nothing on prod. **Built 2026-12-09, v2.9642** (`src/components/materials/MaterialsDeliveriesTab.tsx`, guide `see-every-delivery-by-day`).
3. **The arrival** (M). *Arriving today* and its two presses. One migration for what an arrival keeps. The Delivered row to Unsorted. The wait is freed, or the office is told what is short. **PR 3a built 2026-12-09, v2.9650. PR 3b, the screen, built 2026-12-10, v2.9684** (`src/components/materials/DeliveryArrivalSheet.tsx`, guide `say-a-delivery-came`). The Delivered row to Unsorted is left.
4. **Told, the guide, and the site's line back** (S). The job's people are told what arrives today.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## Left to do

Written 2026-12-09 with PR 1 and amended the same day with PR 2. The five calls are answered. These are the builder's details under them. They went to the managing session as picks, and the person may change any of them.

What the kernel settles, each one rule in `deliveriesByDay.ts`:

- **Every late load is under Needs a call,** an overdue one included. The loads that hold the next work lead.
- **Tomorrow is the next working day,** Monday to Friday. Work that starts today or was to start already counts too.
- **A load that came stays for the day it came.** After that the site's ledger has it.
- **A load expected after its work starts, and not yet due, stays on its day,** with words that say how far behind it comes.
- **The Job Mode card's count takes overdue loads too,** since the truck may come today.

What reading the app corrected:

- **A purchase order on Materials has no job and no day.** The second source is the procurement log (Submittals → Procure), which keeps an ordered day, an expected day, a delivered day and a purchase order's number, and reaches a job through its bid. **Set the day** writes that log's expected day.
- **The Materials strip is Plan, Purchase and Track.** The drawing names tabs the app does not have. The pick is Track, after On site.
- **A wait names who brings it in typed words.** The tab looks that name up among the supply houses for the rep, and says so where it finds none.

What the tab settles (PR 2, v2.9642, each one in `docs/recent-features/v2.9642.md`):

- **The tab is the office's and an estimator's.** A primary and a superintendent do not get it.
- **A load's job is the job on the ledger, for both sources.** A wait carries its GC project beside it, and its job is the project's billing job. A reader who cannot open the job sees an order's load named from its bid (v2.9651).
- **One load is one purchase order's lines due the same day.** A line with no number is a load of its own. Lines that came today stand apart from the ones still out.
- **The day is changed on the row, on every load that is not in.** Set the day is the same field on a load with none. It writes the schedule's wait or the order log's line.
- **On a phone the office's Track opens a row of two tabs.** A primary's Track is still On site in one press.

What the tab leaves open:

- **A tag's stage comes from the takeoff and is not read by the list.** Such a load holds no work here, so it needs a call only once its day has passed. Reading the split is one more read for each bid.
- **The rep is found by the house's exact name.** A name no supply house has says no rep is on file. A wait with nobody named, or typed as *the supplier*, says the delivery names no supplier and opens GC projects (v2.9651).
- **The header's search has no door to the tab.**

PR 3, the arrival, shipped in two parts:

- **PR 3a is the table and its functions** (v2.9650, `docs/migrations/20261210031118_delivery_arrivals.md`). The arrival sheet in PR 3b calls these functions.
- **PR 3b is the screen** (v2.9684, `docs/recent-features/v2.9684.md`): the arrival sheet with its two presses and the ticket's photo, this card's part of the Job Mode card's line, and the hour on the Deliveries tab.
- **Landing the lines in Unsorted shipped after PR 3b** (v2.9699 and v2.9700). See call 5 and the recovery check below.

What PR 3a settles, each one in `docs/recent-features/v2.9650.md`:

- **Anyone on the job may press, and the office on every job.** A training account, a digital twin and an archived account press nothing.
- **All of it is here marks the load in on its source.** Some is missing keeps the words and changes nothing else, so the load stays on the list and the work stays held.
- **The same press sent twice keeps one row.**
- **The ticket's photo is a ticket of the Ticket press,** tied to the arrival by the person who pressed, the day they pressed.

What PR 3a leaves open:

- **A GC project's billing job has no crew,** so the press on a schedule's wait is the office's today. The crew's press works on a job's order log.
- **Nothing takes a press back.** The office clears the day in the Schedule window or in Procure.
- PR 3a alone sent no notification. The office notice for short loads came later in v2.9701.
- The Job Mode card's line is card #494's file. The part this card hands in is settled with that lane first.

What PR 3b settles, each one in `docs/recent-features/v2.9684.md`. They went to the managing session as picks, and the person may change any of them:

- **The It's here press is settled from card #494's code on main.** That lane closed with its plan built. Its line takes other cards' parts, so this card's part goes in the same way, and the press is one more prop on the line.
- **It's here opens the sheet with every load of the job.** Each load has its own two answers.
- **The ticket's photo is offered after the press, never required.**
- **The office has It's here on each row of the Deliveries tab,** on every load that is not in and has a day and a job. That is the office's press on a schedule's wait, whose billing job has no crew.
- **A short load stays where it was on the list, in amber,** with who said what is missing.

What PR 3b leaves open:

- **A ticket kept on the phone with no signal is not put with the arrival.** It still goes to the job.
- **An estimator off the job sees It's here on the tab and is refused in words.**
- The later inventory and short-load notification work is recorded below.

The Needs you line (v2.9689, decision 10): the office's Needs you card reads *A load needs a call* on the Dashboard and on Quickfill, counted with the list's own rule (`loadsNeedingACall`), red when a load holds work that starts by the next working day. **Open Deliveries** opens the tab. One row is read from each source first, and the tab's whole read only when something is due. `docs/recent-features/v2.9689.md`.

Two calls went to the person before the two PRs left (asked 2026-12-10), and the owner took both picks the same day ("Yes to all picks on 499 and 502"):

- **What lands in Unsorted.** A line of a bid's order log has a name and a typed order number, no count and no link to a Materials purchase order, so call 5 has no count to land. The builder's pick: land only where the typed number matches exactly one Materials purchase order by its name, with that order's parts and counts. Built as the database's half first (v2.9699, `docs/migrations/20261210223800_delivery_land_order.md`): `delivery_land_order` lands once an arrival and once a purchase order a job, by the person who pressed. The sheet's press is v2.9700 (`docs/recent-features/v2.9700.md`): after **All of it is here** on an order's load it asks the database to land it and says what landed.
- **Who is pushed in PR 4.** The builder's pick: only the office, when a load is called short, through card 494's sender. Nobody on a plain arrival. Built as v2.9701 (`docs/recent-features/v2.9701.md`): the kind `delivery_short` on `notify-job-change`, the office roles pushed once an arrival, and the sheet says how many were told.

Call 502-U2, a load finds its purchase order by a pick (Taunya took it on 2026-12-11, and the five picks under it were built on 2026-12-13 as the hand-off's sheet put them):

- **The database's half is v2.9724** (`docs/migrations/20261213012632_delivery_order_pick.md`, `docs/recent-features/v2.9724.md`). A line of the order log keeps `purchase_order_id`. A picked order wins over a typed name. Two picked orders on one load land nothing. Lines group into a load as before.
- **The screen's half is v2.9725** (`docs/recent-features/v2.9725.md`): **Purchase order**, a second control beside the number box on the Procure line, offering the orders the person may read, newest 200, the picked one always shown.
- **Left open by it:** the bars that mark many lines ordered take a typed number alone, and the Deliveries tab does not name the picked order.

**Procure check, December 13.** The single-line picker passed all five checks on test records. Two delivered rows remained on a test job because there was no way to remove them from Unsorted.

### Check Procure and Deliveries together

In an offline reproduction with three selected lines, A and C saved and B failed. Both bulk ordering actions and **Mark delivered** reported the error, then success for all three and cleared the selection. No production records were involved. See [the row writer and bulk actions](../../src/components/bids/SubmittalProcurementPanel.tsx).

Use isolated test records for these draft changes. The two halves of the privacy fix that held [Deliveries #11382](https://github.com/clickconstruction/pipetooling.github.io/pull/11382) are live since 2026-12-16. [#11404](https://github.com/clickconstruction/pipetooling.github.io/pull/11404) takes the order’s name off the screens. [#11409](https://github.com/clickconstruction/pipetooling.github.io/pull/11409) stops the database from sending or storing it for a reader who cannot open the order. Its migration, `20261216062415`, was pushed right after its merge and cleared the names kept on earlier receipts. No walk on the live site has read a receipt as such a reader yet, which is the **Privacy** line below.

- [ ] **[Procure #11381](https://github.com/clickconstruction/pipetooling.github.io/pull/11381).** For both bulk order actions and **Mark delivered**, make only B fail. Expect **2 of 3 saved**. Only B stays selected. Retry B alone without duplicating A or C.
- [ ] **Order handoff.** Pick an order on selected lines and on a group. Check that a reader with access sees the same order on Deliveries, distinct from the typed supplier reference. For two loads on one job, distinguish inventory posted on this receipt from inventory already posted for that order.
- [ ] **Privacy.** Repeat with a recipient who can see the arrival but cannot read the order. Keep the order unnamed on the delivery row, the **Retry inventory** panel and the inventory result, even if a saved receipt contains its name. Check a failed lookup too. The load stays visible and the same recipient can still retry an eligible posting.

### Recovery after a saved arrival

[#11363](https://github.com/clickconstruction/pipetooling.github.io/pull/11363) ([v2.9751](../../docs/recent-features/v2.9751.md)) and its [migration](../../docs/migrations/20261214090343_delivery_inventory_recovery.md) are live. The [generated types and catalog](https://github.com/clickconstruction/pipetooling.github.io/pull/11370) merged separately. For a new matched whole order with inventory still pending, the original recipient can use **Retry inventory** from the sheet, Job Mode or Materials → Deliveries. Reopening does not post inventory.

On an isolated test job, interrupt the inventory update after saving a whole arrival. Reopen and retry. Check one arrival, one movement per order line and no remaining retry. Ask the office about older loads or possible manual stock entries first. This test does not authorize the separate short-load notification.

## How to verify

On a ZZ Test GC project with two test deliveries, one due today that holds tomorrow's work:

1. Open Materials → Deliveries. That one is first, under *Needs a call*. Change the other's day on its row and see it move. Put the day back the same way.
2. Use a simulated notification. On a phone, press **Some is missing** and photograph the test ticket. Check that the office would be notified once and the work stays held. Skip this step if it would notify the real office without a separate, explicit typed yes for that alert.
3. On the other, press **All of it is here**. The tab shows the hour. The site's ledger has the load in Unsorted. The work it held is free.

## What it rests on

#494 for who is told. #496 for the photo's facts. #503 reads the Delivered rows this makes.
