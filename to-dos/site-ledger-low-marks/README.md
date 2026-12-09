---
name: "The site's ledger says what is running low"
number: 503
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site promises automated inventory management. The app keeps a ledger of what is in every cage and box on
  a site. It counts what is there and never says what is about to run out. This card works out how many days
  of each part are left from what the site used in the last two weeks, lists the parts that need an order
  first, and fills one purchase order for them that a person sends.
next: The owner's four picks, then PR 1, the days-left kernel.
ask: owner · decide · A part is low when under a week is left at the last two weeks' pace. Is a week the right mark?
size: M as a train of three (S · M · S)
blocker: The four calls. Nothing on prod is owed unless call 2's own mark on a part is built, which is one column.
---

# The site's ledger says what is running low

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
| 33 | *Automated inventory management* | Partly. A ledger of what is in each cage and box, with labels, what was used and what walked away. People press it. No stock levels and no reorder. |

## What is there today

- The ledger (`src/lib/materials/onSite.ts`) keeps rows: delivered, moved, used, returned, taken, cannot find, damaged, counted. What is on hand is their sum.
- A site's materials screen has three tiles (Boxes, Due a count, Missing this week) and a list By part, with a count and its boxes.
- Six elbows may be plenty or nearly none. The screen cannot say.
- The crew finds out at the box, and someone drives to the counter.
- A bill's lines never land in the ledger by themselves (`manifest.ts`): a wrong line would read as material that walked away.

## The decision

Drawn to these picks. None is the owner's yet.

1. **Nobody sets a mark.** A big site holds hundreds of parts, so marks would never be set, and a mark set in framing is wrong by trim.
2. **The app works out days left** from what the site used in the last two weeks, which the ledger already keeps. That is the word *automated* made true with no set-up.
3. **Running low sits above By part,** soonest first, each row with *about 4 days left* and the count to order.
4. **One press: Raise a purchase order for 2 parts.** It fills the order to cover two more weeks at this pace. A person changes a count on the order, and a person sends it.
5. **A fourth tile, Running low.** Missing this week keeps its place.
6. **A bill's line still does not land by itself,** and the app never orders by itself.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **When is a part low?** Pick: under a week left at the pace of the last two weeks. One Settings number.
2. **Can the office set its own mark on a part?** Pick: yes, on a part the pace gets wrong. It is never asked for.
3. **Does a bill's line land in the ledger by itself?** Pick: no. The office looks first, as today.
4. **Does the app order by itself?** Pick: no. It fills the purchase order, and a person sends it.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing put a low mark on each part, set by the office. The marks would never be set, and would be wrong by trim.
- Now the app works out days left from what the site used.
- The first drawing dropped **Missing this week** to fit the new tile. It is back, and the row has four.
- The low rows moved above By part and carry the order count, so the list to reorder and the list of what is low are one list.

## Where it plugs in

**Exists.** The ledger and its rows. The site's materials screen. Purchase orders. What to stock (`src/lib/materials/lines/whatToStock.ts`, punch list #298).

**New.** One kernel: a part's rows in, and out its pace, its days left, whether it is low, and the count that covers two more weeks. The Running low section and its tile. The press that fills a purchase order's draft.

**Leftovers it meets.** Punch list #304, #398, #294 and #298 each left a piece on this ledger. This card reads them before PR 2. A part with too little use to have a pace says so, and is never called low on a guess.

## The plan

1. **The kernel** (S). Pace, days left, the order count, and the too-little-use case, with unit tests. Owes nothing on prod.
2. **Running low** (M). The section, the tile, and the Settings number.
3. **The order** (S). **Raise a purchase order for N parts**, as a draft a person sends. A guide.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On a ZZ Test site with three test parts:

1. Give one part enough Used rows in two weeks to leave four days. It is listed under Running low, first.
2. Give one part a single Used row. It is not called low.
3. Press **Raise a purchase order for 1 part**. A draft opens with the count, and nothing is sent.
4. Add a Delivered row for the part. It leaves Running low.

## What it rests on

It reads better after #502, whose press makes Delivered rows on the day a load lands.
