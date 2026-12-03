---
name: "Sub NDA, job first: the builder opens on the job, a GC's levels wait on our review, and Needs you says who approves"
number: 456
group: ready
status: asked 2026-11-30 (UTC), in run 13 · read in the code the same day · drawn, rendered and shown the same day, and the person said *I really like this* · the GC's review and Needs you by role were added at their word the same day · saved as a card at their word, *We will need to make a card for this. We're not going to finish in time* · 2026-11-30 the owner answered fifteen calls in the thread, and **Approve on their word** was drawn and added at their word · steps 1 and 2 are built (v2.9039, v2.9045): the Sub NDA opens on **Which job?**, and each job's line leads with its address and says how far its paper has come
summary: >
  Documents → Document builder → Sub NDA opens on the builder's own words: the map, the walk and
  Publish. It asks for no job, makes no paper and asks nobody to sign. The road that does make a job's
  paper is on the job's own Documents tab, and nothing joins the two. This card turns the screen round:
  pick the job first, set the levels yourself or ask the GC, review the paper, then require it on the
  job. When a GC sets the levels, they wait on the job's line and on Needs you, where a dev and the
  controller approve and an assistant and a Leader review, or approve on a dev's or the controller's
  word. Any words on one job's paper can be changed for that job. Every paper for one address can be found
  by that address. The builder's standard words move behind one quiet press.
next: The owner's look at **Which job?** as it now opens a job's site (v2.9057), then card #457's mock-up, which may move this door to a pill of its own on Documents → Signatures. Steps 3 to 7 stay stopped by card #457's answer *Replace it*. Step 8 goes on.
size: L as eight steps (S · S · M · M · M with a migration · L, not sized · L with a migration · M to L, not sized), each alone
blocker: card #457. Steps 3 to 7 are stopped by its first call, answered *Replace it* on 2026-11-30.
opinion: build steps 1 and 2 first — they fix the confusion with a reorder of what exists, and neither owes a migration
---

# Sub NDA, job first (#456)

The mock-up page is `sub-nda-job-first-mockup.html`, beside this card. Every name on it is made up, and no clause wording goes in the repo.

**Read before building steps 3 to 7:** [card #457](secrecy-three-papers.md) asks the owner whether they are still wanted, now that the company's secrecy papers are three fixed papers with blanks. Asked 2026-11-30 and not answered.

## The ask, in the person's words

2026-11-30 (UTC), looking at Documents → Document builder → **Sub NDA** as a dev:

> Document builder sub NDA is confusing because I can't follow what I should do first. As a user, my first impression is that I should Identify the job, and then go through the process for the G C or offer it to the G C and then review the final and make any specific changes, being able to edit specific words. Do you think my theory is logical and if it's not let's change it and then if it is logical, help me reorient this part of the app to support it.

After the drawing: *I really like this. Do we have a home for when the G C sets the levels and then we have to review it?* Then: *when a GC is waiting on us, it needs to show up on the Needs You section for devs and controllers to approve and assistants and leaders to review.* Then, last: *I realize that we need to make it super easy for all the documents For a certain address to be found reasonably quickly, there should be a way to sort by address for documents because addresses are where jobs happen.* Before that: *I think we need a tool to allow for an assistant or a leader to mark something as approved claiming that the controller or the dev said it was approved And they were standing near them. How could I offer this? Maybe it's just a button?*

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
| Who reads it | the office's four roles | a dev alone (`document_builder_picks`' row security) |
| Its job | the job's own paper | the send it hangs off, which keeps `about_job_id`, or null for all of that GC's jobs (`document_builder_sends`, `20261120034225_document_builder_sheets.sql`) |

So a GC's picks already reach a job, through the send, when the send named one. What they lack is a reader beyond a dev, and a way onto the job's paper.

## The design

**Four steps, in the order the work goes.** They stand where the builder's editor opens today.

1. **Which job?** A list of jobs, each line saying how far its paper has come: *Not started*, *Asked the GC*, **The GC's levels wait on you** in amber, *Levels set*, *Required* with how many signed. What waits on the reader is first.
2. **Who sets the levels?** *Set them myself* walks the steps as the GC would. *Ask the GC* sends them the walk for that job, and their picks come back to it.
3. **Review the paper.** Each topic's level and each blank is a value changed where it sits. When the GC went first, a column *The GC picked* stands beside *On the paper*, a changed level is marked, and a count says how many differ. The presses are **Keep these levels** and **Decline their levels**. **Read the paper** shows the words, and any of them can be pressed and changed for that job (the owner's answer). **Keep these words as a paper** (card #451) still makes a one-off for a site.
4. **Require it on the job.** Who signs before the job opens for them, how many have, and what the GC sees.

**The builder's standard words** move behind one quiet press at the foot, **Change the builder's standard words**. It opens today's screen as it is.

**Needs you, by role.**

| Reader | The line | Its press | On step 3 |
|---|---|---|---|
| A dev, the controller | amber, *A GC's levels wait on your approval* | **Review and approve** | levels changed where they sit, **Keep these levels**, **Decline their levels** |
| An assistant, a Leader | blue, *A GC's levels are in for review*, and it says a dev or the controller approves | **Read their levels** | the same levels in bold, who it waits on and since when, and no press they cannot use |

The line leaves Needs you for all four when the levels are kept or declined.

**A stricter proposal stays as today** (the owner's answer). The split covers a GC's first levels. A stricter proposal on a paper already set is still taken or declined by all four office roles, so no right is narrowed and the answer function keeps its rule.

**Approve on their word.** For when a dev or the controller is standing there and says yes. It records a claim, never an approval of the presser's own.

1. On step 3 an assistant or a Leader has one quiet press, **Approve on their word**.
2. It asks *On whose word*, a value changed where it sits. Only a dev or the controller can be named, never the person pressing, and never a training account. The main press then reads **Keep these levels on [name]'s word**.
3. It takes effect at once. The paper's record says *Approved on [name]'s word*, who entered it, and the date and time. It never reads as if the named person pressed it.
4. The named person reads a line on Needs you, *[Who] approved a GC's levels on your word*, with **That's right** and **I did not say that**. The second puts the levels back to waiting and tells the one who entered it. It is offered until the paper is required on the job.

**By address.** A job happens at an address, so the address is the surest way back to its papers (the owner, 2026-11-30).

- Step 1's lines lead with the job's address, and its box finds a job by it.
- On Documents, one pick of an address gathers every paper filed there: the job, its bids and estimates, its signed and waiting papers, its supply invoices, its photos and painted maps. A line that waits on the reader says so in amber.
- Any list on the page can be sorted by address. With no pick it is grouped under each address, and papers with no address are listed last and say so, so nothing drops out of the list.
- Two spellings of one place read as one address, by the answer the app already keeps (`src/lib/addresses/`).

Today only Documents → Agreements has this, as **Find by site…** (`DocumentsAgreementsTab.tsx`, `agreementsLedger.ts`): it narrows by `site_address_key`, which is on `agreements_on_file` and `person_contract_documents` and on no other list. The estimates, bids, jobs and supply invoices lists carry their own address words and no shared key.

## What exists, and what is new

| Step | Exists today | New |
|---|---|---|
| 1. Which job? | a job's Documents tab lists and adds its required papers | the list of jobs on the builder's screen, with each job's standing |
| 2. Who sets the levels? | the walk on a job; the send to a GC; a GC's picks coming back | a GC's picks tied to one job, and the job's walk started from them |
| 3. Review the paper | the review, the one page of sliders and blanks, the kept paper | the column of the GC's picks; pressing any words to change them for one job |
| 4. Require it | all of it | nothing |
| Needs you, by role | one amber line for the office's four roles on a stricter proposal; a blue line for a dev when picks come in | for a GC's first levels, two wordings by role, and the approve presses for a dev and the controller |
| By address | **Find by site…** on Documents → Agreements | the address on step 1's lines and in its box; the same find, and a sort by address, on the other lists |
| On their word | nothing | the press, the pick of whose word, the record of who entered it, the named person's line and its two answers |
| Standard words | today's whole screen | only its place |

## The plan

Smallest first. Each step is its own PR, cut from fresh `main`. Steps 1 and 2 are built (v2.9039, v2.9045).

1. **Open on the job, not the words** (S, client only). **Built, v2.9039.** The Sub NDA opens on step 1. Picking a job opens that job's existing settings window. Today's editor moves behind **Change the builder's standard words**, and the address keeps it (`?tab=builder&builder=sub-nda`, with a key for the standard words). It touches `DocumentsBuilderTab.tsx` and mounts `JobPaperSettingsWindow`. The standard words screen says its words do not reach a job's paper yet.
2. **Each job's line says how far its paper has come** (S, client only). **Built, v2.9045.** From rows the job road keeps. The line leads with the job's address, and the box finds a job by its address. The list is jobs with a GC, newest first, with a box to find any other.
3. **Ask the GC from step 2** (M, client only for a dev). The send that exists, made for the picked job, so its row keeps `about_job_id`. The job's line then reads *Asked the GC*.
4. **The standing and the review** (M). **The ground is built, v2.9046: the migration, its bed and the match's kernels. No screen yet.** *The GC's levels wait on you* on the job's line, step 3 opened on their picks with the column beside the paper's, **Keep these levels**, **Decline their levels**. Read first how a GC's picks, made on the builder's published words, map onto the job's settings list: the two stores are not joined, so the topics must be matched by key and a topic one side lacks must be said. A keep and a decline have a home of their own: `job_paper_level_answers`, one row an answer, since a keep is not a require and an undone answer must stay on the record (`docs/migrations/20261130072500_job_paper_level_answers.md`). A GC's picks keep the job they were made for on their own row, since a GC holds one live send of a builder and asking them about another job re-points it. A send that names no job waits on no job. Prod holds no Contract library paper built from settings (read 2026-11-30), so the review is walked on a ZZ Test paper whose keys are the builder's.
5. **Needs you by role, the screen for the office, and Approve on their word** (M, with one migration). The record of an approval on someone's word shows on the paper, on its line in Documents → Agreements and on the job's Activity. Two wordings of the line for a GC's first levels. The screen opens to the controller, an assistant and a Leader. The migration lets those three read a GC's picks, and keeps whose word an approval was, who entered it, and the named person's answer. `docs/ACCESS_CONTROL.md` changes with it. The Document builder tab's other builders stay a dev's.
6. **Words changed for one job** (L, not sized). Any words on a job's paper can be pressed and changed for that job. A job's paper is put together from the library's clauses today (`src/lib/contracts/assemble.ts`), so changed words need a home on the job's paper, and a signed copy must keep the words it was signed with. A change after someone signed makes a new version, and the person who made it picks who signs it: everyone again, or only new signers. Every prompt that asks whether an attorney read the words is off this road since v2.9041, built first and alone: the Sub NDA's send asks for no tick, a job's settings page has no amber warning, a built paper's row in a job's list says its revision alone, and the review of a job's walk does not call its words placeholders for an attorney to set. The builder's header mark had gone in v2.9038 and the database's refusal in v2.8844. The rest of this step is not built.
7. **One set of standard words** (L, likely a migration, not sized). The builder's published words feed a job's walk, so a change on the builder reaches a job's paper.
8. **By address, across Documents** (M to L, not sized). One pick of an address gathers every paper filed there, and any list sorts by address. Build on Agreements' **Find by site…**. Read first how each of the four ledgers and the photos keep an address, and whether one shared key can be worked out for them in the client or owes a column. It can be built before steps 3 to 7: it stands on none of them. **Built (2026-11-30, v2.9043, v2.9047, v2.9050, v2.9052 and v2.9055, five PRs):** the read found that no list owes a column, since the key is worked out in the client (`src/lib/addresses/byAddress.ts`); **Find by address…** on the page gathers every paper at an address (its jobs, bids, estimates, agreements, supply invoices, photos and painted maps), read by the address and not cut by a list's newest 200, with what waits on the reader in amber; every list of papers on the page sorts by address (Jobs, Bids, Estimates, Supply invoices, Agreements, Sent copies, Photos, Painted maps), the rows with no address last. Step 8 is whole once the five are on main.

Each step ships its help guide's change, its release note and its fragment. The guide for the builder is rewritten at step 1, since its first press changes.

## Answered by the owner, 2026-11-30

Asked in the thread as three sheets, each call with a pick. The answers, in the owner's words where they wrote their own:

1. **Does the Sub NDA open on the job?** *Open on the job.*
2. **May a clause's words change for one job?** *Words can change per job but we need to remove a prompt that an attorney has read them Because an attorney is not going to read them all. We're going to do this.* The pick was levels and blanks only, and the owner chose otherwise.
3. **Do a GC's picks set the levels?** *They wait on our approval.*
4. **Which jobs does step 1 list?** *Jobs with a GC.*
5. **When is the join of the two stores built?** *After the reorder.*
6. **What can an assistant or a Leader do with a GC's levels?** *They can read them and they can also say override I was told to approve. And it marks the date and time and that person In our company's internal record somewhere.*
7. **Do they lose take and decline on a stricter proposal?** *No, leave it as today.* The pick was one rule for both, and the owner chose otherwise.
8. **Does the split cover setting a job's levels ourselves?** *Not yet.*
9. **Does an approval on their word take effect at once?** *At once.*
10. **How long can the named person say it was not theirs?** *Until the paper is required.*
11. **When does the screen open to the controller, an assistant and a Leader?** *With Needs you by role.*
12. **What is the press called?** *Approve on their word.*

## Answered by the owner, the last three, 2026-11-30

13. **Where does the record of an approval on someone's word show?** *Paper, Agreements and Activity.* On the paper's own record, on its line in Documents → Agreements, and on the job's Activity.
14. **A word changed on a job's paper after someone signed.** *New version and then the user gets to decide if everyone signs again or only new signers get it.* So a change after a signature makes a new version, and the person who made it picks one of two: everyone signs again, or only people who sign from now on get the new words. Each signed copy keeps the words it was signed with. The pick was that everyone signs again, and the owner chose a choice.
15. **Which prompts about an attorney's read come off?** *Every one on this road.* The builder's header mark, the settings page's warning and the database's refusal. The walk's first step keeps its disclaimer, which says what the paper is and not who read it.

No call is open.

## How to verify

On ZZ Test rows, with a ZZ Test GC whose page is on and a ZZ Test paper built from settings in the Contract library.

- **Step 1:** as a dev, Documents → Document builder → Sub NDA opens on **Which job?**. Picking the test job opens its settings window. **Change the builder's standard words** opens the map and the walk as they are today, and a reload lands on the same screen.
- **Steps 3 and 4:** ask the test GC, send picks from the GC's page, and the job's line reads *The GC's levels wait on you*. Step 3 shows their picks beside the paper's. Change one level, and the count reads one. **Keep these levels** sets them and clears the line.
- **Step 5:** sign in as each of the four roles. A dev and the controller read the amber line and have the two presses. An assistant and a Leader read the blue line and have **Approve on their word**: name the controller, press, and the levels are kept at once, the record says whose word and who entered it, and the controller reads the line with its two answers. **I did not say that** puts the levels back to waiting. A stricter proposal on a set paper is still taken or declined by all four.
- **Step 8:** pick a ZZ Test address on Documents. Every paper filed there shows, under the one address, with two spellings of it read as one. Sort a list by address with no pick, and the papers with no address are last and say so.
- At 390 px every press stands 44 px, and nothing scrolls sideways.

## How the mock-up is made

`sub-nda-job-first-mockup.html` is one page on the app's own tokens, with a switch between a desk and a phone. It was rendered at 1280 px and 390 px, light and dark, and looked at before it was shown. Its map is drawn as bars and holds none of the builder's words.

## Where it stands

**Step 1 is built (v2.9039), and not yet looked at on the live site.** Documents → Document builder → Sub NDA opens on **Which job?**: the jobs that name a GC, newest first, with a box that finds one by its name, number, address or GC. Picking a job opens that job's own settings window, and the address keeps the pick (`&job=<id>`). The old screen is the builder's standard words, behind **Change the builder's standard words** on `&words=standard`, and it says its words do not reach a job's paper yet. A link that names a side alone (`&side=share`) still opens the standard words.

What step 1 found that the card did not say:

- A job's settings window opens for one Contract library entry, and the builder names none. So a pick reads the job first: a paper the job already built from settings opens to be changed, and a job with none opens the one paper the library can build, as the job's own **Build one from settings** does. More than one asks which. A library with none says so, with the door to Settings → Contracts and clauses.
- The builder's header mark came off before this card was built (v2.9038). The send's line *No attorney has read revision N* and its box **Send it anyway** still stand, and are step 6's.
- The list reads the newest 200 jobs that name a GC. A job older than that, or one with no GC, is found by step 2's box.

**Step 2 is built (v2.9045).** Each job's line leads with its address and carries a chip: *Not started*, *Asked the GC* with the day, *Required* with how many signed. The box finds a job by its address, and from two letters it looks through every job, so a job with no GC or an older one can be picked. Looked at on the dev server over live data, at a desk and at 375 px.

What step 2 found:

- **On prod the Contract library holds no paper built from settings** (read 2026-11-30: no such entry, no job requiring one, no live send of the Sub NDA). So every line reads *Not started*, and a pick opens no window. The screen says so once at its top, with the door to Settings → Contracts and clauses. Job first makes a paper on prod once the library has the Sub NDA as an entry built from settings, or once step 7 feeds a job's walk from the builder's published words. *How to verify* needs a ZZ Test paper built from settings made first.
- **Levels set has no row today.** A job's levels are set by the press that requires its paper, so today's rows give three of the five states. The kernel (`src/lib/documentBuilder/jobFirstStanding.ts`) carries *The GC's levels wait on you* and *Levels set*, fed by two facts that step 4 fills.
- **One live send a GC.** The database keeps one live send of the builder to a GC, about one job or about all their jobs, and a second ask moves it. Step 3 has to say which job a GC's send leaves, or the send has to become one a job, which owes a migration and a deploy. Not decided.

**Step 3 is built and held, and steps 4 to 7 are stopped.** Card #457 (three fixed secrecy papers) asked whether those papers replace the paper built from levels, and the owner answered *Replace it* on 2026-11-30. So nobody asks a GC for levels. Step 3, *Who sets the levels?* with **Set them myself** and **Ask the GC**, is whole on the branch `claude/456-step3-ask-the-gc` at v2.9048, with no PR, and is not to merge as it is. The standing's kernel there also carries *Ask moved*, for a job whose GC's one send went to another job.

**Left to do on step 2:** the box finds an address by the words as typed. `typedFindsAddress` in `src/lib/addresses/addressesOnFile.ts` (step 8's kernels) finds it by the address's cleaned key, so *quarry tr* finds *Quarry Trl*. Use it in `jobsMatching` once it is on main. It is wanted on either road.

**Which job? opens the job's site (v2.9057), built on card #457's answer while the owner slept.** A pick folds the list to the picked job's line, marked *Picked* (finding 675, mended), and opens two cards under it. **Our own people** is the site's secrecy block, the one on a job's Documents tab. **Outside companies** lists each paper ticked **Secrecy agreement** with a press that opens **Send a paper** on it. A line reads *Secrecy off*, *Secrecy on* with the day and who signed, or *No site*. While no paper is ticked, a note at the top says so and opens the Contract library. The levels walk left this screen and is still on a job's own Documents tab.

**Picked while the owner slept, each undone by one later PR:**

- The door stays under Document builder → Sub NDA, a dev's tab. Card #457's mock-up may move it to a pill of its own for the office's four roles.
- **Send a paper** is mounted as it is and does not open with the site named. The card names the address to pick. Handing the window a site to start on is a change to the send window, left until after the first real send.
- Every ticked paper gets a send press, the read-in too, since the library does not say which ticked paper is a vendor's.

Step 8 goes on. Fifteen calls are answered and none is open.
