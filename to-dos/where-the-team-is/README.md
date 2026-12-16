---
name: "Where the team is"
number: 504
group: ready
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day · PR 1, the kernel, in v2.9655 on `claude/504-where-the-team-is-efce5b` (run 32) · PR 2, the ask, in v2.9658 · PR 3a, the line on People, Hours and the Settings card, in v2.9667 · PR 3b, the pin's count and the map's plain line, in v2.9668 · PR 4, My logbook's Where the app knows I was, in v2.9669 · PR 5, the guide, in v2.9670 · the word on three more lists in v2.9677
summary: >
  The site promises GPS location for team members. The app keeps the place of every clock press and draws it on
  People, Hours. Nothing measures that place against the job, so a clock-in from the supply house reads as on
  site. This card asks a person who clocks in away from the job where they are, draws an amber line on the hours
  being approved, and shows a person every place the app keeps about them. Nobody is followed between presses.
next: the site's line, in the site's repository (card #492). The card stays open until the walker has seen the words on a crew's clock in.
size: M as a train of five (S · S · M · S · S)
blocker: Nothing. PR 2's migration is its own PR and is pushed before the ask merges. Following a person between presses is not in this card, and would be a question for counsel first.
---

# Where the team is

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
| 23 | *GPS location tracking for deliveries and team members* | Partly. A clock-in keeps the phone's place. The map places people by their job. On my way guesses minutes from the phone. The delivery half is #502. |

## What is there today

- A clock press keeps its place (`clock_sessions`: `clock_in_lat`, `clock_in_lng` and their fellows). **On my way** keeps one too (punch list #112, built).
- People → Hours draws each press's place under **Time & location**. The Dashboard's Currently In strip has a map press.
- Currently In → Map draws a pin for each job with people clocked in (`src/lib/clockedInMap.ts`, `ClockedInMapModal.tsx`). *A pin is a job, not a person.*
- Nothing measures a press against the job. Someone clocked in from the supply house reads as on site.
- A person cannot see what places the app keeps about them.

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **A press away from the job asks one question.** *You are 4 miles from the job. Where are you?* Four answers, one tap. The answer rides with the press, and the press is never refused.
2. **The amber line sits where hours are approved.** On the row in People → Hours: *clocked in 4 mi from the job · said: at the supply house*, with what came next and **Call**. A press on the lot reads *on the lot* and nothing more.
3. **The job's pin counts only the people whose press was there,** so the number on the map is true.
4. **The map says it plainly:** *A place is kept when a person presses. Nobody is followed between presses.*
5. **A person sees their own.** My logbook gets *Where the app knows I was*, with each place and the press that made it. Nothing is kept about a person that the person cannot read.

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **Are people followed between presses?** Answer: no. If yes, it is a question for the attorney first.
2. **How far is off the lot?** Answer: more than a quarter mile from the job's point. One Settings number.
3. **Who sees the amber line?** Answer: whoever approves that person's hours.
4. **Does a person see their own?** Answer: yes, on My logbook.
5. **Is the person asked at the press?** Answer: yes, one tap and never a typed reason. The line then arrives explained, and nobody is called to account for a supply run.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing wrote a sentence of presses under every person. On a day with thirty people nobody would read it.
- Now a person on the lot gets one green word, and only a press away from the job gets a line, in amber, with **Call**.
- The job's pin now counts only people whose press was there.
- A person seeing their own places was a call in the first pass. It is now drawn, since that screen is what makes the rest fair to ask of a crew.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

Hours already shows the place of every press. Nothing measures it against the job. The measure goes where hours are approved, and the person is asked first.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| Anyone clocking in away from the job | The clock-in sheet (`Clock In`) | A press away from the job asks one question. The answer rides with the press. | **At the supply house** |
| Whoever approves the hours | People, Hours, Time and location (`/people`) | The amber line sits on the row being approved, with what the person said. | **Call** |
| The office | The Dashboard, Currently In, Map (`/dashboard`) | The pin's number is true, and the map says its own rule. | none |
| Any person, about themselves | My logbook (`/my-logbook`) | A person reads every place the app keeps about them. | none |

**The new presses, and where each lives.**

- **At the supply house, and three more**: the clock-in sheet, only when the press is away from the job. For the person clocking in.
- **Call**: the amber line on People, Hours. For whoever approves the hours.

**Who does not meet it.**

- A teammate. Nobody reads a place but the person and whoever approves their hours.
- The customer. A customer is told a tech is on the way. They never read a place.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- A correction. The card said the map shows neither kept place. People, Hours already draws each press's place under Time and location, and the Currently In strip has a map press.
- What is missing is the measure against the job. It now sits on the row where the hours are approved, not on a map somebody must think to open.
- Added the ask. A person away from the job says where they are in one press, so the line arrives explained and nobody is called to account for a supply run.

## Where it plugs in

**Exists.** The place on a clock session and on On my way. People → Hours and its **Time & location**. The map and its kernel. The job's own point. My logbook.

**New.** One kernel: a press's place and the job's point in, and out *on the lot* or how far. The ask on the clock-in sheet, and the one column that keeps its answer. The amber line on Hours and on the strip, and who may read it. The pin's count. *Where the app knows I was* on My logbook.

**To check first.** That On my way's place is kept where Hours can read it under the reader's own rights.

## The plan

1. **The kernel** (S). On the lot or how far, the Settings number, with unit tests.
2. **The ask at the press** (S). The question on the clock-in sheet, and one migration for its answer.
3. **Hours and the map** (M). The amber line with **Call** on the row being approved, the green word, the pin's count, and the plain line.
4. **My logbook** (S). *Where the app knows I was*.
5. **The guide, and the site's line back** (S). The line says *where a person pressed*, not tracking.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## Where it stands

- **PR 1, the kernel, is built** (v2.9655): `src/lib/clock/pressPlace.ts` says of one press *on the lot*, how far, or that it cannot tell. No screen reads it yet.
- **PR 2, the ask, is built** (v2.9658): a clock in more than a quarter mile from the job opens **Where are you?** with four answers, after the press is saved. Its three columns are PR 2a's migration.
- **Eight calls found in the code were answered** on 2026-12-10, each as picked: "Yes to all on … 504".
  1. A place guessed from the network is never measured.
  2. A dev sets the quarter mile, from a tenth of a mile to five.
  3. A job with no point is not measured, and there is no number per job.
  4. A bid is measured against its address, the office job against the office, and a press on no job never.
  5. Clock in alone asks. Clock out is never asked or flagged. I'm here only says when the lot was reached.
  6. The press saves first, and the question comes once the place is back. Closing it leaves a blank.
  7. The amber line is for the people the app lets approve hours today, never the person themself.
  8. The phone's own error is kept beside the place, and a place wider than the lot's reach is not sure.
- **On my way keeps a time and no place.** My logbook lists it with its time alone, and no new place is kept for it.
- **PR 3a, the line on People, Hours, is built** (v2.9667): a row of Clock sessions reads *on the lot* in green, or an amber line with the distance, what the person said, what came next and **Call**. Nobody sees it on their own row.
- **The Settings number has its card** (v2.9667): Settings, Jobs, bills and liens, **Clock in away from the job**, set by a dev.
- **Three picks taken while building PR 3a**, each one line to undo:
  1. A clock in from before v2.9658 keeps no accuracy, so it is not measured and draws no word. Nothing is back-filled.
  2. *place not sure* is drawn only when the phone gave its own place and was not sure of it. A guessed place draws no word.
  3. What came next is *on the lot at* a time when **I'm here** was pressed on the lot, else *pressed On my way at* a time. The mock-up's *about 12 min out* is not drawn, since no minutes are kept.
- **The three other session lists draw the word since v2.9677:** the approvals queue window, the phone's Who's in, and My Team on the Dashboard.
- **PR 3b, the map, is built** (v2.9668): for the people who approve hours a pin counts only the people not measured away from the job, each person's row in the pin's popup reads *on the lot* or carries the amber line with **Call**, and the list marks an away person in amber. Under the map everyone reads the plain line.
- **Two picks taken while building PR 3b**, each one line to undo:
  1. Only a measure takes a person off a pin. A person whose place is not known stays counted.
  2. A master sees the line on the map only when on the pay approval list, which is narrower than the strip's approve presses.
- **PR 4, My logbook, is built** (v2.9669): `/my-logbook` lists *Where the app knows I was* for every signed-in person, each of their own clock presses with the place it kept. **My logbook** is in everyone's gear menu so the list can be reached.
- **Two picks taken while building PR 4**, each one line to undo:
  1. The menu row shows for every signed-in person, whether or not the office showed the logbook. The license part still waits for the office.
  2. Rejected and revoked sessions are listed too, since their places are still kept.
- **A question PR 4 leaves open.** The list holds the places of clock presses. A report, a photo, a delivery marked arrived and a dispatch or estimator request each keep a place too. The section's words claim only clock presses. Whether those belong on the list is the owner's call.
- **PR 5, the guide, is built** (v2.9670): **Know where the team is** says in one place what is kept, at which press, and who sees what, and links to the four screens' own sections.
- **The line offered to the site**: *See where each person clocked in, measured against the job. A place is kept when a person presses, and nobody is followed.* It replaces the team half of *GPS location tracking for deliveries and team members*. The site is its own repository, so the line is written there, with card #492's claims file. Nothing of the site is changed from this card.
- **Left:** the site's line (in the site's repository), and the owner's answer on whether the places kept on reports, photos, deliveries and requests belong on My logbook.

## How to verify

With two test people on a ZZ Test job:

1. Clock one in on the lot. People → Hours reads *on the lot*, and the pin counts one.
2. Clock the other in from a place a few miles off. The sheet asks where they are. Hours shows the amber line with the distance and the answer, and the pin still counts one.
3. As a person who does not approve their hours, look for the amber line. It is not drawn.
4. As the second person, open My logbook. Both of their places are listed, and nobody else's.

## What it rests on

#502 for a delivery's place. Punch list #112 is built, with its live walk left.
