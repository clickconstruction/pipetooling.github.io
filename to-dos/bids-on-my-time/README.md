---
name: "Hours and My time: the bids of a day as labels, not as a description"
number: 469
group: ready
status: asked 2026-12-01 by the owner with a picture of People → Hours · the clock-out list and the Hours row read in the code the same day · the card and the mock-up written · step 1, the kernel, is v2.9153 (2026-12-02) · the owner's answer the same day: the day is to look like the bids worked on in place of the office job · his second answer the same day: the times of the kept bids may ride with the kept list · step 2, the labels on People → Hours, is v2.9158 · step 2a, the stretches kept with the list, is v2.9160 with its migration · step 3's first piece, today's bids on My Time with a press that keeps the list, is v2.9165 · step 2b, the bar of the day under a session on People → Hours, is v2.9189 · step 3's second piece, the day's bids in the day editor, is v2.9194 · the person answered six calls on the rest of My time on 2026-12-03 · the Job Mode card's header counting the day's bids, with a press that opens the list, is v2.9282 · the week's office-job row on My time reading as bids is v2.9283 · the person answered six calls on a bid's own page and on Schedule and Dispatch on 2026-12-03, nothing of either built · step 5's chip seen on the live site 2026-12-07 by the walker of run 26, on a ZZ Test bid, a pass · step 6's Schedule look not made that day, since the one press that makes an Office block also puts the person on the real office job's team
summary: >
  An estimator's day is clocked to the office job, and the bids she worked on are written into that
  session's description. The owner wants the bids labelled on her time instead, in a way that
  shows something useful. The cause is small. The clock-out list of punch list #445 saves the
  day's bids two ways: as rows the app can read, and as lines of words in the session's note. People
  → Hours draws the note on one line, so the lines run together and off the edge, a tab's name
  reads as if it belonged to the next bid, and every bid says one minute. This card draws the rows
  as labels beside the hours, with what was done on each, a bar of where the bids fell in the day
  and an honest line of how much of the day the app saw. The note goes back to what a person
  typed. The session stays on the office job, so pay is not touched.
next: Step 6's Schedule look, which is owed to a person's own browser, signed in as themself. The app refuses the keep under Imitate, by the keep function's own rule, and no thread signs in as a ZZ Test person (the owner's pick of 2026-12-08). Step 5's chip passed on 2026-12-07. The looks of findings 1028 (v2.9518), 1031 (v2.9504) and 1034 (v2.9520) passed on 2026-12-08. Every step is merged and both migrations are pushed (2026-12-03). Then the Schedule's Day view as a follow-up. The person answered seven calls on 2026-12-03. My time is done.
size: M as a train of six (S · S · M · S · S · not sized); steps 1, 2, 2a and 2b and the first piece of step 3 are built
ver: v2.9290
blocker: Nothing.
opinion: build — the rows are saved already and read by the office already, and the line they are drawn as today tells a reader less than nothing
---

# Hours and My time: the bids of a day as labels (#469)

## The ask, in the owner's words

2026-12-01, with a picture of two sessions on People → Hours:

> add a punchlist card where right now we are adding jobs and estimates an estimator works on to
> the office role and detailing this in their description while we should instead be labeling the
> bid they are working on in their "my time section" and doing so in a way that shows useful data

And, a moment later, of the picture:

> that is from the view "https://clicktooling.com/people?tab=hours"

The picture shows one person's day as two sessions on *JP000 · Office*. After the job, each row runs on in one line: a bid, *1 minute, Followup*, the next bid, *1 minute, Followup*, and so on off the right edge of the screen.

## Where the line comes from

Read in the code on 2026-12-01.

**It is the clock-out list of punch list #445, drawn in the wrong place.** That card reads the bids a person worked on in a day from what the app already keeps, and shows them as a list at clock out. When the person presses to clock out, the list is saved two ways.

- **As rows.** `save_my_bid_day` writes one row a bid to `bid_day_entries`: the bid, whether it was kept or taken off, whether the app or the person put it there, the seconds it was seen, the tabs it was open on and the count of changes (`bidDayEntries` in `src/lib/clock/bidDay.ts`). The person, a dev, anyone with payroll access and the office read these rows.
- **As words.** `bidDayNote` in the same file writes one line a bid into the session's note: the name, a colon, the size, a comma, the tab. Its own comment says why: it is what the office reads beside the hours, in the place the typed note has always been.

**People → Hours draws the note as plain words.** `ClockSessionsTable.tsx` writes the note into one cell as it is, and a browser reads a line break in plain words as a space. So the lines join, and in the owner's picture they run on one line off the edge. Three things go wrong at once.

1. **A tab reads as the next bid's name.** A line ends in the tab, *Followup*, and the next line starts with a bid. Run together they read *1 minute, Followup BP486*.
2. **Every bid says one minute.** `bidDaySize` never says less than *1 minute*, so a bid that was open for ten seconds says it too. Eight bids at one minute each under a session of seven and a half hours reads as eight minutes of work.
3. **Most of the list cannot be read.** It runs off the edge, and the whole of it is only in a hover.

**The session is on the office job because a session takes one job.** A clock session names one job or one bid for all of its hours, and bid labor cost reads that. Card #445's sixth call was whether to split the hours across the day's bids. The owner's answer was no, since the sizes are too rough to turn into cost. This card does not reopen that.

**The person has no place of her own for it.** A salaried estimator has no clock out. Her sessions are made from the schedule, and the Dashboard shows her the My time card. Card #445 planned the list there as its fifth step, *the list on the My Time card, and where the office reads it beside the hours*, and that step is not built. This card is that step, drawn, with the Hours row beside it.

## The mock-up

[`mockup.html`](mockup.html). Today's row, the pick on People → Hours, what a label says, and the My time card. The labels can be pressed, and *All 9 bids* opens the rest.

**The mock-up is the look to build.** The owner's word of 2026-12-01 on the cards drawn that day is that a build should look like its drawing. Where the app's own rules and the drawing differ, the app's rules win, and the difference is said in the step's pull request: the theme's colours, the app's own chip and press styles, `ValueSentence` for a value inside a sentence, and the one colour a bid that the clock-out list already gives it (`BID_DAY_COLORS`).

| Step | Its drawing | What must match |
|---|---|---|
| 2 · the Hours row | section 2 | The row's first line is as today: the tick, the times, the length, the job. Under it, one sentence with its values apart: how many bids, how many changed and opened, and how much of the session the app saw. Then a bar the length of the session with a block a bid where it was in front, grey where nothing was seen, and the hours under it. Then the labels: the first three, and a press, *All 9 bids*, with the real count. A label is the bid's colour, its number bold, its name, and what was done. A pressed label opens one box under the labels with the bid, what was done on it and a press to open the bid. The note the person typed is last, after *She wrote:*. |
| 2 · a label | section 3 | Solid for a bid that was changed. Dashed for a bid that was opened and not changed. Marked *added* for one the person put there. A size only from five minutes up. A bid that became a job carries the job's number beside it. |
| 3 · My time | section 4 | The card's title and the day's length. The same bar. One row a bid with its colour, its number, its name and what was done at the right. The opened ones past the first few fold to one line. *Add a bid* under them. |

Made up in the drawing, and not to be copied: every person, bid, time and count.

## The pick

**The rows are drawn as labels. The note goes back to being a note.**

1. **Labels beside the hours.** Under a session on People → Hours, one label a bid, read from `bid_day_entries`. The first three show, most work first. One press opens the rest.
2. **What was done, in place of a minute.** A label says what the app saw: *priced*, *counted*, *follow-up*, *cover letter*, from the tabs the row already holds. A size joins it only from five minutes up, where it means something.
3. **One sentence that sums the day.** *9 bids. 2 changed, 7 opened. Seen in Bids for 1 hour 20 minutes of 7h 29m.* The last part is the honest one. It says how much of the day the list can speak for.
4. **A bar of the day.** The session's length, with a block where each bid was in front and grey where the app saw nothing. The clock-out list draws this bar today (`BidDaySegment`). The office has never seen it.
5. **Opened is not worked, and looks different.** A bid that was changed is a solid label. A bid that was only opened is a dashed one. Seven bids opened on Followup for a few seconds each is a person working a call list, and the row should read that way.
6. **A press on a label says what was done on that bid,** and opens it.
7. **The note is what she typed.** `bidDayNote` stops writing the list. The clock-out sheet still shows the list and still saves it. What changes is that the words in the note are a person's again.
8. **The same on My time.** The Dashboard's My time card carries the day's bar and its bids, for the person. It is where a salaried estimator sees and corrects her day, since she has no clock out.

The session stays on the office job. Nothing about pay, hours or bid cost changes.

## Is this the best we can do?

Four other ways were weighed.

- **Make the note wrap.** One line of CSS, and the lines would stand one over the other. It mends the run-together and leaves the rest: *1 minute* on everything, no sign of how much was seen, and a list of words where a reader wants to press a bid. It is worth doing only as a stopgap, and step 2 replaces it.
- **Put the session on the bid, not the office.** It is what *labelling the bid* could mean. A day holds nine bids and a session holds one job, so it would mean nine sessions a day or one bid picked for all of it. The owner already answered this on card #445: the hours do not split. A label is how a session names nine bids without pretending to cost them.
- **Split the hours across the bids by the sizes.** It would give a cost a bid, which the Bids page wants. The sizes cannot carry it. On the day in the owner's picture every bid in view says one minute, under a session of seven and a half hours.
- **Show it only on a bid's own page, as time spent on it.** That is a good reading of the same rows, and it answers another question: what has this bid cost us. It belongs on the bid. It does not tell the office what a person's day held.

Three things this card does not claim.

- **It cannot say where the rest of the day went.** The app sees a bid when it is in front on the Bids page. Counting in CountTooling and looking over the Bid Board are not seen. Card #445's fourth and sixth steps are those two, and they are still to build. Until then most of an estimator's day is grey, and the sentence says so.
- **A size is still rough.** From five minutes up it is rounded to five. It is not a figure to bill by or to judge a person by.
- **A label is what the person let stand.** She can take a bid off at clock out with no reason asked. The label shows the list she kept.

## The calls, each with a pick

1. **What the job reads beside the labels.** Answered by the owner, 2026-12-02, in his words: *We have the option for a user to clock in and out of bids instead of officr, what I would like is their schedule to look more like all those bids they are working on instead of 000 office*. So the card's first pick, that the row still says *JP000 · Office*, is not what is built. A session that sits on the office job, or on no job, and whose day has kept bids says *Bids · 9* in the job's place, and its labels follow. The office job is a hover away. A session on a job in the field keeps its job, and one clocked onto a bid already names its bid. It is how the day looks: the session stays on the office job in the database, and pay, approval and cost read it as before. Whether the hours themselves should move onto the bids is asked back, with the pick that they do not, since the owner's answer on #445 was that a day's hours do not split.
2. **A session written before this ships.** Its note already holds the list as words. The pick: where a session has rows in `bid_day_entries`, the row draws the labels and shows only the part of the note the list did not write. Nothing in the database is rewritten.
3. **How many labels show.** The pick: three, most work first, then one press for the rest. A day of nine labels on every row would bury the hours.
4. **Whether a lead sees them.** The pick: no, as today. `bid_day_entries` is read by the person, a dev, payroll and the office, the owner's answer on card #445.
5. **A day in two sessions.** The picture has one day cut in two, and the same list on both rows. The pick: each session shows the bids that fell inside its own hours, from the same bar, and a bid the person added by hand shows on the day's last session.

## The calls on the rest of My time (the person, 2026-12-03)

The card drew none of the steps left, and its one rule was *kept* bids. Six calls were put to the person, each with a pick, and they pressed an answer to each.

| The call | The answer |
|---|---|
| J1. What the Job Mode card's header shows while a person is on the clock on the office job. A list is kept at clock out, and the card then shows no session, so the *kept* rule would almost never change it. | **The bids of the day so far**, from the person's own list, kept or not. *Bids · 3* where the job's name was, and *On JP000 · Office* under it. With no bid yet it reads as before. |
| J2. Which bids count in that number. | **The bids the person changed**, the number clock out offers to keep. A kept list wins once there is one. |
| J3. A press on it. | **It opens the list**: *Your bids today* in a window over the card, with **Keep my list**. The pick put was no press. The person chose the press. |
| W1. What the week's office-job row on My time says. It is one row a job for the whole week, opened to the notes typed that week. | **Its label reads *Bids · 7*** with the office job on hover. Opened, it shows the typed notes with their hours as today, and one line of labels above them. **No hours on a bid**: that is punch list #475's question. |
| W2. A week where only some days kept a list. | **The row reads as bids when any of its days kept a list**, and counts the bids of those days. |
| W3. Punch list #473's gap line on the week's list. | **Not drawn there.** The week's list holds no two sessions side by side. #473's line about it is closed. |

## The calls on a bid's own page and on Schedule and Dispatch (the person, 2026-12-03)

Both steps were walked in the code first. Six calls were put to the person, each with a pick, and they pressed an answer to each.

**What the walk found.**

- There is no page for one bid. A bid opens inside the Bids page's tabs. The History window already says who did what and when for one bid, and it opens from the bid's title on every tab.
- Schedule and Dispatch draw schedule blocks, which are the plan. They never draw a clock session. A weekday office block is made for each person on the office roster.
- A kept list exists only after a day's clock out. So only a day already past, or today once the list is kept, can read as bids.
- The kept list's read rule lets a person read their own days and lets the office read everyone's: a dev, a controller, an assistant, and a master with pay access. An estimator, a superintendent and a master without pay access read only their own.

| The call | The answer |
|---|---|
| V. Who sees the bids another person kept, on a bid's page and on the Schedule. Both are open to people the read rule leaves out. | **Everyone who can open the page.** The pick put was to leave the rule. The person chose the wider read. It is a change on the database, so each step starts with a migration and a push. |
| B1. Where a bid shows who had it in front. | **The History window**, as its own chip, *On the clock*. |
| B2. What a line says. | **The person, the day, what was done, and the size the app saw** from five minutes up: *Dana Whitlock · Tue 1 Dec · changed · 50 min seen*. No hours on the clock, which is punch list #475's ground. |
| S1. Which pages. | **The Schedule page and Dispatch Mode's Schedule tab.** Not Job Mode's own schedule, and not a person's schedule on their sheet. |
| S2. An office block on a day whose bids were kept. | **Its title reads *Bids · 9*** where the office job stood, with the office job on hover. **A press on the block shows the labels.** No label is drawn in the cell. |
| S3. A block on a day with no kept list. | **It reads as the office job, as now.** The app does not guess a day's bids. |

**Chosen with the calls and not put as calls, to be read by the person.**

- The wider read is one read function a page, never a wider rule on the table. One answers a bid's lines to whoever can open that bid. One answers the kept bids of people and days to whoever can open the Schedule.
- Neither read hands out the times of day a bid was in front. Those stay with the office, as the yes on People → Hours had it.
- A bid a person took off their list is not shown. On a bid, the newest day is first and a press on a line opens nothing.
- A kept day with no office block draws nothing on the Schedule, since those pages draw blocks.

## Where it plugs in

Almost all of it is client code. No table is new. The card first said one read might need a wider door, and step 1 checked it: the kept rows hold no times, so step 2a adds one column to `bid_day_entries` and `save_my_bid_day` takes it (*Where it stands*).

| File | What it holds | What changes |
|---|---|---|
| `src/lib/clock/bidDay.ts` | the day's read, the list, the bar's blocks, a row's line, the size and `bidDayNote` | step 2a: a bid's stretches ride with its row · step 2: `bidDayNote` writes what the person typed and no list |
| `src/lib/clock/bidDayLabels.ts` and its test | built in step 1 (v2.9153) | from a day's kept rows and a session's hours, the labels in order, what each says, the one sentence with its values marked, and the bar. A size under five minutes is not said on a label. `bidDayTypedNote` reads a note without its list. Pure |
| `src/lib/clock/bidDayIo.ts`, `get_my_bid_day`, `save_my_bid_day`, `bid_day_entries` | the person's own day, and the kept rows the office may read | step 2a: a column for a bid's stretches, written at clock out · step 2: the read of other people's kept rows for the days on screen, one read for the page |
| `src/components/clock-sessions/ClockSessionsTable.tsx` | a session's row on People → Hours, with the note in one cell | step 2: the labels, the sentence and the bar under the row |
| `src/hooks/useClockOutBidDay.ts`, `src/components/ClockInOutButton.tsx` | the clock-out sheet, and `noteWith`, which joins the list to what she typed | step 2: the session's note is what she typed. The sheet still draws the list and still saves it as rows |
| `src/components/dashboard/DashboardMyTimeCard.tsx`, `DashboardMyTimePicture.tsx`, the day editor under `src/components/my-time-day-editor/` | My time, for the person | step 3: the day's bar and its bids, with *Add a bid* and a way to take one off |
| `to-dos/clock-out-bids-of-the-day/README.md` | card #445, whose fifth step this is | a line that says so |
| `src/content/help/` | the guides for Hours, for My time and for the clock-out list | steps 2 and 3 |

## The plan

Smallest first. Each step is one pull request with its release note and its fragment.

1. **The kernel (S). Built, v2.9153.** `bidDayLabels.ts` with tests. Nothing new on screen.
2. **The stretches, kept with the list (S). Step 2a. Built, v2.9160.** One column on `bid_day_entries` for where in the day each bid was seen, and `save_my_bid_day` taking it from the clock-out sheet. Nothing new on screen. A migration, pushed right after its merge.
3. **The labels on People → Hours, and the note is a note again (M). Step 2. Built, v2.9158.** The row's sentence, bar and labels, the pressed label's box, and a session written before this step drawn without its list of words. `bidDayNote` writes no list from here, so a new session's description is what the person typed. The bar turned on with step 2b (v2.9189), once step 2a's column was on prod.
4. **My time (S).** The bar and the bids on the Dashboard's card, and in the day editor.
5. **A bid's own page (S).** The same rows read the other way: who had this bid in front, and on which days. It is the fourth way weighed above, and it is here so it is not lost.
6. **The Schedule and Dispatch pages (not sized).** The owner, 2026-12-02, asked how far *their schedule* reaches: *Also the Schedule and Dispatch pages*. A day on the office job that kept bids is to read as those bids there too. Not started, and not walked in the code yet.

## How to verify

On a ZZ test bid and a test login. A real person's session is not changed.

- After step 2a, clock out with two bids on the list. `bid_day_entries` holds two rows, each with its stretches.
- After step 2, clock out with two bids on the list and nothing typed. The session's note is empty, and its row on People → Hours shows two labels and no run of words. A session from last week shows its labels too, and its note without the list.
- A bid opened for ten seconds is a dashed label with no size.
- The sentence's minutes are the sum of the bar's blocks, and never more than the session.
- A lead signed in sees the hours and no labels.
- Opening People → Hours for a week adds one read for the labels, not one a row: count the requests for ten seconds after it has drawn.

## Where it stands

**Step 1 is built (v2.9153, 2026-12-02).** The kernel and its tests. No screen reads it.

Two things changed from the first plan while building it.

- **The note changes with the labels, not before them.** The first plan stopped the clock out writing the list into the note in step 1. Between that and step 2 the office would have read an empty note with nothing in its place. So `bidDayNote` changes in the step that draws the labels.
- **The bar needs the day's stretches kept.** The card said to check whether the bar could be drawn from the rows the office reads. It cannot: `bid_day_entries` holds a bid's rough seconds, its tabs and its count of changes, and no times. The times are in `user_bid_activity`, which the office does not read and this card leaves alone. So step 2a keeps the stretches with the list the person hands in at clock out. A day kept before step 2a draws its labels and no bar, and its sentence says *about … that day*.

**Step 2 is built (v2.9158, 2026-12-02).** People → Hours draws a session's labels where its note was, in its Active, Pending and Approved lists: the sentence, the first three labels and the press for the rest, a pressed label's box with *Open the bid*, then the note as *Dana wrote:*. The mock-up says *She wrote:*, and the screen says the person's first name, since the app does not know a pronoun. On the office job the job's place says *Bids · 9*. The clock out writes no list into the note, and a failed save of the list now says so in a toast. The search of the list finds a session by a bid on its labels. A rejected session keeps its note as it was written.

- **No bar in that step.** The read behind the labels left the stretches out until step 2a's column was live, so a row drew its labels on the day's last session and its sentence said *about … that day*. Step 2b turned the bar on.
- **One read, counted.** The section reads the kept rows once for its three lists together, then the bids' names and the office job's id, and only when a row came back.

**Step 2a is built (v2.9160, 2026-12-02).** `bid_day_entries.seen` and `save_my_bid_day` taking it (`20261202123544_bid_day_entries_seen.sql`), and the clock-out sheet sending each kept bid's five-minute stretches. Nothing on screen changes with it.

- **The owner's answer.** On 2026-11-25 he picked that the office reads the kept list and not the trace of when a bid was in front. A column of times on the kept list is a slice of that trace, so it was asked before the push. Shown the pick *Yes: the times of the kept bids ride with the kept list* beside that earlier answer, he typed: *h3 its pick*. The earlier answer is narrowed for kept bids alone. Asked once more the same day, before the migration merged, as *may the office read what time of day each kept bid was in front?*, the person typed: *Yes, H3 stands*.

**Step 2b is built (v2.9189, 2026-12-02).** The read behind the labels takes `bid_day_entries.seen` (`bidDaySeenFromDb`), so a day kept since v2.9160 draws its bar under each session, says *Seen in Bids for … of …* in its sentence, and shows each bid on the session whose hours it fell in. A day kept before v2.9160 draws as it did, with no bar. It merged after the migration was on prod, since the read names the new column.

**Step 3's first piece is built (v2.9165, 2026-12-02).** The Dashboard's My Time section has *Your bids today* on the current week, for the person and for the roles that work on bids: the clock-out list as it is, with its strip of the day, and *Keep my list · N bids*. It is closed until pressed and reads the day when it opens. The strip is the person's own trace, which they read already. A salaried estimator keeps the day's list there. A bid is added from the board's chips. The search for any bid stays on the clock-out sheet for now.

**Step 3's second piece is built (v2.9194, 2026-12-02).** The day editor, opened from My Time or from People → Hours, draws the day's kept list above its timeline: the sentence, the bar and the labels (`MyTimeDayBids`). A pressed label says what was done and has no *Open the bid*, since leaving the window would drop an edit. On a person's own day the read is made only for the roles that work on bids. The session's job still reads as the office job there, since the job is a field a person can change.

**The Job Mode step is built (v2.9282, 2026-12-03).** While the clock is on the office job, or on no job, the Job Mode card's header reads *Bids · 3 ›* where the job's name was and *On JP000 · Office* under it, for the roles that work on bids (`lib/jobMode/jobModeBids.ts`, `useJobModeBids`, `JobModeBidsPress`). The number is the clock out's own count of the day so far. A press opens *Your bids today* in a window, read when it opens, with **Keep my list · N bids**. The window is the one *Done for the day* opens (`BidDayKeepWindow`), with its own words.

- **What it reads.** The office job's id once, and the person's own day when the card draws, after a clock press and after the window closes. Nothing is read for a session on a job in the field or on a bid, or for a role that does not work on bids. A read that fails leaves the job's header.
- **Chosen in the build, to be read by the owner.** The count is as fresh as the card's last read: it does not tick while the card sits open. The line *Not on today's schedule* stays under it where it stood before. A job whose papers are still owed keeps its masked header. The window takes the cursor when it opens and gives it back when it closes, and that now holds for *Done for the day*'s window too.
- **A words mend that rode with it.** My time's *Your bids today* said *or say what you did below* on an empty day, and nothing is below there. An empty list now names a note only on the clock out's sheet (`bidDayEmptyWords`).

**The looks owed, none made.** View as keeps no bid trace, so each needs a real sign-in as a ZZ Test person who works on bids. That sign-in is the person's call and is open with them.

1. *The Job Mode header (v2.9282).* Job Mode on, at 375 wide and at a desk. Clock in on the office job. The header names the office job. Open a ZZ Test bid on the Bids page, change one thing, and go back to the Dashboard. The header reads *Bids · 1 ›* with *On* and the office job under it.
2. Press it. *Your bids today* opens over the card with the ZZ Test bid ticked, and the cursor is in the window. **Close** closes it and the cursor is back on the press.
3. Press it again, then **Keep my list · 1 bid**. A green note says the list is kept. `bid_day_entries` holds one row for the day.
4. Clock in on a ZZ Test job in the field: the header names that job and no count shows.
5. On the Dashboard's My Time, on a day with no bid, *Your bids today* no longer says *or say what you did below*.
6. Delete the ZZ Test sessions and the kept row, or name them in the note.
7. *Still owed from before:* the clock-out list with two bids (F469-2), step 2a's rows with `seen` pairs, step 2b's bar under a session on People → Hours (v2.9189), and the day editor's block (v2.9194).

**The week's row is built (v2.9283, 2026-12-03).** In My time's *This week detail* and *Last week detail*, the office job's row reads *Bids · 7* when any of its days kept a list, with the office job on hover. It counts the bids kept on the days the row covers. Opened, it draws one line of labels above the notes: the first three, then *All 7 bids*. A label is the bid's colour, its number, its name and what was done, solid for a changed bid and dashed for an opened or added one. **No label carries hours**, and the notes keep their hours as before (`lib/dashboard/myTimeWeekBids.ts`, `useMyTimeWeekBids`, `MyTimeWeekBidLabels`).

- **What it reads.** The office job's id once, and only when a session of the two weeks sits on a job. Then, only when one sits on the office job, one read of the person's kept rows for both weeks and the names of their bids. On a person's own section the reads are made only for a role that works on bids. On another person's section the row policies decide, as on People → Hours.
- **Chosen in the build, to be read by the owner.** A label on this row is not a press: the bid opens from People → Hours and from the Bids page. What was done on a bid reads from the day that gave it the most time. A note that an old clock out filled with the list shows only its typed part, and notes that then read the same are one line with their hours added. The *No job or bid* row is left as it is.
- **With this, My time is done.** The gap line is not drawn on the week's list, by the answer to W3.

**The look owed for the week's row, not made.** It needs a day with a kept list on the office job, so the same real sign-in as the looks above, or a read-only look at a real estimator's week by the dev on People, if the person allows it.

1. Dashboard, My Time, **This week detail**. The office job's row reads *Bids · N*. Hold the pointer on it: the office job's name shows.
2. The row is open. One line of labels sits above the notes, three at most, then **All N bids**. Press it: every label shows, and the press reads **Fewer**.
3. No label shows hours. The notes under the labels keep their hours, and the row's total is the week's hours on the office job.
4. A week with no kept list still reads as the office job. At 390 wide the labels wrap and nothing scrolls sideways.

**Step 5's client is built (v2.9288, 2026-12-03).** The History window has the chip **On the clock** when the bid has a kept day the reader can read: one line a person a day, the person, the day, what was done and the size the app saw from five minutes up, the newest day first (`lib/bids/bidOnTheClock.ts`, `loadBidOnTheClock`, wired in `BidHistoryWindow`). A press on a line opens nothing, and a bid taken off a list is not read.

- **The read rule is its own PR (v2.9287, #10780), merged and pushed on 2026-12-03.** The person answered *Everyone who opens the page* and then *No, show everyone* on the times of day. So the wider read is one more row rule on the kept list, `bid_day_entries_select_by_bid`, and not a read function a page: the two lines under *Chosen with the calls* above that say a read function and no times of day no longer hold.
- **Before that push** a person sees their own days on a bid and the office sees everyone's. **After it** whoever can open the bid sees every person's kept days on it. The client is the same either way.
- **Chosen in the build, to be read by the owner.** The chip is drawn only when a row came back, as a tab's chip is. What was done is the word People → Hours says for that day: *priced*, *counted*, *opened*, *added*. The day reads *Tue, Dec 1*, with the year once it is another year. A count under the list says the days and the people. A bid adopted into this one does not bring its kept days. A failed read leaves the chip out.

**The look owed for the chip: made on 2026-12-07, a pass.** It is under *Run 26's looks*.

1. Keep a list with a ZZ Test bid on it. Open the bid, press **History**, then **On the clock**.
2. One line reads the person, the day, what was done, and a size only from five minutes up. **All** brings the changes back.
3. After #10780's push, a second ZZ Test estimator opens the bid and reads the first person's line.

**Step 6 is built in two PRs (v2.9289 the read, v2.9290 the screens, 2026-12-03).** A seventh call was put first, S4: a superintendent opens the Schedule and reads no bid, so no row rule hands them a kept row or a bid's name. Shown that, the person pressed **Count and labels**. So one read function, `list_schedule_bid_days` (`20261203173245_schedule_bid_days.sql`), answers the kept bids of a person with an office block that day to the five roles the Schedule opens for: a bid's number, its name, whether it was changed or added, and one tab. No size and no time of day.

- **The screens.** On the Schedule's People view, desktop and phone, and on Dispatch Mode's Schedule tab, an office block on a kept day reads *Bids · N* with the office job on hover. A press opens the day's labels in a window, with **Open the office job** behind them (`lib/schedule/scheduleBidDays.ts`, `useScheduleBidDays`, `ScheduleBidDaysContext`, `ScheduleBidDayWindow`).
- **Chosen in the build, to be read by the owner.** The press that opened Job Detail on an office block now shows the labels first. On a phone an editor's tap still opens the block's sheet, and the labels are behind **Open the job**. The Schedule's Day view is not changed: a follow-up. Job Mode's own schedule reads none, by S1.
- **Order on prod.** The read's migration was pushed on 2026-12-03, before the screens' PR merged, since the screens call a function only that migration creates.

**The look owed for step 6, not made.** A real sign-in as a ZZ Test person who works on bids and is on the standing office schedule, to keep a list. Then a dev or a ZZ Test superintendent reads the Schedule: *Bids · N* on the Office block, the labels on a press, the office job one press further, the same on Dispatch Mode's Schedule tab.

**Left:** the two looks, and the Schedule's Day view as a follow-up.

**Other places that draw a session's note** still show a list written before v2.9158 as words: the pending cell's popover, the approvals queue, Align, the week's sessions window, the match window and the Dashboard's My Team. A follow-up, not this card's train.

## What this card leaves alone

- Card #445's clock-out list, its strip, its two shelves and how it is saved. This card changes what its note says and nothing else of it.
- Which job a session is on, how hours are approved, and pay.
- Bid labor cost, which reads the session's one job as it does today.
- The trace under the list, `user_bid_activity`, and who may read it.

## Run 26's looks (2026-12-07)

Made by the browser walker of run 26 on the live site, signed in as a ZZ Test estimator of its own, and the person archived after.

- **Step 5's chip (v2.9288): a pass.** On a ZZ Test bid's **History**, the chip **On the clock** drew its line of words on what a line means, then the ZZ Test person, the day and *counted*, and *1 day kept.*
- **Finding 1028, mended in v2.9518.** Run 27's walker kept one bid as two people on one day, and the count under the list read *2 days kept by 2 people.* The person's answer on 2026-12-08: the pick stands. The days are counted apart from the lines, so it reads *1 day kept by 2 people.* Its look is owed: the same road.
- **Step 6's Schedule (v2.9289, v2.9290): not made.** The look wants *Bids · N* on the person's Office block. The person had a kept day and no block, and a kept day with no block draws nothing on the Schedule. The one press that makes a block, **+ Add job** on My Schedule, also puts the person on the office job's team, and the office job is a real job. Nothing was pressed.
- **Asked of the person, not answered yet.** May a ZZ Test person be put on the office job's day for one look, with the block and the team row taken off after? The walker's pick is yes.
- **Asked of the person too, on the same ground.** A bid read in the Bid Board's own panel sends no beat, so **Your bids today** said the app saw no bid. The same bids opened on **Counts** were seen. The walker's pick is to count a bid whose panel is open on the Bid Board and Followup. The person's answer on 2026-12-07: the pick stands. Built as v2.9490, and its look is owed: open a bid on the Bid Board for over a minute, and **Your bids today** names it.
