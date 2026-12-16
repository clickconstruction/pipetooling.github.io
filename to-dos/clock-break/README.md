---
name: "The clock: a break in one press"
number: 473
group: ready
status: asked 2026-12-02 by an estimator · the person decided every call that day · step 1, the Dashboard bar, live as v2.9178 · step 3, Job Mode, built as v2.9203 · step 2, the gap line, built in PR #10699 · step 4, Done for the day, built as v2.9217 · all four steps built · step 1's, Job Mode's phone and finding 866's looks passed 2026-12-04 · finding 884 (a session's row on the device's clock beside the gap line on the company's) mended in v2.9353 · finding 888 (the day view over the table on the device's clock) mended in v2.9355 · 2026-12-07, on the live site by the walker of run 26, each a pass: finding 884's look, finding 888's steps 1 and 2, step 2's looks 2 and 4 to 8, step 3's looks 6 and 7 on the wide card, step 1's look 7 with no signal, v2.9217's steps 2 to 7, and a salaried ZZ Test person with no Break · step 2's look 3 passed 2026-12-08 · finding 888's step 3 rests on `HoursUnassignedModal`'s Tokyo case, the owner's pick of 2026-12-08 · v2.9217's step 8 passed 2026-12-08 · call W5, the green *sent* line, built as v2.9489
summary: >
  An estimator asked for a Break button that stops her time in one press. Today a lunch is a whole
  clock out and a whole clock in: about eight presses, a job or bid picked again and a plan typed
  again. The pick is a quick clock out and in. Break ends the session with no window. Back to
  work starts the next one on the same job or bid with the same plan. The time between is not on
  the clock, so it is not paid, and nothing new is stored: a break is the gap between two sessions.
  It needs no database change. People → Hours and My time then draw any gap between two sessions
  of a day as one quiet line.
next: The owner reads what steps 2, 3 and 4 chose that the card did not say (under *Left to do*). No look is left for a walker. Step 2's look 3 and v2.9217's step 8 passed on 2026-12-08, and every other look passed on 2026-12-07. Finding 888's step 3 is not walked: it needs a day lock on real data and a second sign-in in another zone, so on the owner's pick of 2026-12-08 it rests on the test that holds the six screens, `HoursUnassignedModal`'s Tokyo case. The green *sent* line is answered and built (call W5, v2.9489).
size: M as a train of four (M · S · S · S); left: none to build
blocker: Nothing to build. My time's week list draws no gap line, by the person's answer of 2026-12-03 on punch list #469's call W3.
opinion: build — both presses already exist as clock out and clock in, so the first step is small and gives her what she asked for
---

# The clock: a break in one press (#473)

## The ask, in the estimator's words

2026-12-02:

> CAN WE ADD A BREAK BUTTON THAT STOPS MY TIME THROUGHOUT THE SHIFT SO THAT ITS ONE CLICK

## What a lunch costs today

Read in the code on 2026-12-02 (`src/components/ClockInOutButton.tsx`).

An hourly person stops for lunch by clocking out and clocking in again.

1. **Clock Out** runs the card check (`handleClockOutClick`), then opens the review window.
2. The review asks for a note, or for an estimator the day's bids to tick (punch list #445 and #469).
3. The press in the window sends a `clock-out` press (`pressThroughOutbox` to `land_field_press`).
4. Some days the crew review, a trial verdict or the week's sheet opens after it.
5. **Clock In** opens its own window. The job or bid is picked again and the plan is typed again.
6. The press in the window sends a `clock-in` press.

That is about eight presses and two things typed, twice a day for a person who takes two breaks.

**Nothing like a break exists on the clock.** `clock_sessions` holds a start, an end, a job or a bid, a note and the approval stamps. There is no pause, no break column and no press kind for one. Three near things exist:

- **Update Focus** is a clock out and a clock in behind one window. It is the proof that two sessions with no review between them are an ordinary thing.
- Job Mode's card has a quiet **Clock out** whose tooltip says *lunch, leaving early*. It opens the same review.
- Working hours (punch list #429) lets a set week hold two ranges in a day with the break between, *not paid and not on the clock*. That is for the schedule that clocks a salaried person in. It is not a press.

**Pay needs no rule.** An hourly person is paid the hours of approved sessions, so the time between two sessions is unpaid by itself. A salaried person is paid the day's hours of their week, and pay never reads their sessions (`docs/SALARY_CLOCK_SESSIONS.md`). Their bar has no Clock Out at all.

## The mock-up

[`mockup.html`](mockup.html). What a lunch costs today and after, the bar on a computer in both states (the two presses work), the bar on a phone, People → Hours with the gap line, My time, and the way not picked.

**The mock-up is the look to build.** Where the app's own rules and the drawing differ, the app's rules win and the step's pull request says the difference: the theme's colours, the press sizes, the words' rules.

Made up in the drawing, and not to be copied: the person, the bid, every time and every length.

## The decisions (the person, 2026-12-02, in the thread that wrote this card)

Each was put with a pick marked. The answers:

| The call | The answer |
|---|---|
| The shape | **A quick clock out and in.** Break ends the session with no window. Back to work starts the next one on the same job or bid with the same plan. Not picked: a pause held inside one open session, which needs a new table and every reader of a session's length changed. |
| Paid or not | **Unpaid, nothing marked.** Every break stops the clock. Hours shows the gap and its length with no mark on a short one. |
| Who, and where | **Everyone who has Clock Out today, on the Dashboard clock bar**, on a computer and a phone. Job Mode's own bar is a later step. A salaried person gets no Break. |
| Kept, or a gap | **A gap, drawn as a line.** Nothing new is stored. My time and Hours draw *off the clock 12:00 PM to 12:30 PM · 30 min* between two sessions of a day. The bar says *On a break* on the device that pressed it. |

**One thing said to the person with the second call, and kept here.** It is a caution and not legal advice. The federal wage rule counts a short rest, about twenty minutes or less, as paid time, and a meal of thirty minutes or more as unpaid. The person chose that every break stops the clock and that Hours marks nothing. The office can still add time back to a day by editing a session, as it can today. If that choice is ever looked at again, the place for a mark is step 2's gap line.

## Is this the best we can do?

- **It is the least that gives her the ask.** Both presses exist. The work is a press that sends a clock out with nothing asked, and a press that sends a clock in with nothing asked.
- **Nothing downstream changes.** Pay, job cost, the approvals and the crew's split of a day read two sessions as they always have.
- **What it gives up.** The app does not know a gap was a break. A person who walks off at noon and clocks in again at one reads the same as a person who pressed Break. The decision was that this is the honest reading: the line says *off the clock*, never *break*.
- **What would change the answer.** If the office needs to tell a break from any other gap, or needs *On a break* on every device, a session has to remember why it ended. That is a column and a change to `land_field_press`, the function every clock press goes through. It can be added later without undoing any of this.

## Where it plugs in

| What | Where | New or there |
|---|---|---|
| The clock out press | `pressThroughOutbox({ kind: 'clock-out', … })`, with the session's own job or bid and note | there |
| The clock in press | `pressThroughOutbox({ kind: 'clock-in', … })`, with the job or bid and the note of the session the break ended | there |
| A press with no signal | The outbox keeps it and sends it in order (`dependsOn`), as for any clock press | there |
| The rule and the words | `src/lib/clock/clockBreak.ts`: what a break sends, what Back to work sends, whether the bar is on a break, the labels and the line | **new** |
| What the bar remembers | The break in hand, on this device: the session it ended, when, its job or bid and its note. Kept in `localStorage` by user, as the last job or bid is today | **new** |
| The bar | `ClockInOutButton.tsx`: `topRowContent` and `oneLineRow` | changed |
| The gap line | A kernel that reads a person's sessions of a day and answers the gaps, then `ClockSessionsTable.tsx` and the My time card | **new**, step 2 |
| Job Mode | `DashboardJobModeCard.tsx` and `src/lib/jobMode/pressBar.ts` | changed, step 3 |

**What a break skips, on purpose.** The card check, the review window, the note, the crew review, the week's sheet and the day's bids (`saveMyBidDay`). All of them still come once, at the Clock Out that ends the day. The day's bids are read for the whole day at that clock out, so a break loses none of them.

**The one gap, said by the thread building punch list #469 on 2026-12-02.** A day that ends on a break, with Back to work never pressed, keeps no list of the day's bids, so People → Hours draws no bid labels for that day. Nothing else of #469 is touched: more sessions in a day are fine, and once its bars are live a break reads as a gap between two bars. Step 4 below closes the gap.

**The note.** Break sends no words. The server's clock out keeps the session's own note when it is sent none, so a note the office changed while she was on the clock is not written over by the phone's older copy.

**What Back to work keeps.** The same checks a clock in has: a job closed to this person for papers still turns her aside (`turnedAsideForPapers`), and the location patch still runs. The first clock in of a day tells the daily goals gate (`notifyFirstClockInOfDay`); step 1 reads whether a second one that day is quiet there, and keeps it quiet if it is not.

**When the bar stops saying On a break.**

- She presses **Back to work**.
- She presses **Clock In…** and clocks in on something else.
- She presses *Done for the day*.
- A session opens some other way: the office clocks her in, or she clocks in on another device.
- The day turns over in the company's time zone.

## The plan

| Step | What | Size |
|---|---|---|
| 1 — **done, v2.9178** | **The kernel and the bar.** `clockBreak.ts` with tests. **Break** beside Clock Out in both layouts of the Dashboard bar, and the *On a break* state with **Back to work**, **Clock In…** and *Done for the day*. A render test of the two presses. The clock guides say it. Client only. | M |
| 2 — **done, PR #10699** | **The gap line.** A kernel for the gaps of a day, with tests. The line on People → Hours and on My time. Drawn for any gap of a minute or more between two sessions of one person's day, and never for a change of focus. Settled first with whoever holds #469's files. | S |
| 3 — **done, v2.9203** | **Job Mode.** Break beside its quiet Clock out, on the card and in the phone's press row, through the same kernel. The card also draws the break in hand, since the clock bar is out of sight there. | S |
| 4 — **done, v2.9217** | **Done for the day, for a person whose clock out keeps the day's bids.** Today the list is kept at the review, so a day that ends on a break keeps none. Punch list #469's step 3 gives a person the day's list on My time, to keep or fix with no clock out, and `save_my_bid_day` takes today and yesterday. So this step is small: *Done for the day* opens that list for a person who has one. It waits for #469's step 3. | S |

Each step is one pull request with its release note, its fragment and its guide.

## Left to do

- **Nothing is left to build.** Step 2 is PR #10699 and step 4 is v2.9217.
- **The live looks.** Passed on 2026-12-04: step 1's looks 1 to 6, Job Mode's looks 1 to 5 at 375 wide and finding 866's look. Passed on 2026-12-07, by the walker of run 26 signed in as a ZZ Test estimator of its own: finding 884's look, finding 888's steps 1 and 2, read on a browser set to another zone, step 2's looks 2 and 4 to 8, step 3's looks 6 and 7 on the wide card, step 1's look 7 with no signal, and steps 2 to 7 of v2.9217's look. No sample account is salaried, so the look for no Break was made on a ZZ Test person set salaried for five minutes and set back, and it passed.
- **No look is left for a walker.** Step 2's look 3 passed on 2026-12-08. Finding 888's step 3 needs a day lock on real data and a second sign-in in another zone, so it rests on the test that holds the six screens (`HoursUnassignedModal`'s Tokyo case), the owner's pick of 2026-12-08. Step 8 of v2.9217's look passed on 2026-12-08 at 06:03 UTC, as a ZZ Test estimator whose day held no bid.
- **The green *sent* line: answered and built** (call W5, v2.9489, 2026-12-07). After a clock in pressed with no signal had landed, the green line *Clock in … sent ✓* stayed under the bar for the rest of the day, so off the clock the bar read **Clock In** over it. The person's answer on 2026-12-07: the pick stands. The line now leaves once the clock has moved on: the person is off the clock, or on it in a session the press did not start. Its look passed on 2026-12-08, by the walker of run 27. The line is punch list #163's.
- **The gap line on My time's week list: closed, not drawn.** Step 2 drew the line on People → Hours and in the My Time day editor. The week's detail (`DashboardMyTimeSection.tsx`) is one row a job for the whole week, so no two sessions sit side by side there. Asked on 2026-12-03 as punch list #469's call W3, the person pressed *No, close the line*.
- **What step 2 chose that the card did not say.** People → Hours draws a day in lists by status, so the gaps are measured in the active, pending and approved lists together and the line sits beside the later session, with the person's name where it is not between its two sessions. A salaried person's scheduled lunch draws the line too, since the card said *any gap*. A list sorted by length draws none.
- **What step 4 chose that the card did not say.** *Done for the day* ends the break first, at once. The day is read after that, and the list opens in a window of its own only when the day holds a bid. As built in v2.9217 an estimator got the window on an empty day too, by the clock out's rule. The walker met that on the live site (finding 866, below) and v2.9278 took the estimator's case out. A day with no bid and a read that fails draw nothing. The window can be closed without keeping, and My time still keeps the list later for the roles that have it there.
- **What step 3 chose that the card did not say.** On Job Mode, Back to work is in a band under the card's header at a desk and on the bar's small row on a phone. Break is not offered there on the way to a job. A phone bar of six presses keeps two rows.

## Finding 866, mended in v2.9278

**What the walker saw (2026-12-03, on the live site, as the sample estimator).** A day with no bid. **Break**, then *Done for the day*. The bar went to plain Clock In, and a window opened all the same: **Your bids today**, *Bids you worked on today 0*, *The app saw no bid today*, and a dead **Keep my list**. Its words said *say what you did below* and there was nothing below. Step 8 of v2.9217's look says no window opens on such a day.

**Why.** The window asked the clock out's own rule: the day holds a bid, or the person is an estimator. The clock out draws an estimator an empty list because its review is open anyway and asks for a typed note under it. This window has no note.

**The mend.** The window's rule is its own now (`doneListStep` takes `empty`): a day with no bid opens nothing, for every role. A bid that was only opened still opens the window, since it can be ticked onto the list. The clock out's review is not changed.

**Not picked.** Opening the window for an estimator whose board holds a bid to add, with other empty words. It would make the window wait on a second read, and My time's **Your bids today** already adds a bid the app missed.

**The look, after the deploy.** As the sample estimator by View as, which keeps no bid trace, so the day holds no bid. It makes two short sessions on a ZZ Test bid, with the live-write slot.

1. Clock in on a ZZ Test bid. Press **Break**, then *Done for the day*.
2. The bar goes back to plain Clock In at once. **No window opens.** The cursor stays where it was.
3. Do the same on Job Mode at 375 wide: no window opens there either.
4. Open the Dashboard's My Time and press *Your bids today*. The block still opens with its empty list, as before.
5. Delete the ZZ Test sessions, or name them in the note.

The window on a day that holds a bid is steps 3 to 7 of v2.9217's look. Those need a real sign-in as a ZZ Test person who works on bids, since View as keeps no bid trace.

## Finding 884, mended in v2.9353

**What the walker saw (2026-12-04, on the live site, on a pane set to Eastern time).** On People → Hours a session's row read its clock in and clock out an hour later than the gap line beside it. The row wrote its times with the device's time zone and the gap line with the company's. Look 2 of step 2 failed on any device outside the company's zone.

**The mend.** A session's row writes its two times with the company's clock, in the table, on a phone's card and on the Dashboard's My Team. The stamp of who approved, rejected or revoked the session does too. Nothing stored changes.

**The look, after the deploy.** Read only, on a pane whose time zone is not the company's: on a day with two sessions and time between them, the later session's clock in is the gap line's second time and the earlier session's clock out is its first.

## Finding 888, mended in v2.9355

**What the walker read (2026-12-04, on the live site, on a pane set to Eastern time).** The day view at the top of People → Hours drew a session's clock in and clock out on the device's clock. After v2.9353 the Clock sessions table under it reads the company's, so one session read an hour apart on one page.

**The mend.** The clock strip writes every time with the company's clock, on People → Hours and on the Dashboard. So do the windows opened from it: the day's audit, the unassigned hours and the map of who is clocked in. The Dashboard's My Team list of the day's sessions does too. A test holds the six screens that draw a session's times to it.

**The look, after the deploy.** Read only, on a pane whose time zone is not the company's: one session reads the same clock in and clock out in the day view, in the Clock sessions table under it and in the day's audit.

## Finding 893, mended in v2.9365

**What the walker read (2026-12-05, on the live site, as the sample estimator).** A gap of 90 seconds, from 11:33:57 PM to 11:35:27 PM. The line on People → Hours and the strip in the day view both read *off the clock 11:33 PM to 11:35 PM · 1 min*: two times two minutes apart, and a length of one.

**Why.** The two times drop their seconds. The length was rounded from the seconds between the two instants.

**The mend.** The length is counted between the two clock minutes the line writes (`gapClockMinutes` in `sessionGaps.ts`). The walker's gap reads *2 min*. No time is stored or paid differently.

**The look, after the deploy.** As a sample account by View as, with the live-write slot: a break that crosses two minute edges in under two minutes, read on People → Hours and in the day view, then taken back. It is in `docs/recent-features/v2.9365.md`.

## How to verify

Step 1, on the live site, on a ZZ Test person who clocks by the hour, with the live-write slot:

1. Clock in on a ZZ Test bid with a plan typed.
2. Press **Break**. No window opens. The bar says *On a break* and counts up.
3. Read People → Hours: one closed session on the ZZ Test bid, with the plan as its note.
4. Press **Back to work**. No window opens. The bar is on the clock again.
5. Read People → Hours: a second session, open, on the same bid with the same note.
6. Press **Clock Out**. The review opens as it always has.
7. With the phone offline, press **Break** and then **Back to work**. Both are kept and both land in order when the signal is back.
8. Delete the ZZ Test sessions.

A salaried sample account shows no Break.

## What this card leaves alone

- **Pay.** No rule is added and none is changed.
- **The database.** No migration and no function.
- **A salaried person's day.** A set lunch for them is the two ranges of working hours.
- **A limit on breaks.** None is counted and none is refused.
- **Telling a break from any other gap.** See *What would change the answer*.
