---
name: "Lien desk Board: the flow after a lien is filed"
number: 472
group: ready
status: asked 2026-12-01 by the owner, who approved the drawing the same day · built: the three bins, the closed end and the suit-day chips (v2.9141), one press a bin (v2.9142), the year on the suit-day line (v2.9145), the ten days on a paid chip (v2.9156), Show all (v2.9159), the To do rows (v2.9163), a pressed bin narrows by paper (v2.9173) · the owner answered every call on 2026-12-02 (*Yes, every pick on B1 to B3 and L1 to L4*) · the lapsed lien's three answers (v2.9201), the counsel row (v2.9207) · every step is built · the owner's word on the two builder's rules, 2026-12-03 (*Every pick, both*): an answered lien stays in reach for good (built, v2.9270), and a recorded call to counsel gets a way back (built, v2.9271) · left: the looks
summary: >
  The Board's last affidavit bin, *Served*, held a lien only for the 30 days after the desk marked
  it filed, so two chips stood beside ten filed liens on Payoffs. The owner renamed it *Lien in
  place* and asked for two sections under it, *Paid awaiting release* and *Lien released*, as part
  of the flow chart with arrows going to them. A drawing was approved the same day. The three bins,
  a closed end for a lien whose suit day passed, the suit-day chips and one press a bin are built
  and live. So are the ten days on a paid lien's chip, **Show all** on *Lien released*, the To do
  rows for a release owed and a copy to mail, the three answers on a lapsed lien, and the To do
  row for a lien counsel is due on. Every step is built. Left: the looks on a ZZ Test lien.
next: The looks: a ZZ Test lien past its suit day for the answer window, and a lien inside its 90 days for the counsel row and the list where a call is taken back. Then the card retires.
ask: owner · look · Look at a lapsed lien's answer window and the counsel row on a ZZ Test lien.
size: L as a train of eight (M · S · XS · S · S · M · S · S); all eight built
blocker: Nothing. Both calls are answered.
ver: v2.9141 · 9142 · 9145 · 9156 · 9159 · 9163 · 9173 · 9201 · 9207
opinion: build — the owner asked for it by name, and what is left reads facts Payoffs already holds
---

# Lien desk Board: the flow after a lien is filed (#472)

## The ask, in the owner's words

2026-12-01, on the Board's last affidavit bin, which read *Served*:

> Use "lien in place"

Then, the same day:

> I want a section below that for "Paid awaiting release" That would show jobs that have been
> marked paid in full, but are still actively leaned and have not been released yet. And then
> below that, I would like to see a section called lien released and this should all be a part of
> that greater flow chart with arrows going to them

The owner also asked for a timer on each lien for the day it must be sued on, about a year long. On the third drawing:

> I really like your mock up, please build it right now, and let me know when it's live

## The mock-up

[`mockup.html`](mockup.html). The Board's affidavit column at about 850 px wide, on made-up jobs. Three bins follow *Filed · copies to mail*: **Lien in place**, **Paid awaiting release**, **Lien released**, with an arrow into each. A second closed end, *Suit day passed · lien lapsed*, stands beside *Lien day passed · not filed*. Each bin has one press. Three To do rows are drawn under the Board.

## What was wrong

The bin held a lien only while the desk's own affidavit paper read sent within 30 days (`LIEN_DESK_SENT_DAYS`). A lien filed longer ago, or outside the app, was skipped. Nothing on the Board said a lien was paid, released, or near the day it must be sued on. Payoffs was the only list of every lien on record.

## The picks, each answered

The owner's answers of 2026-12-01, relayed by the managing session of that run.

- Paid liens get a bin of their own, *Paid awaiting release*. They are not a mark inside *Lien in place*.
- Every lien in *Lien in place* shows a chip. Its days show from 90 days out, amber, and it is red from 30. The 90 is the counsel lead the Dashboard already uses.
- A lien past its suit day goes to a closed end, *Suit day passed · lien lapsed*, and stays there until a decision is recorded.
- *Lien released* keeps a lien 90 days, with **Show all**.
- The Dashboard's Needs you line is left as it is.
- The Payoffs strip stays.

## Where it stands

Brought up to date 2026-12-02. Every built step is client only and goes back with one revert.

| Step | What a person sees | State |
|---|---|---|
| 1 | *Lien in place*, *Paid awaiting release* and *Lien released* after *Filed · copies to mail*, with arrows; the closed end *Suit day passed · lien lapsed*; a chip's days to its suit day, amber from 90 and red from 30 | built, v2.9141 |
| 2 | one press a bin: **Someone paid ›**, **Make N release ›**, **Mail N copy ›**, each opening Payoffs | built, v2.9142 |
| 3 | the line under *Lien in place* says the year when the next suit day is not in this year | built, v2.9145 |

Three facts about what is built that are easy to miss.

- **The count jumped.** *Lien in place* holds every lien still owed that Payoffs lists. *Served* held 30 days.
- **A lien whose copies are still to mail stays in *Filed · copies to mail*.** It is not also in *Lien in place*.
- **No suit day is ever guessed.** The suit day is a year from the last day the affidavit could have been filed, not from the filing day (`suitDeadlineFor`). The desk reads that last day only for a job still in its affidavit rows. Elsewhere the chip is grey with its number alone.

One check the first step left open is answered by the code. A chip's door opens the job's Lien window through `withJob` in [`LienDeskPage.tsx`](../../src/pages/LienDeskPage.tsx), which loads a job the desk does not list before it opens the window. So the door works for a lien on a job that has left the desk's rows.

## Left to do

Every step is built. No call is open.

4. **The ten days, and counsel's count (S). Built, v2.9156.** A paid lien whose release was asked for in writing says its days on its chip, like *release due in 4 days*, amber, and red once the day has passed. The request's day is `askedYmd` on a Payoffs row, and `releaseDue` in [`lienPayoffCard.ts`](../../src/lib/jobs/lienPayoffCard.ts) already counts the ten days (`RELEASE_DUE_DAYS`). The same step mends a finding of the first look: the line under *Lien in place* says how many liens counsel is due on only when that is one or more. It should say so when it is none too.
5. **Show all on *Lien released* (S). Built, v2.9159.** `lienFlowOf` already counts `releasedOlder`. It needs a `keepAll` option, a state on the desk, and a door on the bin's line. A bin's line can carry a door with no button (`LienBoardBinPress.lines` with `linesOnly`).
6. **Two To do rows (M). Built, v2.9163.** A release owed, with **Make the release ›**, and a recorded release whose stamped copy has not gone out, with **Mail the copy ›**. Each opens Payoffs. Each counts in the tab's number, as punch list #460's call 3 says. New values of `LienNextUpAction` touch every table that lists them all: `BUTTON` in [`lienNextUp.ts`](../../src/lib/jobs/lienNextUp.ts), `ACT_OF` in [`lienNextUpViews.ts`](../../src/lib/jobs/lienNextUpViews.ts), [`lienRowWhy.ts`](../../src/lib/jobs/lienRowWhy.ts) with its test of every action, and the row's step. This step is also punch list #460's *Releases in the list*, so it is built once, there or here. The section's name becomes *Follow up and release*.
7. **The lapsed lien's answer (S). Built, v2.9201.** The press **Answer N ›** on *Suit day passed · lien lapsed* opens a window with the three answers. The answer is kept in the affidavit row's `fields` with who and when, so the step owed no migration. An answered lien leaves the bin and stays in reach from the bin's line, where the answer can be read, changed or taken back. It stayed 90 days at first, which was the builder's rule. The owner's word of 2026-12-03 is for good, built as v2.9270: the line reads *N answered* and lists the newest answer first.
8. **The counsel row (S). Built, v2.9207.** A To do row for a lien inside the 90 days, with **Call counsel ›**. The window takes the day counsel was called, and the day and who recorded it are kept in the affidavit row's `fields`, so it owed no migration. The row then leaves, and the line under *Lien in place* says *called on N*. A recorded call had no way back at first. The owner's word of 2026-12-03 gave it one, built as v2.9271: the line ends with **Show ›**, which lists the called liens, each with **Take the call back**.

## The calls

Both are answered. The owner said *Yes, every pick* on 2026-12-02, so each pick below stands.

1. **What a person may answer on a lapsed lien.** An answer is a write on a real lien, and the app counts the days and does not judge the law. Pick: three answers, kept on the lien with who and when: *Suit was filed*, *Released*, *Let it lapse, ask the attorney*. Until one is recorded the bin has its chips and no press. A recorded answer needs a place to be kept. It is kept in the affidavit row's `fields`, so the step owed no migration (v2.9201).
2. **What **Call counsel ›** records.** The drawing's row says *Counsel has not been called*. Nothing records a call today. Pick: the day counsel was called and who called, kept on the lien, after which the row leaves the list. The other answers are a row that records nothing and opens the Lien window, or no row. This too would owe a migration, and one could carry both.

## Where it plugs in

| File | What it holds |
|---|---|
| [`src/lib/jobs/lienInPlace.ts`](../../src/lib/jobs/lienInPlace.ts) | `lienFlowOf`, the one kernel that sorts every lien on record into in place, paid, released and lapsed; `lienFlowPresses`; `suitDayWords` |
| [`src/lib/jobs/lienPayoff.ts`](../../src/lib/jobs/lienPayoff.ts) | `lienPayoffPlaces` and `lienPayoffStep`, Payoffs' own rows and rule, which the kernel reads so the Board and Payoffs cannot count differently |
| [`src/lib/jobs/lienPayoffCard.ts`](../../src/lib/jobs/lienPayoffCard.ts) | `releaseDue`, the ten days from a written request |
| [`src/lib/jobs/lienDeadlines.ts`](../../src/lib/jobs/lienDeadlines.ts) | `suitDeadlineFor` and the 90-day counsel lead |
| [`src/lib/jobs/lienBoard.ts`](../../src/lib/jobs/lienBoard.ts) | the column's stages `paid`, `released` and `lapsed`, a chip's `note` and a bin's `foot` |
| [`src/components/jobs/LienBoard.tsx`](../../src/components/jobs/LienBoard.tsx) | draws the note, the foot and the lapsed end |
| [`src/components/jobs/LienDesk.tsx`](../../src/components/jobs/LienDesk.tsx) | `boardBinPress`, where each bin gets its press |
| [`src/pages/LienDeskPage.tsx`](../../src/pages/LienDeskPage.tsx) | reads Payoffs' facts once, for the strip and for the Board, and raises Payoffs' `openSignal` |
| [`src/lib/jobs/lienClosedEnd.ts`](../../src/lib/jobs/lienClosedEnd.ts) | how the two older closed ends record their answers, with nothing new stored |

No table, function or migration for steps 4 to 6: every fact is already read.

## How to verify

- The kernel's tests, `lienInPlace.test.ts`, and the Board's, `lienBoard.test.ts` and `LienBoard.render.test.tsx`. Before a push that touches a row or the Board, run the desk's whole render file, `LienDesk.render.test.tsx`.
- On the live desk, reads only: the Lien desk's rows are real liens. At `/lien-desk`, To do, the affidavit column runs *Ready to file*, *Filed · copies to mail*, *Lien in place*, *Paid awaiting release*, *Lien released*. The count on *Lien in place* is the Payoffs strip's count of liens still owed, less any whose copies are still to mail.
- Not yet seen live when this card was written: an amber or a red chip, a released lien's chip, the lapsed end, and a press on a bin. No test lien stands on the desk, so a press is looked at on a ZZ Test job only.

## What this card leaves alone

- The To do rows' own shape and words. That is punch list #460.
- The Dashboard's Needs you line, and the Payoffs strip.
- A job with two filed liens, which is one chip a bin.
- The tiles' counts: a lien past its filing is not a paper still to send or file.
