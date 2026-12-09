---
name: "Building's door: the daily log first"
number: 495
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built · the gate it opens was kept on purpose and the call is the owner's
summary: >
  The daily log, the Friday report, the RFIs and the punch list of a job we build are open to a dev alone while
  they are built. The field notes on the site describe them as how the company works. This card opens Building's
  door a window at a time, the daily log first, to the job's superintendent and the office. Only the owner can
  say Building is built enough to open.
next: The owner's word on whether Building is built enough to open. Nothing is built before it.
ask: owner · decide · Is Building built enough to open the daily log to a job's superintendent and the office?
size: S as a train of two (S · S)
blocker: stop: the owner's call that Building is ready · the gate was kept on purpose (card 188, row 117), and no session opens it on a guess
---

# Building's door: the daily log first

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

| Rows | The site's words | Today |
|---|---|---|
| 59 to 71 | The field notes: the look-ahead, open RFIs against the tasks they block, crew direction, the cycle of inspections and pay apps, float as a list of constraints | Built, and backed in the study's table. Most of it is behind a door only a dev opens. |

## What is there today

- GC mode's doors are one list, `src/lib/gc/doors.ts`: `office`, `money`, `schedule`, and `dev` *while its lane builds it*. Each door names what opens it.
- Building's presses on a GC project's card (Daily log, Punch list, Submittals, RFIs, Draws, Closeout, Pull work in) are on the `dev` door. Its eleven tables are `is_dev()`.
- Punch list #188, row 117, keeps that gate on purpose: *Building is still being built; its door is one list and one migration when it is.*
- A superintendent who opens the card sees a press they cannot use, and words that send them to a dev, who is not on the job.

## The decision

Drawn to these picks. None is the owner's yet.

1. **A window at a time, the daily log first.** It is the one thing a superintendent does every day. After one real week of logs, the rest open.
2. **The card asks for today's log.** *Today's log is not written*, with **Write today's log**, starting from yesterday's crews and weather.
3. **A closed press says who has it and when it opens.** It never says *ask a dev*.
4. **A press nobody in that seat will ever hold is not drawn.** Draws are not on a superintendent's card.
5. **Building's team**, once every window is open:

| Window | Who opens it |
|---|---|
| Daily log | the job's superintendent, the office |
| RFIs, Submittals, Punch list | the job's superintendent, the office |
| Friday report, the walk, Tell the trades | the office |
| Draws, Closeout money | the money team |

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **Is Building built enough to open?** Only the owner can say. The gate was kept on purpose (punch list #188, row 117).
2. **Who is on Building's team?** Pick: the table drawn.
3. **All at once, or a window at a time?** Pick: the daily log first, then the rest a week later, after one real week of logs.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing lit four presses at once. That is the migration, not what a superintendent meets on Monday.
- Now the After is week one, as call 3 picks it: the daily log alone, with a line on the card that asks for today's.
- The closed presses now say who has them and when they open. The old words sent a superintendent to a dev.
- Draws left the superintendent's card. A press nobody in that seat will ever hold is noise.

## Where it plugs in

**Exists.** `src/lib/gc/doors.ts` and its test, `src/lib/gc/access.ts` (`GC_BUILDING_TEAM`, `canUseGcBuilding`), the three team functions on the database (`gc_office_team()`, `gc_money_team()`, `gc_on_schedule_team(project)`), and Building's tables: `gc_daily_logs` with its crews and delays, `gc_rfis`, `gc_submittals`, `gc_draws`, `gc_weekly_reports`.

**New.** Building's door in the list, a function on the database that says who is on a project's Building team, and the policies that read it in place of `is_dev()`. The card's line that asks for today's log. The closed presses' words.

**Docs.** `ACCESS_CONTROL.md`, punch list #188's row 117, the daily log's guide and its roles line.

## The plan

1. **The daily log's door** (S). One migration: the team function, and the daily log's three tables read it. The door in `doors.ts`. The card's line and **Write today's log**. The closed presses' words.
2. **The rest, a week later** (S). One migration for the other tables, each on its window's row of the team table. Draws leave a superintendent's card.

Each migration changes who may read and write rows on prod, so each is pushed with the person who pushes at hand, and read back with `view_as` before it is called done.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On a ZZ Test GC project, with a test person set as its superintendent:

1. As that person, open the project's card. **Write today's log** is there. RFIs is closed and says who has it.
2. Write a log. As the office, read it.
3. As a field person who is not on that job, open the card. Nothing of Building is drawn.
4. As that superintendent, try a second ZZ Test project they are not on. Its log is closed.

## What it rests on

The owner's call. #505 reads better once real daily logs exist, since days lost come from them.
