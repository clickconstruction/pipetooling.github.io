---
name: "A job's notes as the team's thread"
number: 498
group: ready
status: asked 2026-12-08 · a mock-up and its second pass the same day · the third pass corrected it, since a crew already reads its job's notes · mapped by person and read a third time on 2026-12-08 · the owner took every pick the same day · PR 2, My jobs on the phone’s Inbox, built 2026-12-10 (v2.9702), live 2026-12-11, its look passed the same day and met finding 1103, mended the same day (v2.9716), the mend's look passed and met finding 1105, the job window's *Someone*, mended the same day (v2.9719), that look passed · PR 3, the Job threads tab in Messages, built 2026-12-11 (v2.9709), its look passed the same day on one seat, and the counts passed their look on 2026-12-13 but for a quiet job moving to the end · count refresh correction (v2.9815) on codex/04b-498-job-threads
summary: >
  The site promises instant messaging with team categorization. A crew on a job already reads and writes that
  job's notes, on the Job Mode card and in the job's window. But a note reaches a person only when it tags them,
  and nobody has one place to read every job they are on. This card adds a switch on the note box, Tell the job,
  a My jobs section on the phone's Inbox, and a Team tab in Messages. It changes nothing about who may read a
  note.
next: The look at the Job threads tab’s counts (v2.9709) passed on 2026-12-13 on steps 2, 3, 4 and 7, and a quiet job moving to the end is not seen, since My jobs held one row. The rest of the tab passed on one seat on 2026-12-11, and so did My jobs on a phone (v2.9702) and the mend of finding 1103 (v2.9716), a helper’s note line naming its writer. The mend of finding 1105 (v2.9719) passed too: as a helper, **Last note** and **Read the notes** name the writer. Then PR 1, Tell the job, which rides on card 494’s sender and owes a deploy of notify-job-change. Then PR 4, the guide and the site’s line back.
size: M as a train of four (S · M · M · S)
blocker: Nothing for PRs 2 and 3. PR 1 rides on card 494's sender and receipt. No migration changes who reads a note.
---

# A job's notes as the team's thread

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
| 21 | *Instant messaging with team categorization* | Partly. Messages reaches customers, subs and trades. Teammates talk through job notes, task notes and away notes. There is no team thread per job. |

## What is there today

- A job's notes are one thread (`jobs_ledger_thread_notes`). The office reads and writes it on the job's Activity tab.
- A helper or a sub on a job's crew reads and posts that job's notes too, and so does one with a schedule block on it this week or last (v2.5526). They read it as **Job updates** on the Job Mode card and as **Notes and reports** in the job's window. The pills show only the kinds of line that seat can read.
- A note can tag a teammate, who is then told (punch list #363, built). A task's note can tag too (#375, built).
- A note that tags nobody reaches nobody. It waits for someone to open that job.
- Messages has tabs for customers, subs and trades, and My email. It has none for the team.
- The phone's Inbox tab holds a person's tasks and their requests to Dispatch. It lists no job.

## The decision

Drawn to these picks. The owner took them all on 2026-12-08, in the words *I like all of your picks, save them*.

1. **Job notes are the thread, as they are.** No second thread, and no change to who may read a note.
2. **Tell the job is a switch on the note box.** On, the job's people are told, by card 494's sender. It starts on for a note from the field and off for a note from the office.
3. **A told note says who has seen it:** *told 5 on this job · seen by 3*. A tag still asks one person to answer.
4. **The phone's Inbox gets My jobs:** every job the person is on, with what is new since they last looked.
5. **Messages gets a Team tab** for the office: **My jobs**, **By crew**, **Every job**, and a job can be made **quiet**. *By crew* only groups the job threads.
6. **A told note is a count unless it tags the reader.** A push is kept for a tag, and for a change to a person's own day (card 494).

## The calls

Each had a pick the mock-up was drawn to. The owner took every pick on 2026-12-08: *I like all of your picks, save them*. Each answer below is that pick.

1. **Does Tell the job start on or off?** Answer: on for a note from the field, off for a note from the office.
2. **Does a told note push, or only count?** Answer: it counts on the Inbox and on the card. A push is for a tag, or for a change to the reader's own day.
3. **Does the office need a note a crew cannot read?** Answer: no new kind now. The pills already keep some kinds of line from a field seat. If an office-only note is wanted, it is one more kind, in its own PR.
4. **Who gets the Team tab?** Answer: the office and estimators, who have Messages. A crew's list is My jobs on the Inbox.

## The build's calls

Raised by the build on 2026-12-10 and sent to the owner with these picks. PR 2 is built on picks A to D. None is answered yet, and each is easy to change after.

- **498-A, where a person's last look at a job is kept.** Pick: on the phone, in the store the Job Mode card's Job updates row already uses, so the Inbox and the card agree and no migration is owed. The other way: a table, so a look follows the person to another device. That is the one migration this card may owe.
- **498-B, which jobs My jobs lists.** Pick: a job the person has a schedule block on from last week's Monday through two weeks ahead, and a job they are on that had a note in the last 14 days.
- **498-C, what a press on a job's row does.** Pick: it opens the job's window and keeps the look.
- **498-D, what counts as new.** Pick: the Job updates row's rule. Another person's note newer than the look, and with no look kept, only a note of today. A clock stamp the app writes counts like any line.
- **498-E, where quiet is kept, and for whom (PR 3).** Pick: per person, on the device, beside the looks, so a quiet job stops counting for the person who made it quiet. The other way: a table, so quiet follows the person or holds for the whole office, which is a migration.
- **498-F, what By crew groups by (PR 3).** The app has no named crews. The first pick was each job's primary. A read of prod on 2026-12-11 changed it: the newest 80 jobs all name one master account, and 2 name an account manager, so that pick would draw one group. Pick: one group for each person on a job, by its crew rows and its schedule blocks in My jobs' span. A job with three people shows under each of the three, and a job with nobody shows under *Nobody on it yet*. The other way: a group for each set of people who work together.
- **498-G, what Every job lists (PR 3).** Pick: every job with a note in the last 14 days, newest note first, 100 rows, with a search by number or name.
- **498-H, My jobs in the Team tab (PR 3).** Pick: the phone's own list and rule, drawn for the office seat.
- **498-I, where the job threads live in Messages (PR 3).** The card put the tab at `/messages?kind=team`, which is already the **Our team** pill. Pick: a tab of the page named **Job threads**, at `?tab=jobs`, and the pill left as it is. Asked on 2026-12-11 whether she takes this pick, Taunya answered: *Yes, all picks*.
- **498-J, the tab bar (PR 3).** The bar was drawn only while a person's My email switch was on. Pick: everyone with Messages sees **Follow up** and **Job threads**, and **My email** stays last, while its switch is on.
- **498-K, a press on a row (PR 3).** Pick: it opens the job's window and keeps the look, in the store the phone uses, so a look on the tab counts on the phone's Inbox too.
- **498-L, the count (PR 3).** Pick: the tab's name wears the number of jobs with something new on My jobs. The Messages count in the app's header does not change.
- **498-M, the search (PR 3).** Pick: one box over whichever list is open, by number, name or address. It reads the rows drawn, so it does not reach past Every job's 100.
- **498-E to 498-H and 498-J to 498-M, answered.** Asked on 2026-12-11 *Do you take my picks on 498-E to 498-H and 498-J to 498-M, so I can arm #11312?*, Taunya answered: *Yes, all picks*.

PR 3 is built on picks E to M (v2.9709). Calls E to H and J to M were sent on 2026-12-11.

A limit PR 2 left: a superintendent, an estimator and a controller cannot read crew rows, so their jobs list by a schedule block alone. Closing it takes a function that answers a person's own jobs, which is a migration.

## The mock-up, and its second pass

[`mockup.html`](mockup.html) draws the screen as it is today beside the screen after, with what is new marked in dashed blue. *Today* is drawn from the app's own guides and code, not from a screenshot.

It was drawn once, then asked *is this the best we can do*, and drawn again. The file beside this card is the second drawing. What the second pass changed:

- The first drawing sent every note to everyone on the job. Its own example was a note about a customer's check, which would have gone to the crew's phones.
- The second gave a note an audience, the job or the office, and hid every note written before it shipped from a crew.
- The third pass, below, found that a crew already reads its job's notes, and took the audience out. The file beside this card is the third drawing.

## The map, by person

[`map.html`](map.html) draws each of these on the screen the app has today. It was drawn on 2026-12-08, after the cards, from the app's guides, its route lists and its access rules.

A crew on a job already reads and writes its notes. What is missing is reach, and one place to read every job a person is on.

| Who | The screen, as the app names it | What is new there | Their press |
|---|---|---|---|
| A helper or a sub on the job | The job's window, the note box (`Note, on the window's bar`) | One switch on the note box that exists. On, the job's people are told. | **Tell the job** |
| The same person | Job Mode, the Inbox tab (`/job-mode/inbox`) | A third section on the Inbox: every job the person is on, with what is new. | none |
| The office | The job's window, Activity (`/jobs?tab=stages`) | The same switch, off unless pressed, and the line that says who has seen it. | **Tell the job** |
| The office | Messages, a Team tab (`/messages?kind=team`) | One tab that sorts the job threads. By crew only groups them. | **Team** |

**The new presses, and where each lives.**

- **Tell the job**: a switch on the note box, on the phone and in the job's window. For anyone who can post the note.
- **Team**: a tab on Messages. For the office.

**Who does not meet it.**

- A person not on the job. They read none of its notes, as today.
- The customer. A job's notes are never the customer's page.

## The third pass

The map was read against the app and against the other fourteen cards, and asked again *is this the best we can do*. What it changed:

- A correction, and the largest of the pass. The card said a crew cannot read a job's notes, and drew a rule that hid every note written before it shipped.
- That was wrong. Since v2.5526 a helper or a sub on a job reads and posts its notes, on the Job Mode card and in the job's window. The rule drawn would have taken that away.
- The fence is dropped. No note changes who may read it. The card is now three small things: **Tell the job**, **My jobs** on the Inbox, and the **Team** tab.
- It is smaller and safer for it: no migration touches who reads a note.

## Where it plugs in

**Exists.** The job's thread and who reads it (`jobs_ledger_thread_notes`, with the crew's read since v2.5526). Tags (#363, #375) and their push (`notify-note-tag`). Job updates on the Job Mode card, the job's window and its note box. The phone's Inbox tab. Messages and its tabs.

**New.** The switch on the note box, in the three places a note is written. The *told and seen* line, which is #494's receipt. **My jobs** on the Inbox. The **Team** tab.

**Nothing on the database changes who reads a note.** The one migration this card may owe keeps which note a person last read on a job, if #494's receipt does not already hold it.

## The plan

1. **Tell the job** (S). The switch on the note box, on the phone and in the job's window, over #494's sender and receipt. The *told and seen* line.
2. **My jobs** (M). The section on the phone's Inbox, with what is new by job. Built as v2.9702 (`docs/recent-features/v2.9702.md`): the look is kept on the phone, in the store the Job updates row already uses, so this PR owed no migration.
3. **Messages → Team** (M). The list by job, the three sorts, **quiet**. Built as v2.9709 (`docs/recent-features/v2.9709.md`): the tab is named **Job threads** (call 498-I), at `/messages?tab=jobs`, client only.
4. **The guide, and the site's line back** (S).

Every PR that adds a screen ships its guide, its release note and its fragment, by the usual rule.

## Run 35: finding 1103, the helper's line names the writer

Mended 2026-12-11 (v2.9716), client only. A helper cannot read another person's row in `users`, so My jobs' read named no writer for a note the office wrote. The bare writers are now asked of `get_user_display_names`, once, and the line opens on the name.

- Proved through the dev seat as the Sample helper: two of a ZZ Test job's three newest notes came back with no writer, and the names function answered a name for one of them.
- Walked on 2026-12-11: the mend passed on the My jobs row. The job's own window, which the row opens, names the same note's writer *Someone* on a helper's seat. That is finding 1105, mended the same day (v2.9719), client only: the window's own read asks the names function the same way (`nameBareThreadWriters` in `src/lib/jobThreadNoteWriters.ts`), for **Last note**, the notes under **Notes and reports** and the Job Mode card. A pick of the build: the window names the writer in full, as it always has, and My jobs keeps the first name. Its look passed on 2026-12-11: *Someone* is nowhere.

## How to verify

On a ZZ Test job with one office person and two field people, one of them off the job:

1. As the field person on the job, open the job's window. Every note on the job is there, as it is today.
2. Write a note with **Tell the job** on. The other person on the job sees a count on the Inbox, and the note reads *told* and *seen*.
3. As the field person off the job, open the Inbox. The job is not listed.
4. As the office, open Messages → Job threads. The job is listed with its newest line. Make it quiet, and the next note does not count.

## What it rests on

#494, for the job's people and the receipt. PRs 2 and 3 can be built before it.
