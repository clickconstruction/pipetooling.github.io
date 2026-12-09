---
name: "A likely finish"
number: 505
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site promises predictive delay analysis. Today the app says when a job finishes if every bar goes as
  drawn. It does not say how likely that is. This card reads a range for the finish from each trade's record of
  weeks done as planned, late deliveries and days lost, sets it against the contract's day, and leads with the
  one thing that would bring it back.
next: The owner's three picks, then PR 1, the kernel over one job's own record.
ask: owner · decide · The likely finish stays off the customer's Friday report until the office changes the day. Is that right?
size: L as a train of four (M · M · S · S)
blocker: The three calls. It reads thin until a few GC jobs have finished in the app, and it says so when it does.
---

# A likely finish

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
| 42 | *Predictive delay analysis* | Partly. The projected finish against the contract, spare days, late notices, a what-if copy, On track, Watch or Behind. All read today's schedule. Nothing reads the record. |

## What is there today

- A GC project's card says *Finishes Mar 14, three days ahead of the contract's day*, with On track, Watch or Behind.
- That is one day, read as certain. It moves only after a bar is late.
- The schedule already measures what a range needs (`src/lib/gc/schedule/schedule.ts`, `scheduleMeasures`): work against plan, the critical path, the milestone hit rate, the look-ahead and its reliability, the projected finish, and the contract's day.
- It also keeps each wait's days late (`waits.ts`), days lost (`daysLost.ts`), late notices (`lateNotices.ts`) and the finish's outlook (`finishOutlook.ts`).
- The app knows which trades keep their dates. The finish does not use it.

## The decision

Drawn to these picks. None is the owner's yet.

1. **A range, set against the contract's day in the same sentence.** *As drawn it finishes Mar 14. More likely Mar 18 to Mar 27, past the contract's Mar 17.* The contract's day is the day that costs money.
2. **It leads with what would bring it back,** and the call that does it: the trade on the critical path with the weakest record, and **Call**. A forecast with nothing to press is a worry, not a tool.
3. **What it read, as three facts,** each with the days it adds: a trade's weeks done as planned, a delivery expected after it is needed, days lost to weather so far.
4. **Too early is a state.** *Too early for a likely finish. It needs 4 verified weeks, and this job has 1.*
5. **It is arithmetic over the app's own record, and it says so.** No model, and no number it cannot show its reading for.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **How much must it have read before it shows?** Pick: four verified weeks on this job.
2. **Does the customer see the range?** Pick: no. The Friday report keeps the drawn day until the office changes it.
3. **Does the range move the chip?** Pick: yes. A range past the contract's day reads Watch.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing gave a range and three reasons, and stopped. A forecast with nothing to press is a worry, not a tool.
- Now the card leads with what would bring the finish back and the call that does it.
- The range is now read against the contract's day in the same sentence.
- Added the job that is too young, so the owner sees what the card says when it has not read enough.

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
