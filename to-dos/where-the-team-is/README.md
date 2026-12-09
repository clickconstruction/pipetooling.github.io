---
name: "Where the team is"
number: 504
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site promises GPS location for team members. Today the map puts each person on the job they clocked into.
  It does not show where they pressed, or when. This card gives each person one row, a green word when the
  press was on the lot and an amber line with Call when it was not, and shows a person every place the app
  keeps about them. Nobody is followed between presses.
next: The owner's four picks, then PR 1, the kernel that says on the lot or how far.
ask: owner · decide · A place is kept only when a person presses, and nobody is followed between presses. Is that the line?
size: M as a train of four (S · M · S · S)
blocker: The four calls. Following a person between presses is not in this card, and would be a question for counsel first.
---

# Where the team is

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
| 23 | *GPS location tracking for deliveries and team members* | Partly. A clock-in keeps the phone's place. The map places people by their job. On my way guesses minutes from the phone. The delivery half is #502. |

## What is there today

- Currently In → Map draws a pin for each job with people clocked in (`src/lib/clockedInMap.ts`, `ClockedInMapModal.tsx`). *A pin is a job, not a person.*
- Someone clocked in from the supply house reads as on site.
- A clock-in keeps a place. **On my way** keeps one too (punch list #112, built). The map shows neither.
- A person cannot see what places the app keeps about them.

## The decision

Drawn to these picks. None is the owner's yet.

1. **One row a person.** A green *on the lot* when the press was at the job. Nothing more for them.
2. **Only the exception gets words.** A press away from the job is an amber line, *clocked in 4 mi from the job*, with what came next and **Call**.
3. **The job's pin counts only the people whose press was there,** so the number on the map is true.
4. **The map says it plainly:** *A place is kept when a person presses. Nobody is followed between presses.*
5. **A person sees their own.** My logbook gets *Where the app knows I was*, with each place and the press that made it. Nothing is kept about a person that the person cannot read.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **Are people followed between presses?** Pick: no. If yes, it is a question for the attorney first.
2. **How far is off the lot?** Pick: more than a quarter mile from the job's point. One Settings number.
3. **Who sees the amber line?** Pick: whoever approves that person's hours.
4. **Does a person see their own?** Pick: yes, on My logbook.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing wrote a sentence of presses under every person. On a day with thirty people nobody would read it.
- Now a person on the lot gets one green word, and only a press away from the job gets a line, in amber, with **Call**.
- The job's pin now counts only people whose press was there.
- A person seeing their own places was a call in the first pass. It is now drawn, since that screen is what makes the rest fair to ask of a crew.

## Where it plugs in

**Exists.** The map and its kernel. The place a clock-in keeps and the place On my way keeps. The job's own point. My logbook.

**New.** One kernel: a press's place and the job's point in, and out *on the lot* or how far. The rows a person. The amber line and who may read it. *Where the app knows I was* on My logbook.

**To check first.** That the two places are kept where the map can read them under the reader's own rights. If the amber line needs a read the map does not have today, PR 2 adds it by migration.

## The plan

1. **The kernel** (S). On the lot or how far, the Settings number, with unit tests.
2. **The map** (M). A row a person, the green word, the amber line with **Call**, the pin's count, and the plain line.
3. **My logbook** (S). *Where the app knows I was*.
4. **The guide, and the site's line back** (S). The line says *where a person pressed*, not tracking.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

With two test people on a ZZ Test job:

1. Clock one in on the lot. The map reads *on the lot*, and the pin counts one.
2. Clock the other in from a place a few miles off. The amber line shows with the distance, and the pin still counts one.
3. As a person who does not approve their hours, open the map. The amber line is not drawn.
4. As the second person, open My logbook. Both of their places are listed, and nobody else's.

## What it rests on

#502 for a delivery's place. Punch list #112 is built, with its live walk left.
