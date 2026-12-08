---
name: "The release road: every fault found on the way to releasing a paid lien, and the ones left to mend"
number: 479
group: ready
status: asked 2026-12-02 (UTC) by the owner · the road read in the code and walked once on a ZZ Test lien the same day · the five mends that were in open PRs are on main · step 1 is built (v2.9190) · step 2 is built (v2.9195) · step 3 is built (v2.9216) · step 4 is built (v2.9219, v2.9238) · step 5 is built (v2.9222) · step 6 is built (v2.9224) · step 8 is built and its migration is pushed (v2.9240, 2026-12-03 06:46 UTC) · step 10 is built (v2.9229, v2.9239) · step 11 is built (v2.9230) · step 12 is built (v2.9232) · step 13 is built (v2.9234) · the owner answered the three calls on 2026-12-02 · step 7 is built (v2.9255, v2.9260) · step 14 is measured and closed with no build · step 9 is built (v2.9269), with the owner's call of 2026-12-03 on two liens of one job · walked on ZZ Test liens on the live site 2026-12-07 by the walker of run 26: v2.9422, v2.9423, v2.9429 and v2.9431 passed · the faults that walk met mended the same day and their looks passed (findings 1004, 1005, 1006 and 1013: v2.9463, v2.9465, v2.9464, v2.9471) · not seen: v2.9435's figure and the Board's *release held* chip · finding 1007, a bank confirmation that counts for the next check, is a call for the person and nothing is built for it
summary: >
  The owner asked for help releasing a paid lien and printing its release, and for every bug on
  the way. One thread read the road in the code and found fourteen faults, findings 808 to 821.
  A walk on a ZZ Test lien saw four of them live. Seven more were found on the same road, three
  of them by that walk. This card lists all of them: what a person sees, how sure the finding is,
  whether it is mended and by which PR. What is left is cut into fourteen steps, one PR each,
  the most serious first. Two can mislead on a real lien today. On a job with two liens the
  county's stamp can land on the wrong release. And a release that is only saved already reads
  Released.
next: The person's call on finding 1007, under *Run 26's walk*: a bank confirmation given for one check counts for the next check on the same lien, so a release reads owed before the second check clears. Nothing is built for it. Then the owner's own look at the refused void. The walker's looks passed on 2026-12-07, and what was not seen is listed in the same section.
ask: owner · look · A look at the refused void on a ZZ Test lien: the window, its Take me there press, and the way back to the affidavit.
size: L as a train of fourteen (M · M · S · S · S · S · M · M · S · S · XS · S · S · S); left: none to build
blocker: None to build. Step 8's migration is pushed and step 7 is on main. The looks are left.
opinion: close out — every step is built or closed, and the card closes once the looks are taken.
mockup: mockup.html — the window that refuses the void of an affidavit with a live release, and where Take me there lands (call 2, step 7). Every other step mends a press, a line or a guard on a screen that is already drawn.
---

# The release road: the faults, and the ones left to mend (#479)

No name, job, check, date or figure on this card is from a real lien.

## The ask, in the owner's words

On 2026-12-02 (UTC), relayed by the managing session of run 17:

> we want to release and print a release to file and you should help me do this and find any and all
> bugs along the way

## How the faults were found

- **A read of the code.** A reader thread of the Lien desk lane read the road on `main` at
  `c7cdafa95c`. It changed nothing and touched no row. It found fourteen faults, numbered 808 to
  821. None of the fourteen was seen in a browser by that read.
- **A walk.** A walker then took one ZZ Test lien down the whole road on the live site and undid
  it. It saw 804, 809 and 810 live, and the line of 816. It found 825, 826 and 827.
- **How sure.** The table says *seen* for a fault met on the screen, *read* for one read in the
  code, and *plausible* for one that follows from the code and was not made to happen.

## The road

A filed lien's release is made on the Lien window's **Release of record** tab. The presses are
**Print for notarization**, **Download PDF** and **Save release record**. After the county records
the paper, its day and number go in **The county's stamp**. The Lien desk's **Payoffs** walks the
same lien through its stops, and the Board and To do show where it stands.

## The fourteen faults of the read

State is as read on GitHub and on `main` on 2026-12-02 at 19:17 UTC.

| # | What a person sees | Sure | State |
| --- | --- | --- | --- |
| 808 | A job has two filed liens, each with a saved release. **Record the county's stamp ›** on the second lien's Payoffs row opens the tab on the first lien. The day and the number are kept on the wrong release. | read | Built in step 1, v2.9190. Every door from a lien's own row names that lien. |
| 809 | A release that is only saved reads *Released* in five places. They are the window's head, its suit stop, the stop's window, the desk's path and the Accounts Receivable chip. The day its row was made stands in for the county's day. The tab, Payoffs and the Board still say it waits for the county. The chip also shows the lien's own number as the release's. On a job with two liens, one release makes the whole job read released. | seen | Built in step 2, v2.9195. One reading says where a release stands, saved or recorded, and the five places read it. |
| 810 | A job has nothing open and no payment. It reads *The bills read paid. The release is owed.* A filed lien whose bill goes back to draft is one such job. The tab then prints a paper that swears payment as of today. | seen | Decided on card #477, call 2. Not built. Not a step here. |
| 811 | **Payment / satisfaction date** is not checked. Cleared, the paper prints *as of —*. A day still to come is taken. A day before the lien was filed is taken. The date is set once, from the window's kept copy of the job. So it can show today while the money line shows the real day. | read | Mended in part by v2.9179 (PR #10639), on `main`. It stops an empty day and a day still to come. The rest is mended by v2.9216, step 3: the date follows the job as it stands, and a day before the lien was filed is asked about once. |
| 812 | A saved release cannot be corrected, and nothing says so. The only way is **Void**, **Confirm void** and making it again. Print needs no save, so a paper printed and signed can differ from the one saved after it. | read | Mended, v2.9219 and v2.9238, step 4. A saved release's payment date is corrected in place until the county's day is kept. It takes the records' facts again on one press. A line says when the paper changed after its print. Left: the run's stage for a release corrected after its print. |
| 813 | A job has two liens. Keeping **Recorded on** throws the tab onto the other lien before **Instrument number** is typed. | read | Built in step 1, v2.9190. The tab holds the lien it stands on. |
| 814 | A release is saved and the county has not recorded it. The job's bills owe again. The tab still says *Sign it before a notary. Then record it at the county.* Its print is live. Payoffs and the day's run hold the same release. | read | Mended by v2.9222, step 5: the tab reads the same hold, its two presses wait and the reason stands under them. |
| 815 | **Download PDF** files no copy. Neither press marks the release as printed for the notary. When a check then comes back, the app says no release has left the office. The day's run prints it again. | read | Mended by v2.9224, step 6: a download files a copy, and the tab's print or download marks a saved release as printed for the notary. |
| 816 | Voiding a filed affidavit that has a release leaves the release with no lien. Payoffs, the Board and the tab offer a second release, and the head still says released. Under **Filings on this job** a release's line names no lien, number or day, so two cannot be told apart. A release the county recorded voids with the same two presses and no words. | read, its line seen | Built in step 7, v2.9255 and v2.9260. A release's line names its lien, its day and where it stands. The void of an affidavit with a live release is refused by a window that leads to the release. The void of a recorded release asks first. |
| 817 | Around the reload after **Save release record** a second release row can be written. Nothing in the database ties one release to one lien. A reload that fails draws *No recorded lien on this job*. | plausible | Built, v2.9240, step 8. The save asks the database first, and a partial unique index holds the rule. Its migration is pushed (2026-12-03). |
| 818 | The desk's path is never told that a release waits on a check. It says *Paid — file the release of record.* with **File the release ›** while the tab's presses are dead. The Board keeps one chip a job in a bin. So on a job with two liens **Make N release ›** can leave one out. | read | Built, v2.9269. Step 9. The desk's path reads Payoffs' own hold. Every lien of a job is counted, and the job's one chip is the lien that asks the most and says the count. |
| 819 | Keeping the instrument number writes every kept fact of the release back from the window's copy. A fact another screen wrote in the meantime is lost. That can be the notary's day, the copies' day or the mark of a check that came back. | plausible | Mended, v2.9229 and v2.9239, step 10. The tab's writes read the row fresh. The day's run, Payoffs and the returned check's mark write through `keepReleaseFacts`, which now reads each release fresh too. |
| 820 | **Go to the affidavit ›** does nothing a person can see when the **Lien affidavit** tab is already picked. It is the same dead press as 804. | read | Built in step 11, v2.9230. The press lands on the paper and lights its presses. |
| 821 | The stamp box says the stamped copy is saved on the release's line. That line takes a typed Drive link only. The scan press is drawn for a filed affidavit alone. | read | Built, v2.9232. The release's line draws **Upload the scanned PDF**. Step 12. |

## Found on the same road

| # | What a person sees | Sure | State |
| --- | --- | --- | --- |
| 776 | On the Board, a chip's card names a suit day in another year with no year. | seen | Mended, v2.9180 (PR #10641), on `main`. |
| 803 | In the Lien window, scrolling the paper folds the steps and the paper leaps. | seen | Mended, v2.9177 (PR #10637), on `main`. Its look on the live site is owed. |
| 804 | **Go to the release of record ›** only picks the tab, and a second press changes nothing. **Save release record** sat cut off at the window's bottom edge. | seen | Mended, v2.9175 (PR #10636), on `main`. Its look on the live site is owed. |
| 824 | The bin *Paid awaiting release* counts liens. Its press leaves no To do row for a paid lien that owes its release. | seen | Mended, v2.9163 (PR #10623), on `main`. It is step 6 of card #472. |
| 825 | On a job with no property facts, the paper's owner and property description are blank lines. The tab says nothing before **Save release record** takes it. | seen | Built, v2.9234. A line above the presses names each blank and where it is fixed. Step 13. |
| 826 | A lien was filed and then released. It never had a To do row, while the Board and Payoffs showed it. | seen | v2.9163 (PR #10623) added the rows, on `main`. This case is still to check on the live site. |
| 827 | A link that opens the Lien window on a job took about nine seconds to draw the window. | seen | Measured on 2026-12-02: the door costs about a second on a warm load. Closed with no build on the owner's word of 2026-12-03. Step 14. |

Findings 822 and 823 are faults of the desk's Board and To do, not of the road. They are in the
Lien desk lane's note of run 17 and are not on this card.

## What other cards already hold

- **Card #477**, *Lien release: what opens it once a payment is in*, retired on 2026-12-05 (its folder is in git history).
  It holds what opens the three presses, the wait on a check, the override and its prompt. It
  also holds 810's mend: a job with no payment stops reading paid. Nothing of it is built. The
  owner said *Yes, build it* on the override prompt's mock-up on 2026-12-02.
- **Card #472**, *Lien desk Board: the flow after a lien is filed*, retired on 2026-12-07 (its folder is in git history).
  Its step 6 is the two To do rows of 824 and 826. Its steps 7 and 8 are the lapsed lien's answer
  and the counsel row.

## Until these are mended: releasing a lien on a job with one lien

- Check **Payment / satisfaction date** before printing. It is the day the paper swears to.
- Print and save the same paper. Save before the paper is signed, and change nothing between.
- A print before the save files a copy on the job. Each print press files another.
- After **Save release record** nothing reads *Released* until the county's day is kept in
  **The county's stamp** (v2.9195).

## The steps left, one PR each

1. **Built, v2.9190. Every door to the tab names the lien (M). 808 and 813.** A press made on
   one lien opens the tab on that lien. The tab stays on it after **Recorded on** is kept. The
   doors are a lien's row in Payoffs and a release's line on the day's run. A door that names no
   lien is left to the tab's own rule: the Accounts Receivable chip, a deep link and the head's
   step.
2. **Built, v2.9195. Saved is not released (M). 809.** One reading says where a release stands: saved, or
   recorded with the county's day. The five places read it. The chip shows the release's own
   number. On a job with two liens each lien reads for itself.
3. **Built, v2.9216. The rest of the payment date (S). 811.** The date follows the payment's own day, not the
   window's kept copy. A day before the lien was filed is asked about once and then taken (call 3).
4. **Built, v2.9219 and v2.9238. A saved release, and the paper that was printed (S). 812.** A saved release is corrected in
   place until the county's day is kept (call 1). After that the tab says it is the county's
   record. The tab also says when the facts on the screen differ from the last printed copy.
   Built: the payment date, the one fact a person types, is a value in place under **The paper**,
   and is locked once the county's day is kept. The second PR, v2.9238: **The paper** lists each
   fact the records now give differently, and one counted press takes them. A print keeps the
   paper as it stood, and a line says what changed after it and to print again. Left: the day's
   run still reads a release printed and then corrected as waiting on its notary.
5. **Built, v2.9222. Bills that owe again hold the print (S). 814.** The tab reads the same hold as Payoffs and
   the run, and says why.
6. **Built, v2.9224. A download is a copy, and a print is marked (S). 815.** **Download PDF** files a copy as the
   print does. Either press marks the release as out for the notary.
7. **Built, v2.9255 and v2.9260. Voids that leave nothing behind (M). 816.** The void of an affidavit with a live release
   is refused by a window with a **Take me there** press, which brings the person to the release
   and shows where to press (call 2). The window and its flow are drawn in
   [`mockup.html`](mockup.html), *Now* beside the suggestion. The owner said *Yes, build it* on
   the drawing on 2026-12-02 and again on 2026-12-03 (*Every pick*). It is built as drawn, v2.9260.
   Built, v2.9255: a release's line under **Filings on this job** names its lien, its number and
   its day. Voiding a release the county recorded takes words: **Void** on its own line opens a
   confirm window, *The county recorded this release*, with **Keep the release** and a red
   **Void the release anyway** (the owner's pick of 2026-12-03, v2.9260).
8. **Built, v2.9240. One release a lien (M). 817.** The save is guarded in the client. A rule in the database
   ties one live release to one lien. This step is a migration, pushed on 2026-12-03 at 06:46 UTC.
9. **Built, v2.9269. The desk's path knows the wait, and every lien is counted (S). 818.** The desk's path reads
   what holds a job's release as Payoffs reads it: a check that has not cleared, with its day, or no payment on
   the job. **Make N release ›**, **Mail N copy ›** and To do count every lien of a job. The job keeps one chip a
   bin, and it is the lien that asks the most of the office. The owner's call of 2026-12-03: keep one chip a
   job, and the chip says the count after its words, like *release owed · 2 liens*.
10. **Built, v2.9229 and v2.9239. Keeping one fact writes one fact (S). 819.** Every writer reads the row fresh: the
    tab (v2.9229), and the run, Payoffs and the returned check's mark through `keepReleaseFacts`
    (v2.9239). No merge in the database was needed, so nothing owes a push.
11. **Built, v2.9230. Go to the affidavit › lands on the work (XS). 820.** The pattern of #10636. **Finding 891, mended in v2.9364:** the walker's look on 2026-12-05 found the press still did nothing on a paper held by its unmet checks, since a held paper draws none of the presses it lands on. It now lands on the first check that is not met and lights it.
12. **Built, v2.9232. The release's line takes a scan (S). 821.** The saved copy's editor on a release's line has
    **Upload the scanned PDF**. The scan is named as a release in the job's folder.
13. **Built, v2.9234. Missing property facts are named before the save (S). 825.** A line above the presses names
    each fact the paper would print blank. It names and does not hold.
14. **Closed with no build, 2026-12-03. The slow link (S). 827.** Measure what the nine seconds are first. Then mend what the
    measure shows. Two warm loads of the link on a ZZ Test job drew the window 2.5 and 1.5 seconds
    after the load began. The one job's read took between half a second and a second and a half.
    The window was up at once after it. So the door costs about a second. The nine seconds was a
    cold load of the Jobs page's scripts, which is the app's own start. The measure shows nothing
    of this door's to mend. The owner closed the step with no build on 2026-12-03 (*Every pick*).

## The calls, each answered

The owner answered on 2026-12-02 (UTC), relayed by the managing session of run 18. Their words:

> d. yes to all except "Refused, with words to void the release first" should make it easy to bring
> a user to where they need to do that and show them where to click. we'll need to come up with a
> modal and then a flow if they click "take me there" on the modal

| # | Question | The answer |
| --- | --- | --- |
| 1 | May a saved release be corrected in place? | **Yes, until the county's day is kept.** After that it is the county's record. |
| 2 | What happens when a person voids an affidavit that has a live release? | **The void is refused, by a window with a Take me there press.** The press brings the person to the release and shows where to press. The window and its flow are to be drawn and looked at before they are built. |
| 3 | A payment day before the day the lien was filed: refused, or asked about? | **Asked once, then taken.** The app counts days and does not judge the law. |

**Call 2, the window once the county has recorded the release (asked as S5-1, answered 2026-12-02).** The owner pressed *Offer a press*, not Close alone. Asked where it leads, the owner typed: *Either the lane draws it first, or The press opens the lien and its release so the person sees the county's record. I'm not sure.* So it is drawn first: [`mockup.html`](mockup.html) gives that window the press **Go to the release of record ›**, which opens the lien's release with the county's day and number lit and voids nothing. Nothing of the window is built until the owner answers on the drawing.

**Answered on the drawing, 2026-12-02.** Asked *Card #479: is the release of record the right place for the press to lead?*, the owner pressed *Yes, build it*. So the window for a release the county has already recorded carries **Go to the release of record ›** beside Close, it leads where the drawing's step 4 shows, and it voids nothing. The whole drawing is the build: the refused void, **Take me there ›**, the lit **Void**, the way back, and this window.

**Three more calls, answered 2026-12-03 (UTC).** They were put with their picks, and the owner said: *Every pick, both*. The refused void is built as drawn. The void of a release the county has recorded opens a confirm window, with **Keep the release** as the safe press and a red **Void the release anyway**: a county day typed on the wrong release still has a way out. Step 14 closes with no build, on the measure written under it.

## Where each lives

Files and lines are `main`'s at `c7cdafa95c`. Read them again before a step: five PRs on these
files have landed since, and the lines have moved.

| # | Where |
| --- | --- |
| 808 | `LienPayoffs.tsx:298`, `:479` · `LienRunReleases.tsx:181` · `LienDeskPage.tsx:371`, `:430` · `LienFilingTabs.tsx:231`, `:261` · `lienReleaseOfRecord.ts:85-87` |
| 809 | `lienTimelineDesk.ts:262`, `:300`, `:431`, `:452` · `lienTimeline.ts:628-629`, `:643-644`, `:693-694` · `LienInstrumentsModal.tsx:1012-1013` · `lienArChip.ts:373-376` |
| 810 | `lienReleaseOfRecord.ts:143-144` · `lienPayoff.ts:331`, `:351` · `lienBilledOpen.ts:31-41` · `lienInPlace.ts:127-131` |
| 811 | `LienFilingTabs.tsx:229`, `:909-921`, `:1802` · `demandDate.ts:8` · `lienFilingDocuments.ts:1235` |
| 812 | `LienFilingTabs.tsx:446-448`, `:1728-1768`, `:1805-1814` |
| 813 | `lienReleaseOfRecord.ts:86` · `LienFilingTabs.tsx:261`, `:924-930` |
| 814 | `LienFilingTabs.tsx:1728-1767` · `lienReleaseRun.ts:138-140` · `lienPayoff.ts:307-312` |
| 815 | `LienFilingTabs.tsx:737`, `:748-766` · `payoffReturned.ts:224-228`, `:247-249` · `lienReleaseFacts.ts:119` · `LienRunReleases.tsx:114` |
| 816 | `LienFilingTabs.tsx:1010-1028`, `:1094-1099` · `lienFilingVoidIo.ts:39-48` · `lienPayoff.ts:205-211` |
| 817 | `LienFilingTabs.tsx:768-791`, `:910` · `LienInstrumentsModal.tsx:339-354` |
| 818 | `lienTimelineDesk.ts:286-305` · `lienNextAct.ts:99-100` · `lienInPlace.ts:146-149`, `:160-164` |
| 819 | `LienFilingTabs.tsx:924-927` · `lienReleaseOfRecord.ts:229-234` · `lienReleaseRunIo.ts:72` · `LienPayoffs.tsx:144` |
| 820 | `LienInstrumentsModal.tsx`, the next step's press · `lienWindowNextStep.ts` |
| 821 | `LienFilingTabs.tsx:1118` |

## How to verify

- **Made-up data first.** A harness page draws the real window over invented rows, with no
  sign-in and no live row. The looks of #10637 were made that way.
- **A ZZ Test lien for the live look.** One ZZ Test job, and for steps 1, 2 and 9 a ZZ Test job
  with two filed liens. Every row is voided before the look ends, the release before its
  affidavit.
- **A real lien is read only.** No walker presses a write on one.
- **Step 8** is proved on the SQL bed before its push. After the push, a second save on a ZZ
  Test lien is refused.

## Where it stands

Written on 2026-12-02 (UTC), brought current on 2026-12-03 (UTC). Of the fourteen steps, thirteen
are built: 1 to 13. Step 8's migration is pushed (2026-12-03, 06:46 UTC) and step 7 is on main. Step 14 was measured and
the owner closed it with no build. Step 9 is built (v2.9269), and finding 810 is built with
card #477 (v2.9267). Nothing is left to build. One look on step 9 is with the owner. The looks on the live site are owed for every step.

## Run 24's walk (2026-12-06)

Walked by the browser walker on a ZZ Test job of its own, on the live build, and the job deleted after.

- Passed: step 2, step 3, step 4, step 6, step 7 with its warning on a recorded release, step 8, step 11 at 1280 and 375, and step 13.
- Step 12 was finding 906: the release's line gave no link to its saved scan. Mended in the code as v2.9407 and waiting to merge when this was written.
- Left for a walker: step 9, which needs two liens on one job, and step 5, which needs a payment. The rest is the owner's two looks.

### The second sitting, on a job with two liens

Walked by `walking-2` on a ZZ Test job of its own, on the live build at v2.9399, and the job deleted after.

- Passed: step 9 in part. The Board keeps one chip a bin and says the count, Payoffs has a row for each lien, the path reads Payoffs' hold, and To do counts both liens once the job is on the desk's lists. Not seen: **Mail N copy ›** and **Make N release ›**, which need a run and a payment.
- Passed again on two liens: step 1, and step 2 with its Billed-row half: a saved, unrecorded release does not read as released.
- Finding 976, step 2's ground: one recorded release took the job's other lien off its row in Billed. The billed rows' read was the one surface not yet on the shared reading. Mended as v2.9412 and waiting to merge when this was written.
- Finding 975, step 9's ground: a lien recorded by hand on a job that is on none of the desk's lists never reached **Filed · copies to mail**. The desk read filings only for the jobs on its lists. Mended as v2.9413 on the managing session's pick: the desk also reads the jobs its filed-lien read names. Read on prod first: no lien on file moved. Waiting to merge when this was written.

### The third sitting: a release held on a job that owes again

Walked by `walking-3` on a ZZ Test job of its own with two filed liens, on the live build, and the job deleted after.

- Finding 985: a payment was recorded, a release was saved on one lien, and the payment was taken off. The lien's own tab held the release, as v2.9222 built it. Payoffs still said to sign it and record it, the place's line counted the lien as paid, and the Board kept its chip in **Paid awaiting release**.
- The person answered it on 2026-12-07 (UTC), question 5 below. Mended as v2.9423, on main and live: Payoffs, the place’s line, the Board’s chip and the day’s run read one rule with the tab. Read on prod first: no lien on file moved. Its look needs a payment recorded and taken off, so it is owed on the person’s own line.

## Run 27: a bank confirmation names its payment (finding 1007)

Found by run 26's walk on this card's ground. **The bank confirmed the funds** was kept on the lien and named no payment, so the bank's word about one check let the release go on the next. The person's answer on 2026-12-07: the pick stands. Built as v2.9484: the confirmation names the payment it was given for and counts for that payment alone. An older confirmation, with no payment named, counts only for a payment dated on or before the day it was given. It changes what a real lien with an older confirmation shows, so its PR waits unarmed for a count on prod, which needs the dev seat. Its look, once merged: a ZZ Test lien paid by a check, the funds confirmed, the payment taken off and another recorded. The lien should wait for the bank again and offer the press.

## Run 24's questions, answered

The owner answered questions 1 to 4 on 2026-12-07: build the picks. Question 5 had its own answer the same day.

1. **Void the release anyway on a recorded release.** Left as it is: the warning with its two presses is the second ask.
2. **Next on the path with copies owed and no payment.** Built in v2.9429 (#10959): the copies and their day come first, and the payment follows once they are served.
3. **A job's open amount, once a job.** Built in v2.9431 for the line under a place's name on Payoffs, and in v2.9435 for To do: a stack's row and the head over it. v2.9430 (#10960) changed the list by bin, which the desk no longer draws, so To do read the same after it (found by `mend` of run 25 in the code, before any look).
4. **A lien on a job with no bill.** Left as it is: widening the read needs a migration.
5. **A saved release held because the job owes again.** The owner's answer: *Read the hold*. Built as v2.9423 (finding 985).

Questions 2 and 3 owe one look each on the live build.

## Run 26's walk (2026-12-07)

Walked by the browser walker of run 26 on the live site, on two ZZ Test jobs of its own with liens recorded by hand, both deleted after.

- **Passed:** v2.9429 (with copies owed and no payment, the copies and their day come first), v2.9431 (Payoffs names a job's open amount once under a place), v2.9423 (a release saved and then held reads held on the tab, on Payoffs and on the place's line) and v2.9422 (a payment taken off takes its unsent paid emails off the queue).
- **Not seen:** v2.9435's figure, since a lien recorded by hand carries no amount for a stack's row to draw. The Board's *release held* chip, since the test job sat in another lane. v2.9432 cannot be walked: it needs five failed sends.
- **Four faults the walk met, each mended and passed the same day.** Two lines of a place counted a job's open amount once for each lien (finding 1004, v2.9463). A stack called two liens on one job two jobs (finding 1005, v2.9465). The Lien window's steps still said to record a held release (finding 1006, v2.9464). The **Release** stop did not count a held release on the job's other lien (finding 1013, v2.9471).
- **Finding 1007, asked of the person and not answered yet. Nothing is built.** A check was recorded and its funds confirmed. The payment was removed, and a second check was typed and never confirmed. Payoffs read at once that the check had cleared and the release was owed, with **Make the release ›** live. The confirmation is kept on the lien and names no payment. The mend's pick: a confirmation names the payment it was given for and stops counting when that payment is gone.
- **One paid email went out by mistake.** The walk's first test payment stood when the sender ran, so one *paid in full* email about the ZZ Test job reached the staff list. The walker then paid only through a script that refuses near a sender's run.
