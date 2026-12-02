---
name: "Hours and My time: the bids of a day as labels, not as a description"
number: 469
group: ready
status: asked 2026-12-01 by the owner with a picture of People → Hours · the clock-out list and the Hours row read in the code the same day · the card and the mock-up written · step 1, the kernel, is v2.9153 (2026-12-02) · nothing on screen yet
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
next: Step 2a. The day's stretches kept with the list at clock out, one column on bid_day_entries and save_my_bid_day taking it, so the office's bar has times to draw. Then step 2, the labels on People → Hours.
ask: owner · decide · When a day's bids are labels, should a session still say JP000 · Office beside them, or say Bids?
size: M as a train of five (S · S · M · S · S); step 1 is built
ver: v2.9153
blocker: Nothing. The one call is how a word reads, and either answer is the same work.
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

1. **What the job reads beside the labels.** This is the card's `ask`. The pick: it still says *JP000 · Office*, since that is the job the hours are paid and costed under, and a reader checking hours needs it. The other answer: it says *Bids*, with the office job a hover away, which reads better and hides what pay reads.
2. **A session written before this ships.** Its note already holds the list as words. The pick: where a session has rows in `bid_day_entries`, the row draws the labels and shows only the part of the note the list did not write. Nothing in the database is rewritten.
3. **How many labels show.** The pick: three, most work first, then one press for the rest. A day of nine labels on every row would bury the hours.
4. **Whether a lead sees them.** The pick: no, as today. `bid_day_entries` is read by the person, a dev, payroll and the office, the owner's answer on card #445.
5. **A day in two sessions.** The picture has one day cut in two, and the same list on both rows. The pick: each session shows the bids that fell inside its own hours, from the same bar, and a bid the person added by hand shows on the day's last session.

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
2. **The stretches, kept with the list (S). Step 2a.** One column on `bid_day_entries` for where in the day each bid was seen, and `save_my_bid_day` taking it from the clock-out sheet. Nothing new on screen. A migration, pushed right after its merge.
3. **The labels on People → Hours, and the note is a note again (M). Step 2.** The row's sentence, bar and labels, the pressed label's box, and a session written before this step drawn without its list of words. `bidDayNote` writes no list from here, so a new session's description is what the person typed.
4. **My time (S).** The bar and the bids on the Dashboard's card, and in the day editor.
5. **A bid's own page (S).** The same rows read the other way: who had this bid in front, and on which days. It is the fourth way weighed above, and it is here so it is not lost.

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

**Left, in order:** step 2a (the column, with its push), step 2 (People → Hours, and the note), My time, a bid's own page. The owner's call 1, what the job reads beside the labels, is asked and decides only the job's words on the Hours row.

## What this card leaves alone

- Card #445's clock-out list, its strip, its two shelves and how it is saved. This card changes what its note says and nothing else of it.
- Which job a session is on, how hours are approved, and pay.
- Bid labor cost, which reads the session's one job as it does today.
- The trace under the list, `user_bid_activity`, and who may read it.
