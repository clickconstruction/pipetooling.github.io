---
name: "A job's notes as the team's thread"
number: 498
group: gated
status: asked 2026-12-08 · a mock-up and its second pass the same day · nothing built
summary: >
  The site promises instant messaging with team categorization. Today a job note reaches a teammate only when it
  tags them, and the rest of the crew on that job never sees it. This card gives a note an audience, the job or
  the office, shows a crew only notes written to the job after it ships, and adds a Team list in Messages that
  sorts every job a person is on.
next: The owner's four picks, then PR 1, the audience on a note and who may read it.
ask: owner · decide · A note is written to the job or to the office, and a crew sees no note written before this ships. Is that the rule?
size: L as a train of five (S · M · M · S · S)
blocker: The four calls. PR 1 owes one migration push that changes who may read a job's notes.
---

# A job's notes as the team's thread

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
| 21 | *Instant messaging with team categorization* | Partly. Messages reaches customers, subs and trades. Teammates talk through job notes, task notes and away notes. There is no team thread per job. |

## What is there today

- A job's Activity tab holds its notes. A note can tag a teammate, who is then told (punch list #363, built). A task's note can tag too (#375, built).
- A note that tags nobody reaches nobody. It waits for someone to open that job.
- Messages has tabs for customers, subs and trades, and My email. It has none for the team.
- There is no one place to read every job a person is on.
- Years of office notes were written as private to the office.

## The decision

Drawn to these picks. None is the owner's yet.

1. **Job notes become the thread.** Nothing is written twice, and there is no second kind of thread to build or to explain.
2. **A note says who it is for: the job, or the office.** A note from the field goes to the job unless changed. A note from the office goes to the office unless changed.
3. **Nothing written before this ships is ever shown to a crew.** Every old note stays with the office.
4. **A note to the job is told to the people on it this week**, and reads *told 5 on this job · seen by 3*. A tag still asks one person to answer.
5. **Messages gets a Team tab**: **My jobs**, **By crew**, **Every job**, and a job can be made **quiet**. *By crew* only groups the job threads.

## The calls

Each has a pick the mock-up is drawn to. The owner answers them before a build starts.

1. **A new thread, or job notes become it?** Pick: job notes become it. Nothing is written twice.
2. **Who does a new note go to when nobody picks?** Pick: the job for a note from the field, the office for a note from the office.
3. **What does a crew see of old notes?** Pick: nothing written before the day this ships.
4. **Does a note to the job push?** Pick: yes, to people on the job this week. Others see a count.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing sent every note to everyone on the job. Its own example was a note about a customer's check, which would have gone to the crew's phones.
- Now a note says who it is for: the job, or the office. The office's default is the office.
- Added the rule that nothing written before it ships is ever shown to a crew.
- The first drawing gave a crew a thread with no job, which is a second kind of thread. Now **By crew** only groups the job threads, and a person can quiet one.

## Where it plugs in

**Exists.** Job notes and their tags (#363, #375). Messages and its tabs. The push for a note's tag (`notify-note-tag`).

**New.** An audience on a job note, *the job* or *the office*, with every row that exists today set to *the office*. The rule on the database that lets a person on the job's team read that job's notes to the job, and nothing else. The composer's two presses. The Team tab. The *told and seen* line, which is #494's receipt.

**This is the card to read slowly.** It widens who can read a job's notes, and the notes hold money and customers' affairs. The fence is the default: old notes and office notes stay where they are, and only a note a person sends to the job crosses.

## The plan

1. **The audience** (S). One migration: the column, every row that exists set to the office, and the read rule. Read back with `view_as` as a field person before anything draws.
2. **The composer** (M). **To the job · 5** and **To the office**, the default by who is writing, the chip on each note.
3. **Messages → Team** (M). The list by job, the three sorts, **quiet**.
4. **Told and seen** (S). The push to the job's people this week, and the count, over #494's sender and receipt.
5. **The guide, and the site's line back** (S).

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## How to verify

On a ZZ Test job with one office person and two field people, one of them off the job:

1. As the office, write a note and send it as it defaults. Neither field person can read it.
2. As the office, write one **To the job**. The field person on the job gets a push and reads it. The other does not see the job at all.
3. As the field person, open a note written last month. It is not there.
4. Open Messages → Team as the field person. The job is listed with its newest line. Make it quiet, and the next note does not push.

## What it rests on

#494, for the job's people and the receipt. PRs 1 to 3 can be built before it.
