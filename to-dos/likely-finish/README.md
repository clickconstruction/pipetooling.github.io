---
name: "A likely finish"
number: 505
group: ready
status: asked 2026-12-08 · a mock-up and its second pass the same day · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day · PR 1, the kernel, built 2026-12-10 (v2.9685) · PR 2, the record across jobs, built the same day (v2.9687, one migration) · the person took the seven builder's calls the same day · PR 3, the card and the Schedule window's measure, built the same day (v2.9692) · PR 4, the guide and the site's line, built the same day (v2.9693) · finding 1099, two finish days that did not say whose they were, mended the same day (v2.9697) · the push of 20261210202000 and its types are on main (#11287) · seen live 2026-12-10 and 2026-12-11 for *Too early* alone
summary: >
  The site promises predictive delay analysis. Today the app says when a job finishes if every bar goes as
  drawn. It does not say how likely that is. This card reads a range for the finish from each trade's record of
  weeks done as planned, late deliveries and days lost, sets it against the contract's day, and leads with the
  one thing that would bring it back.
next: The walker's look at a real range, the lead with Call and the Watch chip, once a ZZ Test job being built has four verified weeks. Too early passed on the card and on the measure on 2026-12-10 and 2026-12-11, and so did the guide and finding 1099's two lines. Then Taunya pastes the site's line.
size: L as a train of four (M · M · S · S)
blocker: Nothing. It reads thin until a few GC jobs have finished in the app, and it says so when it does.
---

# A likely finish

Written 2026-12-08, hand-off run 29, from a read of the company's public site against the app. The mock-up is [`mockup.html`](mockup.html) beside this file, and the map by person is [`map.html`](map.html). Every name, place and figure in them is made up.

## Left to do

- **The site's line, pasted by the person.** The words are under *The site's line* below. Nothing of the site is built here.
- **The look at a range.** *Too early* passed on two ZZ Test GC projects being built, on the card and on the Schedule window's measure (2026-12-10, and again 2026-12-11). A real range, the lead with **Call** and the **Watch** chip are not seen: no ZZ Test job has four verified weeks, and a week counts only once it is verified and past (*How to verify* below). The card's lines show to a dev alone until #495 opens Building.

## What is built

- **PR 1, the kernel (v2.9685, 2026-12-10).** `likelyFinish` in `src/lib/gc/schedule/likelyFinish.ts`, with 22 tests on the made-up fixture. It answers *too early* under four verified weeks, else the range, the three facts with their days, the lead and the words. The fragment `docs/recent-features/v2.9685.md` has the arithmetic and the builder's picks.
- **PR 2, the record across jobs (v2.9687, 2026-12-10).** `gc_trade_weeks_on_closed_jobs()` answers each company's weeks on closed GC jobs to the GC office team, in counts only. `fetchTradeRecord` reads it, and the kernel joins those weeks to this job's.
- **PR 3, the card (v2.9692, 2026-12-10).** The sentence and the lead with **Call** on How the stage is going (`GcStageHealth`), the chip (`stageHealth`), and *A likely finish* among the Schedule window's measures with the facts one a line. `likelyFinishFor` in `likelyFinishReads.ts` is the one door both screens use. The fragment `docs/recent-features/v2.9692.md` has the reads.
- **PR 4, the guide (v2.9693, 2026-12-10).** The guide `read-a-likely-finish-on-a-gc-job`, and the site's line below as words to paste.
- **Where the daily log's line falls.** In PR 1's weather fact. The kernel reads the log where a job has one, and the schedule's own weather moves where it has none. Nothing in the train waits on #495, and nothing in it opens Building's door.

## The builder's calls, answered 2026-12-10

Seven calls came up reading the code. The person took every pick: *Yes to all picks on 505 and 506*.

1. **Whose weeks, and from where.** By company, over closed GC jobs. Our own crew's weeks count as our own crew's.
2. **Who may read them.** The GC office team alone, through one function that answers counts only.
3. **The board's row.** It has no chip today, only a ring. The range moves the opened card's chip, and nothing is added to the row.
4. **My finish date.** It is kept by Job Mode job, and a GC project has no one job. The card reads the newest saying across the jobs of the project's own-crew trades. A project with no linked job shows no such fact.
5. **One range for everyone, before #495.** A dev alone reads the daily log today. Until #495 opens it, the card reads weather from the schedule's own weather moves for everyone, the dev too.
6. **Call.** The lead's **Call** is the call list's own. Our own crew is named with no **Call**.
7. **The site's line.** The site's source is not in this repo. PR 4 ships the guide, and the line goes here as words to paste.

## The site's line

The site's source is not in this repo, so the line is here as words to paste (the builder's call 7). The site's word stays only if its line names a range read from the record. This one does:

> **Predictive delay analysis.** Every job gets a likely finish: a range read from each trade's record of weeks done as planned, late deliveries and days lost to weather, set against the contract's day.

A shorter one, for a list of features:

> A likely finish for every job, read from each trade's record and set against the contract's day.

Neither line promises a model or a probability. The app does arithmetic over its own record, and the lines say that.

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
| 42 | *Predictive delay analysis* | Partly. The projected finish against the contract, spare days, late notices, a what-if copy, On track, Watch or Behind. All read today's schedule. Nothing reads the record. |

## What is there today

- A GC project's card says *Finishes Mar 14, three days ahead of the contract's day*, with On track, Watch or Behind.
- That is one day, read as certain. It moves only after a bar is late.
- The schedule already measures what a range needs (`src/lib/gc/schedule/schedule.ts`, `scheduleMeasures`): work against plan, the critical path, the milestone hit rate, the look-ahead and its reliability, the projected finish, and the contract's day.
- It also keeps each wait's days late (`waits.ts`), days lost (`daysLost.ts`), late notices (`lateNotices.ts`) and the finish's outlook (`finishOutlook.ts`).
- The app knows which trades keep their dates. The finish does not use it.

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **A range, set against the contract's day in the same sentence.** *As drawn, the plan finishes Mar 14. More likely Mar 18 to Mar 27, past the contract's Mar 17.* The contract's day is the day that costs money.
2. **It leads with what would bring it back,** and the call that does it: the trade on the critical path with the weakest record, and **Call**. A forecast with nothing to press is a worry, not a tool.
3. **What it read, as three facts,** each with the days it adds: a trade's weeks done as planned, a delivery expected after it is needed, days lost to weather so far.
4. **Too early is a state.** *Too early for a likely finish. It needs 4 verified weeks, and this job has 1.*
5. **It is arithmetic over the app's own record, and it says so.** No model, and no number it cannot show its reading for.
6. **A person's own word is one of the facts.** The superintendent's **My finish date** (punch list #396, built) is read as a fact with its day, beside the three the schedule gives.
7. **The trade it names is the office's to read.** The line that names the trade with the weakest record is on no portal.

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **How much must it have read before it shows?** Answer: four verified weeks on this job.
2. **Does the customer see the range?** Answer: no. The Friday report keeps the drawn day until the office changes it.
3. **Does the range move the chip?** Answer: yes. A range past the contract's day reads Watch.
4. **Does a superintendent read the range?** Answer: not yet. They read the Job pace card, and their own word joins this reading as a fact.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing gave a range and three reasons, and stopped. A forecast with nothing to press is a worry, not a tool.
- Now the card leads with what would bring the finish back and the call that does it.
- The range is now read against the contract's day in the same sentence.
- Added the job that is too young, so the owner sees what the card says when it has not read enough.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

The range sits beside the day it argues with, on the project's card and in the schedule's own measures. The trade it names is read by the office alone.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| The office and estimators | GC projects, the project's card (`/gc`) | One sentence under the drawn day, then the one call that would change it. | **Call** |
| The same people | The Schedule window, its measures (`/gc, Schedule`) | The reading is shown as facts with their days, among the measures that exist. | none |
| The same people | The board's row (`/gc`) | The chip reads the range. | none |
| The owner | The Dashboard, My numbers (`/dashboard`) | Card 506's tile is the door for whoever watches several jobs. | none |

**The new presses, and where each lives.**

- **Call**: the project's card, beside what would bring the finish back. For the office and estimators.

**Who does not meet it.**

- The customer. The Friday report keeps the drawn day until the office changes it.
- A trade partner. A trade never reads that its record is the weakest. That line is the office's.
- A superintendent. They read the Job pace card, which is hours. Their word joins this reading as a fact.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- The app already keeps a person's own word on the finish, **My finish date** (punch list #396). The reading now uses it as one of its facts.
- The map found four finishes on one job: the drawn day, the pace's day, the superintendent's word and this range. The card now says each by name, in one place.
- The trade with the weakest record is named to the office alone. It is on no portal.

## Where it plugs in

**Exists.** The measures above, all pure kernels in `src/lib/gc/schedule/`. The what-if copy (`whatIf.ts`). The call list (`callList.ts`). The project's card and its chip.

**New.** One kernel, `likelyFinish`: the measures in, and out the range, the three facts with their days, the one thing that would bring it back, or *too early*. A read of each trade's record across finished jobs. The lines on the card.

**What it must not do.** Move the customer's day, or the baseline. Both stay a person's act.

## The plan

1. **The kernel, on one job's own record** (M). The range from this job's reliability, late waits and days lost, the *too early* state, and what would bring it back. Unit tests on made-up schedules.
2. **The record across jobs** (M). A trade's weeks done as planned on finished jobs, read into the kernel. One read function, by migration.
3. **The card** (S). The sentence, the lead, the three facts, the chip.
4. **The guide, and the site's line** (S). The site's word stays only if the line names a range read from the record.

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On two ZZ Test GC projects, one with six verified weeks and one with one:

1. The first card reads a range and sets it against the contract's day. Its three facts' days add up to the range.
2. Verify one more good week for the weakest trade. The range narrows.
3. The second card reads *Too early*, with its count of weeks.
4. Open the first project's Friday report. It carries the drawn day, not the range.

## What it rests on

It reads from daily logs once #495 opens them. #506 draws *A likely finish, my jobs* from it.
