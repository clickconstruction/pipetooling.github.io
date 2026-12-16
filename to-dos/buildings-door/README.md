---
name: "Building's door: the daily log first"
number: 495
group: ready
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built · the gate it opens was kept on purpose and the call is the owner's · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day · 2026-12-16: call 1 answered, the daily log opens first and alone
summary: >
  The daily log, the Friday report, the RFIs and the punch list of a job we build are open to a dev alone while
  they are built. The field notes on the site describe them as how the company works. This card opens Building's
  door a window at a time, the daily log first, to the job's superintendent and the office. Only the owner can
  say Building is built enough to open.
next: Build the daily log's door, the first PR of the train. The other windows wait for one real week of logs.
size: S as a train of two (S · S)
blocker: None for the daily log. The other windows wait for one real week of logs.
---

# Building's door: the daily log first

**Answered · 2026-12-16.** Call 1 is answered: Building opens for the daily log only, to the people the table names, on the word of the person at the keyboard on 2026-12-16, *All as recommended*, to the decision list of that day. The rest follows after one real week of logs.

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file, and the map by person is [`map.html`](map.html). Every name, place and figure in them is made up.

## The ask

> Can you take a look at https://clickconstruction.com and let me know what we might need to add to ClickTooling to add enough features to support many of the claims being made?

That was the question of 2026-12-08. The answer was a study of the site's 71 claims against the app, and a list of the smallest builds that back the most claims. Then:

> Help me come up with a plan to do all Smallest builds that back the most claims as I want to do claims 1, 21, 22, 23, 30, 33, 35, 42, 44, 58, 60 too

This card is one of the *smallest builds that back the most claims*.

And, as the cards were being written:

> For each of these cards, there needs to be mockups showing the before and after I can evaluate, for each card please make the mockup and then ask, is this the best we can do and save the revised mockup to the card

And once the fifteen were written:

> All of these cards are just wonderful, for each one I would like us to map out in the app how we should add them and what they should look like based on all the users that use them and where buttons live and where we should add more buttons and surfaces after that do a pass of them thinking holistically, and asking ourselves "is this the best we can do" and then I can answer any questions on them while we get to the point they are ready to build

And on 2026-12-08, with the maps and the twelve questions of card 510 in hand:

> I like all of your picks, save them

## The claim it backs

The row numbers are the study's, which read the site as it stood on 2026-12-08.

| Rows | The site's words | Today |
|---|---|---|
| 59 to 71 | The field notes: the look-ahead, open RFIs against the tasks they block, crew direction, the cycle of inspections and pay apps, float as a list of constraints | Built, and backed in the study's table. Most of it is behind a door only a dev opens. |

## What is there today

- GC mode's doors are one list, `src/lib/gc/doors.ts`: `office`, `money`, `schedule`, and `dev` *while its lane builds it*. Each door names what opens it.
- Building's presses on a GC project's card (Daily log, Punch list, Submittals, RFIs, Draws, Closeout, Pull work in) are on the `dev` door. Its eleven tables are `is_dev()`.
- Punch list #188, row 117, keeps that gate on purpose: *Building is still being built; its door is one list and one migration when it is.*
- A superintendent cannot open GC projects at all today: `/gc` is not on their list (`SUPERINTENDENT_PATHS`). The code's own note says *Building's door adds the superintendent* (`src/lib/gc/access.ts`).

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **A window at a time, the daily log first.** It is the one thing a superintendent does every day. After one real week of logs, the rest open.
2. **The log comes to the superintendent.** *Today's log is not written*, with **Write today's log**, starting from yesterday's crews and weather. It sits on the project's card, on the Job pace card on the phone, and at clock-out as the review's last ask.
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

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick. Call 1 had no pick. It is the one call still open, and only the owner can answer it.

1. **Is Building built enough to open?** Only the owner can say. The gate was kept on purpose (punch list #188, row 117).
2. **Who is on Building's team?** Answer: the table drawn.
3. **All at once, or a window at a time?** Answer: the daily log first, then the rest a week later, after one real week of logs.
4. **Is the phone's ask wanted in week one?** Answer: yes. A log is written on a site, and the project's card is a computer page.

## Carried from card #506

Punch list #506, My numbers, was retired on 2026-12-13 with two calls open and nothing built for either. They are carried here because a superintendent's My numbers tiles wait on this card.

- **506-11.** Under View as a named real person, **Change** saves onto that person's own card. The pick put to the person: hold the save while View as is on, and say nothing was saved. A small build if taken.
- **506-12.** The tile and the guide say *within the hour* and Messages says *within an hour*. The tile's door lands on Messages with the strip folded. The pick put to the person: Messages' words win on the tile and the guide, and the guide says the one more press.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing lit four presses at once. That is the migration, not what a superintendent meets on Monday.
- Now the After is week one, as call 3 picks it: the daily log alone, with a line on the card that asks for today's.
- The closed presses now say who has them and when they open. The old words sent a superintendent to a dev.
- Draws left the superintendent's card. A press nobody in that seat will ever hold is noise.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

A superintendent cannot open GC projects today. The code's own note says Building's door lets them in. A log is written on a site, so the ask also comes to the phone.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| The job's superintendent | Job Mode, the Job pace card (`/dashboard`) | The card that already reads the superintendent's project asks for the day's log. | **Write today's log** |
| The same person | The clock-out review (`Clock out`) | The log is asked at clock-out, when the day is over and still fresh. | **Save the log** |
| The same person | The Projects board (`/projects-board`) | On a computer the same ask sits on the project's card, the board a superintendent can open. | **Catch up** |
| The office, and the superintendent on their own project | GC projects, the project's card (`/gc`) | The press a dev alone had opens to the office. A press still closed says who has it and when it opens. | **Open** |

**The new presses, and where each lives.**

- **Write today's log**: the Job pace card on the superintendent's phone. For the superintendent.
- **Save the log**: the clock-out review, as its last ask. For the superintendent.
- **Catch up**: the project's card on the Projects board. For the superintendent.

**Who does not meet it.**

- A helper or a sub. The log is the superintendent's. A crew member is counted in it and writes none.
- A superintendent on Draws and closeout money. Those presses are not drawn for that seat.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- A correction. The card drew a superintendent opening a GC project's card today. They cannot: the page is not on their list, and the code's own note says Building's door adds them. So PR 1 opens the page as well as the tables.
- A door on a computer page does not reach a person standing on a site. The ask now also sits on the Job pace card, and at clock-out as the review's last ask.
- A new call for the owner: is the phone's ask wanted in week one, or the project's card alone? The map is drawn to both.
- To check first. The Job pace card reads a Pipeline job. A project we build reaches it through the job its own crew's package names. A project with no such job has no Job pace card, and there the ask is the project's card alone.

## Where it plugs in

**Exists.** `src/lib/gc/doors.ts` and its test, `src/lib/gc/access.ts` (`GC_BUILDING_TEAM`, `canUseGcBuilding`), the three team functions on the database (`gc_office_team()`, `gc_money_team()`, `gc_on_schedule_team(project)`), and Building's tables: `gc_daily_logs` with its crews and delays, `gc_rfis`, `gc_submittals`, `gc_draws`, `gc_weekly_reports`.

**New.** Building's door in the list, a function on the database that says who is on a project's Building team, and the policies that read it in place of `is_dev()`. The card's line that asks for today's log. The closed presses' words.

**Docs.** `ACCESS_CONTROL.md`, punch list #188's row 117, the daily log's guide and its roles line.

**The page too.** PR 1 adds `/gc`, held to their own project, to a superintendent's list, as the code's note plans. The ask on the Job pace card and in the clock-out review is new.

## The plan

1. **The daily log's door** (S). One migration: the team function, and the daily log's three tables read it. The door in `doors.ts`. The card's line and **Write today's log**. The closed presses' words.
2. **The rest, a week later** (S). One migration for the other tables, each on its window's row of the team table. Draws leave a superintendent's card.

Each migration changes who may read and write rows on prod, so each is pushed with the person who pushes at hand, and read back with `view_as` before it is called done.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On a ZZ Test GC project, with a test person set as its superintendent:

1. As that person, open the project's card. **Write today's log** is there. RFIs is closed and says who has it. On a phone, the Job pace card asks for the log, and so does clock-out.
2. Write a log. As the office, read it.
3. As a field person who is not on that job, open the card. Nothing of Building is drawn.
4. As that superintendent, try a second ZZ Test project they are not on. Its log is closed.

## What it rests on

The owner's call. #505 reads better once real daily logs exist, since days lost come from them.
