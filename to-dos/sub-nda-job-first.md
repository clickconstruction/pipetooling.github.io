---
name: "Sub NDA, job first: the builder opens on the job, a GC's levels wait on our review, and Needs you says who approves"
number: 456
group: gated
status: asked 2026-11-30 (UTC), in run 13 · read in the code the same day · drawn, rendered and shown the same day, and the person said *I really like this* · the GC's review and Needs you by role were added at their word the same day · saved as a card at their word, *We will need to make a card for this. We're not going to finish in time* · nothing is built
summary: >
  Documents → Document builder → Sub NDA opens on the builder's own words: the map, the walk and
  Publish. It asks for no job, makes no paper and asks nobody to sign. The road that does make a job's
  paper is on the job's own Documents tab, and nothing joins the two. This card turns the screen round:
  pick the job first, set the levels yourself or ask the GC, review the paper, then require it on the
  job. When a GC sets the levels, they wait on the job's line and on Needs you, where a dev and the
  controller approve and an assistant and a Leader review. The builder's standard words move behind
  one quiet press.
next: Put the seven calls under *Calls, each with a pick* to the owner. Then build step 1 of *The plan*, which is a reorder and client only.
size: L as six steps (S · S · M · M · S with a migration · L with a migration), each alone
blocker: the seven calls; step 1 can be built on call 1 alone
opinion: build steps 1 and 2 first — they fix the confusion with a reorder of what exists, and neither owes a migration
---

# Sub NDA, job first (#456)

The mock-up page is `sub-nda-job-first-mockup.html`, beside this card. Every name on it is made up, and no clause wording goes in the repo.

## The ask, in the person's words

2026-11-30 (UTC), looking at Documents → Document builder → **Sub NDA** as a dev:

> Document builder sub NDA is confusing because I can't follow what I should do first. As a user, my first impression is that I should Identify the job, and then go through the process for the G C or offer it to the G C and then review the final and make any specific changes, being able to edit specific words. Do you think my theory is logical and if it's not let's change it and then if it is logical, help me reorient this part of the app to support it.

After the drawing: *I really like this. Do we have a home for when the G C sets the levels and then we have to review it?* Then: *when a GC is waiting on us, it needs to show up on the Needs You section for devs and controllers to approve and assistants and leaders to review.*

## The short answer

The order is the right one, and most of it is built. It is built on a job's own Documents tab, not on the screen that was opened.

## What was found

Read in the code on `main` on 2026-11-30. Check each again on the day.

**The screen that was opened** (`src/components/documents/DocumentsBuilderTab.tsx`, `src/components/documentBuilder/WalkedBuilder.tsx`, cards #404 and #416):

1. The tab lists the builders. **Open** on Sub NDA takes the tab's whole body.
2. It opens on **Edit**. On the left the map, the pages changed since the published revision, and **Publish**. On the right *What a GC sees*, the walk of eleven steps. Every piece of words there is a field, and a press on one changes the draft for everyone.
3. **Share** holds the builder's link (`/d/<code>`, look only), the send to GCs, and whether a GC may send their picks back.
4. A GC's picks land in a list on Share. They set nothing.
5. The review's last press requires nothing of anyone. Nobody is asked to sign, and no clause wording is on the page.

So it ends in a published set of standard words and a list of what GCs picked. It ends in no paper. The job named in its header is a typed field of the draft, not a job that was picked.

**Where a job's paper is made** (card #389, `src/components/jobs/JobPaperSettingsWindow.tsx`, `src/components/jobs/JobDocumentsRequiredPapers.tsx`): on the job's Documents tab, under its required papers. A Contract library paper that is built from settings opens the office's settings page on the job. The first time it is the same walk, fed from the library entry's settings list, and its review's press requires the paper. After that it is one page of sliders, the basis and the blanks. The people brought onto the job sign before the job opens for them. The GC's page shows the levels in plain words.

**The two stores are not joined.** The builder's standard words are `document_builders`. A job's walk reads the Contract library entry's settings list. Card #389 says *Nothing joins them yet*. A word changed on the builder reaches no job's paper.

**Where a GC's levels wait today.** Two half-homes, and neither is *the GC set the levels first and the paper waits on our review*:

| | A stricter proposal on a paper the office already set (#389, step 6) | A GC's picks from the builder (#404, step 10) |
|---|---|---|
| Needs you | an amber line, *Papers before a job opens* (`job-paper-proposals` in `src/lib/dashboardNeedsYou.ts`) | a blue line for a dev, *A GC sent their picks* (`gc-picks-unread`) |
| Its press | opens the job, where `JobPaperProposalCard` takes it or declines | opens the builder's Share side |
| What it sets | the job's paper, once taken | nothing |
| Who may answer | the office's four roles (`is_office_staff()` in `20261125023655_job_paper_gc_proposals.sql`) | nobody answers |

## The design

**Four steps, in the order the work goes.** They stand where the builder's editor opens today.

1. **Which job?** A list of jobs, each line saying how far its paper has come: *Not started*, *Asked the GC*, **The GC's levels wait on you** in amber, *Levels set*, *Required* with how many signed. What waits on the reader is first.
2. **Who sets the levels?** *Set them myself* walks the steps as the GC would. *Ask the GC* sends them the walk for that job, and their picks come back to it.
3. **Review the paper.** Each topic's level and each blank is a value changed where it sits. When the GC went first, a column *The GC picked* stands beside *On the paper*, a changed level is marked, and a count says how many differ. The presses are **Keep these levels** and **Decline their levels**. **Read the paper** shows the words, and **Keep these words as a paper** (card #451) makes a one-off.
4. **Require it on the job.** Who signs before the job opens for them, how many have, and what the GC sees.

**The builder's standard words** move behind one quiet press at the foot, **Change the builder's standard words**. It opens today's screen as it is.

**Needs you, by role.**

| Reader | The line | Its press | On step 3 |
|---|---|---|---|
| A dev, the controller | amber, *A GC's levels wait on your approval* | **Review and approve** | levels changed where they sit, **Keep these levels**, **Decline their levels** |
| An assistant, a Leader | blue, *A GC's levels are in for review*, and it says a dev or the controller approves | **Read their levels** | the same levels in bold, who it waits on and since when, and no press they cannot use |

The line leaves Needs you for all four when the levels are kept or declined.

**This narrows a right.** Today an assistant and a Leader may take or decline a GC's stricter proposal. Under this design they read it. The database's rule changes with the screen, so the press is not merely hidden.

## What exists, and what is new

| Step | Exists today | New |
|---|---|---|
| 1. Which job? | a job's Documents tab lists and adds its required papers | the list of jobs on the builder's screen, with each job's standing |
| 2. Who sets the levels? | the walk on a job; the send to a GC; a GC's picks coming back | a GC's picks tied to one job, and the job's walk started from them |
| 3. Review the paper | the review, the one page of sliders and blanks, the kept paper | the column of the GC's picks; call 2 on a clause's words |
| 4. Require it | all of it | nothing |
| Needs you, by role | one amber line for the office's four roles, all four answer; a blue line for a dev | two wordings by role; the approve presses for a dev and the controller alone, in the app and the database |
| Standard words | today's whole screen | only its place |

## The plan

Smallest first. Each step is its own PR, cut from fresh `main`. None is started.

1. **Open on the job, not the words** (S, client only). The Sub NDA opens on step 1. Picking a job opens that job's existing settings window. Today's editor moves behind **Change the builder's standard words**, and the address keeps it (`?tab=builder&builder=sub-nda`, with a key for the standard words). It touches `DocumentsBuilderTab.tsx` and mounts `JobPaperSettingsWindow`.
2. **Each job's line says how far its paper has come** (S, client only), from rows the job road keeps.
3. **Ask the GC from step 2, and step 3 opens on their picks** (M). A GC's picks are tied to one job. Whether that is client only was not checked: today the picks belong to the builder.
4. **The standing and the review** (M). *The GC's levels wait on you* on the job's line, the column of their picks, **Keep these levels**, **Decline their levels**.
5. **Needs you by role** (S, with one migration). Two wordings of the line. The answer function admits a dev and the controller, where it admits the office's four today. `docs/ACCESS_CONTROL.md` changes with it.
6. **One set of standard words** (L, likely a migration, not sized). The builder's published words feed a job's walk, so a change on the builder reaches a job's paper. Until then the standard words screen says they do not reach a job's paper yet.

Each step ships its help guide's change, its release note and its fragment. The guide for the builder is rewritten at step 1, since its first press changes.

## Calls, each with a pick

None is answered. The picks are the drawing's.

1. **Does the Sub NDA open on the job?** Pick: yes, with the standard words behind one quiet press.
2. **May a clause's words change for one job?** Pick: no. The levels and the blanks change for a job. A clause's wording changes in the Contract library for every job, so an attorney reads it once. A one-off uses **Keep these words as a paper**.
3. **Do a GC's picks set the levels?** Pick: they fill the walk, and a dev or the controller presses the last press.
4. **Which jobs does step 1 list?** Pick: jobs that have a GC, newest first, with a box to find any other.
5. **Is the join of the two stores worth its migration now?** Pick: not yet. Build steps 1 and 2 first.
6. **What does review mean for an assistant and a Leader?** Pick: they read the levels and see who approves. The other answer adds a note they can leave for the approver.
7. **Does the split of approve and review cover setting the levels yourself?** Pick: not yet. It covers a GC's levels alone.

## How to verify

On ZZ Test rows, with a ZZ Test GC whose page is on and a ZZ Test paper built from settings in the Contract library.

- **Step 1:** as a dev, Documents → Document builder → Sub NDA opens on **Which job?**. Picking the test job opens its settings window. **Change the builder's standard words** opens the map and the walk as they are today, and a reload lands on the same screen.
- **Steps 3 and 4:** ask the test GC, send picks from the GC's page, and the job's line reads *The GC's levels wait on you*. Step 3 shows their picks beside the paper's. Change one level, and the count reads one. **Keep these levels** sets them and clears the line.
- **Step 5:** sign in as each of the four roles. A dev and the controller read the amber line and have the two presses. An assistant and a Leader read the blue line and have neither, and a call of the answer function as either is refused with its reason.
- At 390 px every press stands 44 px, and nothing scrolls sideways.

## How the mock-up is made

`sub-nda-job-first-mockup.html` is one page on the app's own tokens, with a switch between a desk and a phone. It was rendered at 1280 px and 390 px, light and dark, and looked at before it was shown. Its map is drawn as bars and holds none of the builder's words.

## Where it stands

Nothing is built. The drawing and this card are all there is.
