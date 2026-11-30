---
name: "Lien desk To do: one row shape, and every row says its paper and why it is here"
number: 460
group: waiting
status: asked 2026-11-30 · the whole surface read, a canvas of mock-ups drawn the same day (today's page, three shapes, the pick) · the owner looked the same day and is between B and C, so the pick is redrawn as one list in two views · nothing built · waits on the owner's yes to that and on calls 1 to 11
summary: >
  The owner does not like how everything on the Lien desk's To do page is a different size, and
  cannot tell at first glance where things fit: *Window closed* does not say whether it is a lien
  or a notice. The ask is to do the thinking for the person and hand them one easy decision. The
  page today has three head styles, twelve press sizes, a card, a fold and three row shapes, and
  seven group names that two papers share or that name no paper. The owner looked at three shapes
  and is between two of them, by what you do and by the day. The pick is one list seen two ways:
  To do by what you do, Date by the day, with one row shape in both, the paper named on every row,
  one or two sentences that say why it is here and what happens, and one press named for the act.
next: The owner's yes to one list in two views, and to where the view by the day lives (call 10). Then step 1, the kernel that writes each row's sentence, with no screen changed.
ask: owner · decide · Is one list in two views right, To do by what you do and Date by the day, and yes or no on calls 1 to 11?
size: L as a train of seven (S · M · M · S · M · S · S)
blocker: The owner's yes to the two views and to call 10. Nothing is built on it before that.
opinion: build — the complaint is about the page the lien office works from all day, and the kernels already hold every fact the new rows need
---

# Lien desk To do: one row shape

## The ask, in the owner's words

2026-11-30, with a screenshot of the Lien desk's To do page:

> On the lien desk, to do page, I don't like how the sizes of everything looks different and I
> don't like how at first glance it's hard to tell where things fit because things like "Window
> Closed" doesn't well specify if it's for a lien or a notice. look at this part of the app
> holistically and help me come up with a way to better present all these action items so we do
> as much of the thinking for the user and we can just hand them an easy decision to make to take
> action. after you've made mockups let me know

## The mock-ups

- The canvas: *Lien desk To do: one row shape* — https://claude.ai/artifact/2okMiyxsbu86eS3aoz5fYA (private to the account that made it until it is shared).
- The static copy: [`mockup.html`](mockup.html), the same drawings on one page.

Ten drawings on one set of made-up data: today's page as it is, three shapes, and the pick, each at a laptop's width and a phone's. The three shapes' phone drawings show the top of the list. The pick's phone drawing shows every item. In the pick's drawings the **Date** tab goes to Shape C's drawing and its **To do** tab comes back.

## The owner's look, 2026-11-30

The owner looked at the canvas the same day, with Shape C and the first pick on screen. Their words:

> I am between Shape B and Shape C, these both seem like important views, should we offer both for a user?

So the lean is B, by what you do, and C, by the day, and not A, by paper. The first pick, sections by paper, is set aside. Its two drawings were redrawn as B.

The managing session's answer to the owner, which this card takes as the direction: yes, as one list seen two ways and not two screens. The desk's tab row already offers **Date**, **Paper** and **Job** beside To do. B becomes the To do view. C becomes what **Date** shows. Both draw the same row, the same presses and counts that agree, with *Start here* above either. Each row still names its paper in plain words, so *Window closed* can never read bare. What Shape A gave is kept as that label on the row and as the **Paper** view.

## The surface today

The To do tab is `LienDeskNextUp.tsx` over `lienNextUp.ts` (the rows) and `lienNextUpByBin.ts` (a computer's groups, the Board's bins in the Board's order, the owner's pick of 2026-11-16). A phone groups by the day (`lienPhoneRows.ts`). Above the list sit the Payoffs strip and the Board.

Every kind of to-do the desk can draw, by paper:

| Paper | What a row can ask (`LienNextUpAction`) | Who acts |
|---|---|---|
| Monthly notice, § 53.056 | find the owner · send for approval · approve · sign · confirm a pen signature · print and mail (a row a GC, a run) · enter mail numbers · add tracking · review a hold · an envelope came back · a window closed with nothing sent · send the notice late | the office for all but approve, sign and confirm, which are the leader's |
| Lien affidavit, § 53.052 | fix the property · send the notice first · send for approval · approve · file (a fold of several) · mail the filed lien's copies · the lien day passed | the office, the leader to approve, a notary and the county for the filing |
| Retainage, § 53.057 | retainage the bills or notes show that nobody recorded · the retainage notice's own steps | the office, the leader to approve |
| After a notice went out | the courtesy notice · the attorney's letter · what they promised | the office |
| Release of record, § 53.152 | not in the list today: the Payoffs strip and the run's *Out the door* hold it | the office, with a leader, a controller or a dev for an early release |

What the app already knows about each row and leaves the person to work out: which paper it is, the last day and how many days are left, what is lost if the day passes, what it found (no owner on the roll, a bill that holds money back, an envelope that came back), who it waits on, and which press is the next act.

## What is uneven today

Measured on the static copy's drawing of today's page, which follows the component's own styles:

- **Three head styles.** *NEEDS YOU NOW* in red capitals at 0.72rem, each bin's name as a bold sentence at 0.8125rem, and *REMINDERS* in violet capitals. A phone adds a fourth, a grey sticky bar.
- **Twelve press sizes on one page.** A row's press is as wide as its words (66 to 185 px). A head's press and a fold's press are smaller type again (0.78rem) with different padding. The pick's drawing has one size, 196 by 38.
- **Four shapes for one kind of thing.** The printed run is a card with a sentence, two presses and a fold. A fold of affidavits is a row with a link. A bin's row is two lines with a chip. A retainage row carries four dots and a dash that no other row on the page shows.
- **Chips that say little.** *Notice ✓*, *Affidavit* and *Retainage* at 0.68rem, with a tick or a red number whose meaning is on a hover.
- **Group names that do not say their paper.** *To send for Master approval*, *Awaiting Master approval*, *Needs the owner* and *Held* are each the name of a notices' bin and of an affidavits' or a retainage pile. *Window closed · no notice* and *Lien day passed · not filed* are the two closed ends, and only one says its paper. *Other lien papers* holds retainage and anything with no bin. *Reminders* names no paper.
- **Three colours of counts** above the list (*15 by Dec 15 · 7 waiting on a named person · 7 to print and mail*) that the reader has to add up.
- **The reason is missing.** A row says its stage (*A window closed with nothing recorded*). It does not say what follows from it or what to decide.
- **Wordings.** *Note it* is the press on both closed ends. *Open the notice* is the press for three different acts.

## The shapes

- **A, a table by paper.** Sections by paper, one table row a job, the stage as a column. Clear where things fit, and dense. A stage name is still not a reason, and five columns do not fit a phone.
- **B, by what you do.** Sections by act: print and mail, record what was mailed, send for approval, answer what the app found, close out what passed. One press takes a whole section. One lien's story is split across sections, and the paper is only a chip again.
- **C, by the day.** A *Start here* band, then today, this week, by the 15th, later. The clock leads. Half of the items have no legal day, a batch is split across days, and the paper is only a chip again.

## The pick

One list, seen two ways.

- **To do is the list by what you do** (Shape B). Its sections are acts: *Print and mail*, *Record what was mailed*, *Send to* the leader *for approval*, *Answer what the app found*, *Close out what passed*, *Follow up and release*, and last *Waiting on someone else*.
- **Date is the same rows by the day** (Shape C): today, this week, by the next legal day, later, the day has passed, no legal day.
- **One row shape in both, a batch included.** The paper named in plain words on the row. The job. One or two sentences that say why it is here and what happens. The day and the money as values in a column. One press, one size, named for the act with its count.
- **One head style in both.** The section's name, one line that says what it holds, then its count, its money and its first day as values. A section that one act takes has that act's press on its head (*Send 2 to* the leader).
- **A second way out is a quiet link** under the sentence: *Take back…*, *None is held*, *Change the last day of work…*.
- **Start here sits above either view.** What is due today, with its press.
- **Waiting is its own last section**, one line a kind, with one press where there is one (*Remind … of 2*).
- **The counts agree.** The tab's number, each view's sections and *Start here* are one count of the same rows.
- **A phone keeps its two columns**, the words and one press (the owner's go of 2026-11-23). The paper's label leads the sentence, and the day and the money are the words' last line.

## The calls, each with a pick

1. **One list in two views.** The owner is between B and C and asked whether both can be offered. Pick: yes, as the pick above. Two groupings of one list of rows, never two lists, so a row cannot be in one and missing from the other.
2. **The section names.** Pick: for To do, the seven acts named in the pick. For Date, *Today*, *This week*, *By* the next legal day, *Later*, *The day has passed*, *No legal day*. *Reminders* as a group name goes. A reminder's row says *Reminder on a notice*.
3. **Releases join the list.** Pick: yes. A release owed is a row under *Follow up and release*, and paid liens the bank has not cleared are a line under *Waiting on someone else*, both read from the Payoffs facts. The Payoffs strip stays as the door for *Someone paid*.
4. **What a sentence may say about what is lost.** The app counts the days and does not judge the law (`lienClosedEnd.ts`). Pick: a sentence says what the count shows and what the paper can no longer do (*A notice can no longer cover that month.*), never that a right is lost, and a closed end keeps *ask the attorney* in its window.
5. **One press a row, in one size.** Pick: yes, 196 px wide on a computer with words that wrap, and the phone's press as it is. The second way out is a link.
6. **Press words.** Pick: *Record it closed* for a closed notice window and *Choose how to close it* for a lien day that passed, in place of *Note it* on both. *Send to* the leader's first name in place of *Open the notice* on a paper ready for approval. *See what came back* for a returned envelope. *Enter 6 mail numbers* with its count.
7. **Waiting rows fold to one line.** Pick: yes, with the names behind the line, and the reminder press beside it.
8. **The four dots.** Pick: off the row. The step card they open moves behind the row's sentence, which already says the step.
9. **The three colours of counts.** Pick: replaced by the *Start here* band and each section's own count.
10. **Where the view by the day lives.** The direction is that **Date** shows it. One part of that I would change. **Date** today is *By date*, the view the owner drew on 2026-11-14 (v2.7254): every job's lien days in three levels, the papers with nothing to do among them. Shape C holds only what there is to do. Pick: **Date** opens on the to-do rows by the day, as drawn, and keeps the three levels it has under them, so the owner's own view of two weeks ago is not lost. If the owner wants **Date** to be Shape C alone, that is a yes to say in words, since it takes a view away.
11. **The words that name a paper on a row.** Pick: *Monthly notice*, *Lien affidavit*, *Retainage*, *Retainage notice*, *Release of a lien*, *Reminder on a notice*, in place of *Notice ✓*, *Affidavit* and *Retainage* with a tick or a number.

## Where it plugs in

- `src/lib/jobs/lienNextUp.ts`: `LienNextUpRow` already carries `kind`, `action`, `dueOn`, `daysLeft`, `sub`, `detail`, `button`, `secondary`, `doors` and `jobs`. New: a `why` sentence a row, written by a kernel with its values marked (`val`), and the press's words with a count from `batchWords`.
- `src/lib/jobs/lienNextUpByBin.ts`: two sibling groupings beside the grouping by bin, by act and by day, over one list of rows. The folds (`lienBinFolds`) stay.
- `LienDeskCalendarTab` and its kernels (`lienCalendarBuckets`, `lienCalendarRows.ts`): **Date** today. The view by the day sits at its top (call 10).
- `src/lib/jobs/lienPayoff.ts`: the Payoffs facts feed the *Releases* section. No new read.
- `src/components/jobs/LienDeskNextUp.tsx`: one row component and one head component in place of the table, the card, the fold row and the part heads. `ValueSentence`, `ValueLines` and `Money` draw the values (`CLAUDE.md`, values in place).
- `src/lib/jobs/lienPhoneRows.ts` and `lienPhonePress.ts`: a phone's groups become the same sections as a computer's, in both views. The press column stays.
- Guides: `send-lien-notices-from-the-lien-desk`, `read-the-board-on-the-lien-desk` and `file-a-lien-and-never-miss-its-deadlines` describe the To do list and change with it.
- No table, no function and no migration: every fact is already read.

## The plan, in small steps

1. **The sentence kernel (S).** `lienRowWhy.ts`: one function a kind of row, tests for every `LienNextUpAction`, plain words held by `plainWordsFailures`. No screen changes.
2. **The two groupings (M).** `groupLienNextUpByAct` and `groupLienNextUpByDay` over one list of rows, with the heads' counts, money and first day, the waiting section and *Start here*. A test holds that both hold the same rows. No screen changes.
3. **To do on a computer (M).** `LienDeskNextUp.tsx` draws the grouping by act with one row and one head. The press words of call 6 and the paper's words of call 11. Render tests, the guides, the release note.
4. **To do on a phone (S).** The same sections in two columns.
5. **Date shows the same rows by the day (M).** The grouping by day at the top of **Date**, on a computer and a phone, as call 10 is answered.
6. **Releases in the list (S).** A release owed and the paid liens that wait on the bank, from the Payoffs facts.
7. **Take out what is left (S).** The dots on a row, the three colours of counts, the unused styles, and the docs' map.

Each step is client only and goes back with one revert.

## How to verify

- Steps 1 and 2: the kernels' tests.
- Steps 3 to 6: To do and **Date** on the live site at a laptop's width and a phone's, as the office and as the leader, against the pick's drawings and Shape C's. Every press on a ZZ Test job only.
- A count to hold: the tab's number, both views' sections and *Start here* agree.
