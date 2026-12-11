---
name: "The site's ledger says what is running low"
number: 503
group: ready
status: asked 2026-12-08 · the owner took every pick the same day · PR 1, the days-left kernel (v2.9637), and PR 2a, Running low on the site's materials screen (v2.9640), and PR 2b, the same on the Tally's On site tab (v2.9641), built 2026-12-09 · PR 3, the ask on a Running low row (v2.9645), and the Job Mode card's row (v2.9646), built 2026-12-09 · the office's own mark on a part (v2.9647), built 2026-12-09 and pushed 2026-12-10, its look passed the same day and met finding 1089 · finding 1089 mended 2026-12-10 (v2.9688) · finding 1098 mended 2026-12-10 (v2.9696) · both mends' looks passed 2026-12-10 · the three Running low lists read the office's mark, built 2026-12-11 (v2.9712), its look passed the same day on all seven steps
summary: >
  The site promises automated inventory management. The app keeps a ledger of what is in every cage and box on
  a site. It counts what is there and never says what is about to run out. This card works out how many days
  of each part are left from what the site used in the last two weeks, lists the parts that need an order
  first, and fills one purchase order for them that a person sends.
next: The person's word to retire the card. Nothing is left to build and no look is owed: the look at a part listed by the office's mark alone (v2.9712) passed on 2026-12-11 on all seven steps of its road. The looks of the four screens passed on 2026-12-10: the site's screen (v2.9640), the Tally's On site tab (v2.9641), the ask on a row (v2.9645) and the Job Mode card's row (v2.9646). Finding 1089's mend (v2.9688) passed its look on 2026-12-10, paged and with Load all on, and finding 1098's (v2.9696) passed the same day.
size: M as a train of three (S · M · S)
blocker: Nothing. The office's own mark (v2.9647) is pushed: its one column and its read-only function are on prod, and the types after them are on main (#11238).
---

# The site's ledger says what is running low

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
| 33 | *Automated inventory management* | Partly. A ledger of what is in each cage and box, with labels, what was used and what walked away. People press it. No stock levels and no reorder. |

## What is there today

- The ledger (`src/lib/materials/onSite.ts`) keeps rows: delivered, moved, used, returned, taken, cannot find, damaged, counted. What is on hand is their sum.
- Tally → On site, the site's materials screen, has three tiles (Boxes, Due a count, Missing this week) and a list By part, with a count and its boxes. Every seat opens it.
- Six elbows may be plenty or nearly none. The screen cannot say.
- The crew finds out at the box, and someone drives to the counter.
- A bill's lines never land in the ledger by themselves (`manifest.ts`): a wrong line would read as material that walked away.
- A part's row has **Ask for more** (built). It files a request on the job's Parts tab and drafts a purchase order. The office and a job's primary can file it. A helper or a sub reads *Only the office can file a parts request on this job.*

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **Nobody sets a mark.** A big site holds hundreds of parts, so marks would never be set, and a mark set in framing is wrong by trim.
2. **The app works out days left** from what the site used in the last two weeks, which the ledger already keeps. That is the word *automated* made true with no set-up.
3. **Running low sits above By part,** soonest first, each row with *about 4 days left* and the count to order.
4. **One press, the one a part already has.** **Ask for 40 more** is **Ask for more** with the count filled in to cover two more weeks at this pace. It files the request and drafts the order. A person changes a count, and a person sends it.
5. **A fourth tile, Running low.** Missing this week keeps its place.
6. **A bill's line still does not land by itself,** and the app never orders by itself.
7. **A seat that cannot file gets Tell the office.** A helper or a sub is the one at the box. Their press writes one line on the job's thread.
8. **What reaches whom.** A part running low does not push a phone and does not join Needs you. It is the tile on Tally, the row on the Job Mode card's line, and the draft order on Materials.

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **When is a part low?** Answer: under a week left at the pace of the last two weeks. One Settings number.
2. **Can the office set its own mark on a part?** Answer: yes, on a part the pace gets wrong. It is never asked for.
3. **Does a bill's line land in the ledger by itself?** Answer: no. The office looks first, as today.
4. **Does the app order by itself?** Answer: no. It fills the purchase order, and a person sends it.
5. **May a helper file the parts request?** Answer: no, as today. They tell the office in one press.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing put a low mark on each part, set by the office. The marks would never be set, and would be wrong by trim.
- Now the app works out days left from what the site used.
- The first drawing dropped **Missing this week** to fit the new tile. It is back, and the row has four.
- The low rows moved above By part and carry the order count, so the list to reorder and the list of what is low are one list.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

The screen is Tally, On site, which every seat opens. The press is the one already under a part, with the count filled in.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| The office, or the job's primary | Tally, On site (`/tally`) | A fourth tile and a section above By part. The press is Ask for more, which exists, with the count worked out. | **Ask for 40 more** |
| A helper or a sub on the job | Tally, On site (`/tally`) | A helper cannot file a parts request today. The press tells the office on the job's thread. | **Tell the office** |
| The same person | The Job Mode card (`/dashboard`) | The card's one line says it before the box is empty. | **Open** |
| The office | The job's Parts tab, and Purchase Orders (`/jobs?tab=parts`) | The request and its draft order land where Ask for more lands them today. | none |

**The new presses, and where each lives.**

- **Ask for 40 more**: a low part's row on Tally, On site. For the office and the job's primary.
- **Tell the office**: the same row. For a helper or a sub.

**Who does not meet it.**

- Nobody sets a mark. No seat is asked to set a low mark. The office may set one on a part the pace gets wrong.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- The card drew a new press, *Raise a purchase order*. A part already has **Ask for more**, which files the request and drafts the order. Running low uses it, with the count filled in.
- A helper or a sub cannot file that request today. They are the ones at the box, so their row gets **Tell the office**, a line on the job's thread.
- The screen is named as it is in the app: Tally, On site. Every seat opens it.

## Where it plugs in

**Exists.** The ledger and its rows. The site's materials screen. Purchase orders. What to stock (`src/lib/materials/lines/whatToStock.ts`, punch list #298).

**New.** One kernel: a part's rows in, and out its pace, its days left, whether it is low, and the count that covers two more weeks. The Running low section and its tile. The press that fills a purchase order's draft.

**Leftovers it meets.** Punch list #304, #398, #294 and #298 each left a piece on this ledger. This card reads them before PR 2. A part with too little use to have a pace says so, and is never called low on a guess.

## The plan

1. **The kernel** (S). Pace, days left, the order count, and the too-little-use case, with unit tests. Owes nothing on prod. **Built 2026-12-09, v2.9637** (`src/lib/materials/runningLow.ts`).
2. **Running low** (M). The section, the tile, and the Settings number. **PR 2a built 2026-12-09, v2.9640**: the site's materials screen. **PR 2b built 2026-12-09, v2.9641**: the Tally's On site tab.
3. **The ask** (S). **Ask for N more** over Ask for more, and **Tell the office** for a seat that cannot file. A guide. **Built 2026-12-09, v2.9645** (`src/lib/materials/runningLowAsk.ts`).

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## Left to do

Written 2026-12-09 with PR 1. The five calls are answered. These are the builder's details under them. Each is a named constant in the kernel, so another answer is one line. They went to the managing session as picks, and the person may change any of them.

- **Use is the Used press alone.** Taken, Can't find, Damaged and Returned are not the pace.
- **The pace is the fortnight's use over fourteen days,** on every part, a new one included.
- **Too little use** is fewer than two Used rows in the fortnight.
- **Days left round down.** Low is under seven. None on hand reads *none left* and sorts first.
- **The ask is two weeks at the pace,** rounded up, and not less what is on hand.
- **One part is one row across its boxes,** Unsorted included, with the names a person joined.

What the three PRs do not place:

- **The office's own mark** (call 2). A count, and a part at or under it is low whatever the pace. The kernel takes it. **The column, the feed and the field built 2026-12-09, v2.9647**, the only PR that owes prod. The owner's pick of 2026-12-10: the mark lives on the part (`material_parts.low_mark`), so it is book wide and a typed name carries none. The office sets it on the part's window in the parts book, **Low on site at**. A helper and a sub read no row of the parts book, so on the owner's word, *Yes, add it*, `part_low_marks()` hands every signed-in seat the marks and nothing else. **The lists read the mark since 2026-12-11, v2.9712**: the site's screen, the Tally's On site tab and the Job Mode card hand `marksByKey` to the kernel over one shared read (`readLowMarksShared`), and a part listed by its mark alone reads *at the office's mark of 10* where the days sit. Client only. Its look is owed, by the road in [v2.9712](../../docs/recent-features/v2.9712.md).
- **The Job Mode card's row** (decision 8). **Built 2026-12-09, v2.9646** (`src/lib/materials/runningLowDoor.ts`), settled with card #494's lane and card #502's. The card reads the job's boxes and its Used rows, and the job's lines only when a pace is possible. It owes nothing on prod.
- **The ask (PR 3), as built.** **Ask for 6 more** opens the part's own ask sheet on the count, and the sheet's press files it: a person may change a count before it is filed. **Tell the office** is one plain line on the job's thread, with no push and nothing on Needs you. The row says it was told until the tab is left, and nothing stops a second line on a later visit.
- **A part used down to none** has no row on By part. PR 2 draws it from its use, as *none left*.
- **The Settings number** is a key in `app_settings`, so PR 2 owes no migration. A dev changes it on the section's first line. The office changing it needs a policy, which is a migration.
- **Where it is drawn.** The card named one Tally screen with three tiles and By part. Main has none. The person's word of 2026-12-10 UTC, *Yes, build picks*: PR 2a is the site's materials screen, PR 2b the Tally's On site tab, and the office's desk for one job is left as it is.

## How to verify

On a ZZ Test site with three test parts:

1. Give one part enough Used rows in two weeks to leave four days. It is listed under Running low, first.
2. Give one part a single Used row. It is not called low.
3. Press **Ask for 6 more**. The request is on the job's Parts tab with a draft purchase order, and nothing is sent. As a helper, the press reads **Tell the office**.
4. Add a Delivered row for the part. It leaves Running low.

## What it rests on

It reads better after #502, whose press makes Delivered rows on the day a load lands.
