---
name: "A day on the office job that kept bids: its hours split onto those bids, so a bid shows what it cost to bid"
number: 475
group: waiting
status: asked 2026-12-02 by the owner, answering card #469's question · what clocking onto a bid does today read in the code the same day · the first call answered by the person on 2026-12-02: only the hours seen move to a bid · calls 2 to 5 answered by the person the same day: an opened bid takes its time, a bid added by hand takes an even share, the split reaches back, and a salaried estimator follows the same rule · asked how call 3 sits with call 1, the person asked for the best way to fit how a day on bids really goes, so nothing of the split is built until a plan has been put to them · the plan was put on 2026-12-03 as three ways on one made-up day with eight calls, and the person answered all eight · the same day they said build after card #469's steps, and answered seven more calls on two sheets · step 1 of six, the said time's column, is v2.9299, pushed the same day · step 2, the clock-out list's press, is v2.9300 · step 3, the read function, is v2.9302, armed on 2026-12-04 while the person was away on the pick of the session that built it (the new schema, and a digital twin answered nothing), both theirs to overrule by one more migration, pushed and read back the same day · step 4, a bid's hours on the chip, the Labor tab, Bid Costs and Pricing, is v2.9308 · step 5, People → Overhead counting the split as bid labor, is v2.9311 · step 6, the salaried path, was walked on 2026-12-04 and is not built: four calls are put to the person · on 2026-12-09 the owner asked for the whole clocked day sized over its bids in the day's window, and took seven picks · the first step of that ask, the spread and its drawing, is v2.9630 · the second, the person's correction, is v2.9631 for the place it is kept and v2.9632 for the press in My Time · the third, the takeoff tool's time, has this app's door as v2.9633, pushed and deployed on 2026-12-10, and waits on the takeoff tool's own half · a mend on 2026-12-10 (v2.9652): the day's window scrolls as one, and each session's line is short · 2026-12-16: step 6 held until a salaried person keeps a bid list
summary: >
  An estimator's day is clocked to the office job, so its hours are overhead. The bids of that day
  are kept as a list (card #445) and drawn as labels (card #469), and the list gives a bid no
  labor cost. The owner wants to know what a bid cost to bid. Clocking onto one bid already does
  that for the session. This card does it for a day on the office job: the hours are shared over
  the bids the person kept, by the time the app saw each one. Pay and approval do not change.
  Cost reports do: overhead goes down and bid labor goes up. The weak point is the part of the
  day the app did not see, and the rule for those hours is the first call.
next: The takeoff tool's own half of the door, in CountTooling's repository, which starts on the owner's word: its server sends the beat that this app's door (v2.9633) takes in. Step 6 is held until a salaried person keeps a day's list. Still owed: whether the new schema and the twin's answer stand. On 2026-12-09 the owner chose to keep both rules for quiet time, the window's and the cost's, until the corrections show which guesses better. Steps 1 to 5 are built. The looks wait on a real sign-in as a ZZ Test person who works on bids.
ask: owner · look · When step 2 is live, add a bid by hand at clock out and say whether the four presses are the right ones.
size: L as a train of six (S the said time's column · S the clock-out list's press · M the read function with the split · M the chip, Labor, Bid Costs and Pricing · S People → Overhead · M the salaried path)
blocker: Steps 1 to 5 are built, pushed and live. Step 6 waits on a salaried person keeping a day's list, and the looks wait on a real sign-in as a ZZ Test person who works on bids.
opinion: build to the answers — the bid in hand keeps the clock, worked out in one read function when a cost is read, so no day on prod is rewritten and the rule can still be tuned by one more migration
---

# A day's office hours split onto its bids (#475)

**Answered · 2026-12-16.** Step 6, the salaried path, is held until a salaried person keeps a day's list, on the word of the person at the keyboard on 2026-12-16, *All as recommended*, to the decision list of that day. Its other three calls come back with it.

## The ask

Card #469 asked the owner whether a day's hours are split onto its bids, or whether the labels are a look only. The answer, typed on 2026-12-02:

- *I want to say hours of such a day are split onto its bids, but it might be because I misunderstand some things, I was under the impression marking that you are working on a bid instead of the office allows us to record how much time is being spent per bid and therefor we can identify the cost to bid.*

Shown the choice again with what the split would touch, the owner took the pick: card #469 stays a look, and the split is this card, with the rule for the unseen hours put to them first.

## What is true today

Read in the code on 2026-12-02.

- **The impression is right for a session clocked onto a bid.** A session with a bid on it gives that bid its share of the day as labor, at the person's wage. `sync_crew_bids_from_clock` writes the day's share to `people_crew_bids`, and `loadTeamLaborDataForBids` in `src/utils/teamLabor.ts` costs it for the Bid Costs tab.
- **It is not true for a day on the office job.** That session is overhead. The list of bids kept at clock out (`bid_day_entries`, card #445) is read by the office and drawn as labels on People → Hours (card #469). It gives a bid no labor cost.
- **An estimator's day is nearly always the second kind.** One clock in to the office job, many bids opened through the day. Nobody clocks in and out a bid at a time, and card #445 was built so that nobody has to.

## What the split would do

For a day on the office job with a kept list, share the session's hours over the kept bids, by the seconds the app saw each bid in front. Each bid then carries that labor at the person's wage, as a session clocked onto it would.

- **Pay does not change.** The session stays on the office job, with its hours and its approval as they are.
- **Cost reports change.** Overhead labor goes down by the hours that move, and each bid's labor goes up.
- **It needs a change in the database.** Walked on 2026-12-03 and answered: a reading of the kept list when a cost is read, through one new read function, with no row written. See *The plan and the answers*.

## The calls

1. **The hours the app did not see. Decided 2026-12-02: only the hours seen move to a bid, and the rest stay overhead.** It was put to the person as call A9 on the run's sheet, with the first choice below marked as the pick. Their words on the sheet: *every other A call is correct*. So the pick stands. The app sees a bid while it is open on the Bids page. Counting in CountTooling and looking over the Bid Board are not seen (card #445's fourth and sixth steps, still to build). So most of a day can be grey. The choices:
   - **Only the hours seen move to a bid, and the rest stay overhead.** Every figure is one the app can show its reason for. A bid's cost reads low, and says so. This is the pick of the session that wrote the card, and the person's answer.
   - **The whole day is shared in the proportions of what was seen.** No hour is left as overhead on such a day. A bid that was open for ten minutes in a day of counting another bid elsewhere takes hours it did not have.
   - **The person says.** The clock-out list asks for a share a bid. It is the most exact and the most to ask of a person every day.
2. **A bid opened and not changed. Decided 2026-12-02: it takes its time.** The person's words on the question card: *It takes its time*. A kept bid that was only opened takes the time the app saw it in front, like any other.
3. **A bid the person added by hand. Decided 2026-12-02: an even share.** The question: *what does a bid take that the person added to the day's list by hand, which has no time the app saw?* The person pressed *An even share*, described to them as *It takes an even share of the day's seen time.* It was not the pick of the session that asked, which was that it takes nothing.
   - **Asked how it sits with call 1, the person reopened the rule.** Call 1 says only the hours the app saw move to a bid, so the question was put: *Say a day's bids were seen for two hours in all and one more bid was added by hand. Where does the added bid's share come from?* Two ways were offered: out of those two hours, or on top of them. They chose neither and typed, word for word:
     > On top of them in the sense that if someone is clocked in for 5 hours as "office" and two hours the app already associates with bids, and the person adds an aditional two bids, those last three hours are split between those bids
     >
     > but now thinging about this, what tends to happen is someone works on one bid at a time but sometimes has to jump to anwser questions about other bids, so perhaps we need to look at the best way to accommodate this
   - **What follows, and nothing more is read into it here.** The first paragraph moves hours the app did not see onto bids added by hand, which is not call 1 as it was held. The second asks for the best way and picks none. So nothing of the split is built until a plan has been put to them: two or three ways, each drawn on one made-up day, with a pick marked. Call 1 and call 4 wait on that plan too.
4. **Days before this is built. Decided 2026-12-02: reach back.** The question: *what happens to the days already kept before the split is built?* The person pressed *Reach back*, described as *The split covers every kept day since the Clock out list began.* It was not the pick of the session that asked, which was to start on the day it ships.
   - **Their yes covers the rule, not a write.** Reaching back changes cost figures people have already read. It is made either by a write over the kept days on prod, or worked out when a cost is read with nothing rewritten. Which one is not known until the code is walked, and it is put to the person before any write on prod.
5. **A salaried estimator. Decided 2026-12-02: the same rule.** The person's words: *The same rule*. It is built as a second step, after the hourly path is walked and built. Their hours come from the salaried workday, not a session, and that path is not walked yet.

## The plan and the answers (the person, 2026-12-03)

The plan drew three ways on one made-up day and put eight calls, each with a pick. The person pressed an answer to each. **The answers are to the plan. Nothing is built, and no write on prod has a yes.**

**The made-up day.** An estimator is on the office job from 8:00 to 12:00 and from 1:00 to 5:00. The app saw 3 h 40 of the 8 hours. She worked two bids in turn, answered a question on a third, and took a phone call on a fourth that she added by hand. What really happened: 3 h 50, 2 h 45, 10 min, 15 min, and 1 hour on no bid.

| The way | First bid | Second bid | The question | The call, by hand | Overhead |
|---|---|---|---|---|---|
| What really happened | 3 h 50 | 2 h 45 | 10 min | 15 min | 1 h 00 |
| 1. Only what the app saw | 1 h 30 | 2 h 00 | 10 min | nothing | 4 h 20 |
| 2. The rest to the bids added by hand | 1 h 30 | 2 h 00 | 10 min | 4 h 20 | nothing |
| 3. The bid in hand keeps the clock, as put with 30 minutes and a 15-minute jump | 3 h 30 | 2 h 30 | 10 min | 15 min | 1 h 35 |
| **3 as answered**, to the clock's stop, a jump being a bid opened and not changed | **3 h 40** | **3 h 30** | **10 min** | **15 min** | **25 min** |

| The call | The answer |
|---|---|
| P1. The way. | **The bid in hand keeps the clock.** A person works one bid at a time. Time the app did not see belongs to the bid in hand. A jump to another bid takes its own minutes and the clock goes back. |
| P2. How long a bid in hand keeps the clock when nothing more is seen. | **To the clock's stop.** The pick put was 30 minutes. On the made-up day the last 90 minutes, email and filing among them, land on the second bid. |
| P3. What counts as a jump. | **A bid opened and not changed.** The pick put was a bid seen for under 15 minutes. |
| P4. A bid added by hand. | **The clock-out list asks *About how long?*** with four presses: 15 min, 30 min, 1 hour, 2 hours. It starts on 15 minutes. The time comes out of the time the app did not see. This takes the place of call 3's even share. |
| P5. Days kept before the times of day were kept, which is before 2026-12-02. | **Seen time only, and the cost says so.** Those days hold each bid's minutes and no times, so the way above cannot run on them. This is how call 4's reach back is made for them. |
| P6. Where the split is worked out. | **When a bid's cost is read, with no row written.** The reach back is then free and can be taken back, and P2 and P3 can change later without rewriting a day. |
| P7. People → Overhead, which already counts time clocked on a bid as estimating. | **The hours show under the bid there.** The pick put was no change. It is a second reader to change. |
| P8. The wage, for a person with two rates. | **The rate those hours were paid at.** |

**What the answers mean for a build, in the reading of the session that put them. The person reads this before anything is built.**

- **P3 fits the rows as they are kept.** A kept bid says for the whole day whether it was changed. So a bid changed that day takes the hand whenever it is seen, and a bid only opened that day is always a jump, whatever its length.
- **A clock stop empties the hand.** The minutes after a clock in, before any bid is seen, are overhead. This was in the plan's walk of the day and was not put as its own call.
- **Call 1 no longer holds as first answered.** Hours the app did not see now move to the bid in hand.
- **P6 still owes prod one thing.** An estimator can open a bid's labor and can read only their own kept list. So the bid's hours come from one new read function that answers hours a bid a day to everyone who sees that labor today, with no list of who looked at what. That is a migration and a push. It writes no row.
- **What reads the split after the first step.** Bid Costs, Labor and Pricing. People → Overhead is its own step (P7). The week's money page and the dev seat's copy of the cost do not read it until each is taught to.
- **P8 needs the two-rate rule read in the code first.** The salaried path is still the last step and is not walked.

**What the code walk found, 2026-12-03.** A bid's labor is one row a person a day, `people_crew_bids`, a percent of the whole day. A trigger rewrites it from the clock sessions on every clock press, approval and edit, so a row written from outside is wiped. A day on the office job gives that row nothing. Nothing that costs a bid reads the kept list.

## The word to build, and seven more answers (the person, 2026-12-03)

Asked *Build it this run?*, the person pressed **After #469's steps**. The code was then read again, and seven calls the plan left open were put on two sheets. Each answer is quoted as it was pressed.

| The call | The answer |
|---|---|
| Q1. Whether the first step owes prod a migration. A bid's clocked labor is read only by a dev, a master with pay access, the controller and an assistant, who already read every kept list and every clock session. | **A read function.** It also shows a bid's hours, without dollars, to whoever can open the bid. An estimator then sees who spent how long on a bid. The pick put was no migration. |
| Q2. Where a hand-added bid's time comes from, since the app does not know when. | **Every unseen minute alike.** Each bid in hand gives up a share of the unseen time it held, and overhead a share of its own. A time longer than the day's unseen time is cut to what is there. |
| Q3. Where *About how long?* is kept. | **A new column**, with a new save function. The pick put was the size the row already keeps. |
| Q4. A bid added by hand on a day kept before the press exists. | **15 minutes**, the press's starting value. |
| R1. Where a person who reads no pay sees a bid's hours. | **The chip and Labor.** The History window's *On the clock* chip, and the Labor tab's clocked line as hours with no dollars. The pick put was the chip alone. |
| R2. Which hours the read answers. | **Both kinds.** The hours split from office days and the hours clocked straight onto the bid, so the total is the whole of a bid's hours. The pick put was the split alone. |
| R3. The shape of the new column. | **Whole seconds**, `said_seconds`, any length up to a day. |

**Q2 on the made-up day.** BP412 3 h 32, BP431 3 h 39, BP398 10 min, BP420 15 min, overhead 24 min.

**What these change in the build.**

- **The split is worked out in the database.** A person who cannot read the kept lists and the sessions cannot work it out in the page. The rule lives in the read function, and its proof is a SQL bed with the made-up day in it. P2 and P3 can still change later, by one more migration, with no day rewritten.
- **R2 has the pay rule worked out a second time, in the database.** Its bed is to prove that it agrees with what the pay readers see today, and its PR is to say what an estimator can now learn about a person's time.
- **Dollars stay in the page**, for the people who read wages: the hours times the rate they were paid at (P8).
- **Chosen in the build unless the person says otherwise.** Approved hours only. The office job and a session with no job. Within one five-minute stretch a bid seen takes its seconds and the rest goes to the bid in hand at its end. Older days carry *seen time only before 2 Dec 2026*.

## The train

1. **The said time's column (v2.9299), pushed 2026-12-03.** `20261203221937_bid_day_said_seconds.sql`: `bid_day_entries.said_seconds`, taken by `save_my_bid_day()` and handed back by `get_my_bid_day()`. It went to prod before the page, since the live page sent no said time and both functions answered it as before.
2. **The clock-out list's *About how long?* (v2.9300).** Under a kept bid added by hand, four presses, **15 min**, **30 min**, **1 hour** and **2 hours**, one always down and a new row on **15 min** (`BID_DAY_SAID_CHOICES` and `bidDaySaidFromKept` in `lib/clock/bidDay.ts`, `say` on `useClockOutBidDay`, the presses in `ClockOutBidDay`). The labels on People → Hours and the History chip still read *added* with no size: the hours come with step 4.
3. **The read function with the split in it (v2.9302), pushed 2026-12-04.** `20261203231056_bid_hours_read.sql`: `list_bid_hours(uuid[])` answers a bid's hours, a person a day, with no dollars, for the bids the caller can open, in both kinds. It runs as its caller and asks `bids` under the caller's own rules, then hands the ids to `app_private.bid_hours_core`, which runs as its owner in a new schema the API does not serve. The core refuses a request whose path names it, and a digital twin is answered nothing. Its bed is `supabase/tests/bid_hours/` (`npm run test:pg:bid-hours`), with the made-up day in it. `docs/migrations/20261203231056_bid_hours_read.md` says what it widens. **Picked while the person was away (2026-12-04), and theirs to overrule: the new schema, and a digital twin answered nothing.** Neither has their yes. It was armed on a fresh read: the bed passed on the whole schema, and prod's API answered that it serves `public` and `graphql_public` alone. One later migration undoes either pick: for the schema, `list_bid_hours` is made again as one owner-run function in `public` that restates who can open a bid, then `DROP FUNCTION app_private.bid_hours_core(uuid[])` and `DROP SCHEMA app_private`. For the twin, `list_bid_hours` is made again without its twin check. The pages call `list_bid_hours` by the same name either way.
4. **The chip's hours, the Labor tab, Bid Costs and Pricing (v2.9308).** Client. The History window's *On the clock* chip shows a kept day's hours, the hours clocked straight onto the bid and a total. The Labor tab's *Bid labor recorded* line counts the split, with hours alone for a reader of no wage. Bid Costs' lead says the split and how many older days are seen time only. Pricing's total cost rises by the split's dollars for a reader of wages (`lib/bids/bidHours.ts`, `loadBidLaborWithHours` in `utils/teamLaborBidHours.ts`, a file of its own so the loader the edge functions copy stays as it was).
5. **People → Overhead shows the hours under the bid (v2.9311, P7).** Client. A day's split office hours are moved at render from office labor to bid labor, one line a bid: on the week table, the pool chart, *Who makes up overhead* with the window behind a cell, and the Man hours card. No total changes, since the move is capped at the office hours the person's day holds (`lib/overheadBidSplit.ts`, `lib/overheadBidSplitReads.ts`). The kernels the edge functions copy are untouched, so the Dashboard's Overhead card, the Bridge's weekly sheet and the Review tab read what they read before.
6. The salaried path. **Walked 2026-12-04, not built.** A salaried person's cost is their paid day, and the schedule makes their sessions where they have a workday template. On prod no salaried person has kept a day's list, so the step would change no number today. Four calls are put to the person, each with a pick: hold it until a salaried person keeps a list (the pick) or build now, the paid day as the hours that are split, the same rule for which time can go to a bid (the Office job or no job), and seen time only for a day with no session.

## The whole day, spread: the owner's ask of 2026-12-09

**The ask.** The owner read a day's window on People → Hours, for an estimator clocked on the office job. The window said the app saw the day's bids for about a third of the session. Their words, with the day's own figures left out:

> I love that we are showing bids estimators worked on while they listed office time, and I further loved how it shows up in my time. What I am noticing is that she really had her day split up across those bids, even though she only touched them a little bit. […] It makes you think maybe we should add an additional layer that automatically sizes the full [session] across those bids based on when she probably started and probably started the Other bids because there's so much that goes into bids and a lot of it is researching online off the app

A rule and seven calls were put to them. Their answer: *I like your idea. I also like your suggestions that are calls, whether or not you mean for them to be.* So the seven are the owner's picks.

| The pick | What it says |
|---|---|
| 1. The rule. | **A quiet stretch belongs to the bid the person opens next.** A bid's time starts when the bid before it was last touched and ends at its own last touch. A bid's own gaps are its own. The time after the day's last touch goes to the last bid. The stretches add up to the whole clocked session. It is not a spread by each bid's seen share. |
| 2. Seen and guessed stay apart. | The bar keeps its solid blocks. Guessed time draws lighter, in the bid's colour. A bid's chip reads both, as *seen 25 min · likely 2 h 22 m*. The sentence says how much was seen and how the rest is spread. A guess never overwrites a measurement. |
| 3. The person corrects it in My Time. | A press on a quiet stretch gives it to another bid of the day, or marks it *not on a bid*: lunch, calls, a meeting. So there are three kinds of time: seen by the app, said by the person, guessed by the app. The office sees the result on People → Hours. |
| 4. Pay is untouched. | Approval, payroll and the clocked hours do not change. |
| 5. A bid marked sent stops earning. | No quiet time after its send goes to it. |
| 6. Read what was seen elsewhere first. | Time in the takeoff tool for the day's bids comes in as seen time before anything is guessed. Mail sent about a bid is a second such signal, later. |
| 7. The number feeds the day's window only. | People → Hours and My Time. Not a bid's estimating cost, not the People cards, not this card's cost split, until the guesses have been held against a few weeks of corrections. |

**What was read in the code, 2026-12-09.**

- **Pick 6's answer.** *Seen in Bids* counts only a bid open on this app's Bids page. The takeoff tool is another app with its own database and sends no beat (card #445's sixth step, not built). So its time is not counted today, and bringing it in is a change in that app and a door here.
- **Two rules read one day, and the owner keeps both (2026-12-09).** The cost split built on this card, steps 3 to 5, follows P1: *the bid in hand keeps the clock*, so a quiet stretch goes to the bid **before** it. The day's window follows pick 1: a quiet stretch goes to the bid opened **next**. So a bid's hours on the History chip, Labor, Bid Costs and People → Overhead can differ from the same bid's likely time in the day's window. Asked *Does the window keep tonight's rule, with cost left as it is until the corrections show which guesses better?*, the owner answered **Yes, keep both**. So the window draws by pick 1 and says *likely*, the cost rule stays as it is, and none of its screens is touched by this ask. What later shows which rule guesses better is the corrections people make in My Time (pick 3): a stretch a person moves is a guess that was wrong. The window's rule is one named function, `quietGoesToTheBidOpenedNext` in `lib/clock/bidDaySpread.ts`, so either rule can take the other's place in one line. **Still a call for the owner, later:** whether the cost split moves to pick 1's rule once the corrections have run a few weeks.
- **A bid's send.** `bids.bid_date_sent` is the day of the first send. The time of day is when the send row was written. A date set by hand has no time, so such a bid stops at its own last touch that day.

**Chosen in the build unless the owner says otherwise.**

- Quiet time after a bid's send goes to the next bid opened that is still earning, then to the last bid touched before the stretch. Failing both it is on no bid, and the sentence says how much.
- Only a session on the office job or on no job is spread, and never one clocked onto a bid. A bid touched in another session still counts as the bid opened next.
- A bid added by hand takes no likely time until the person gives it a stretch (pick 3).
- A day's quiet time is read across its sessions: a morning session's last stretch goes to the bid opened in the afternoon. The break between two sessions is never counted.
- The likely time draws thinner as well as lighter. An opened bid's seen block already draws at a lighter strength, and the two had to tell apart in the dark theme.
- The spread shows wherever a session's labels draw with their bar: the session lists of People → Hours and the day window of My Time. One component draws both, so they cannot disagree.
- The correction is a line a quiet stretch, under the bar, in the day window of My Time. A guessed stretch under five minutes is a pause inside a bid and gets no line.
- The person gives a whole stretch to one place: a kept bid of the day, or no bid. A stretch cannot be cut in two from the screen yet, though the table keeps any range.
- What the person said is laid over quiet time only. Time the app saw is never written over.
- A stretch the person gives to a bid stays that bid's though the bid was sent before it. The person was there, and the app was not.
- Only the person changes their own day, and for seven days. The office reads the result on People → Hours and has no press.
- The press saves at once, apart from the day window's own Save. It changes no hours.

**The train of this ask.**

1. **The spread and its drawing (v2.9630).** Client only. `spreadBidDay`, `bidDayStops` and `minutesThatAddUp` in `lib/clock/bidDaySpread.ts`, read by `buildSessionBidLabels`, drawn by `SessionBidLabels`. Picks 1, 2, 4, 5 and 7.
2. **The correction (pick 3), in two PRs.** v2.9631 is the place it is kept: the table `bid_day_said_stretches` and `save_my_bid_day_stretch`, a migration alone that nothing read until it was pushed. v2.9632 is the press: `SessionQuietLines` in the day window of My Time, the `said` kind in `spreadBidDay`, and the rules of the press in `lib/clock/bidDaySaid.ts`.
3. **The takeoff tool's time as seen time (pick 6): this app's door (v2.9633).** The edge function `takeoff-beat` and the service-only `bump_takeoff_tool_activity` (`20261209234500_takeoff_tool_beat.sql`). CountTooling's server sends `{ ct_user_id, tokens, seconds }` with the bridge secret both projects hold. The person is found by `users.counttooling_user_id`, the bid by the view link's token (`bid_count_sources.token`, then the older link on the bid), and the seconds land in the bucket the Bids page fills, under the tab `counttooling`. A call adds a minute at most, and a person's seen time in five minutes stops at five minutes. **The other half is not built**: CountTooling must send the beat, which is a change in its own repository and starts only on the owner's word. Until then nothing calls the door and nothing on screen changes. Time before a bid holds the project's link is not counted.

## What this card leaves alone

- Pay, approval and the session's job.
- The labels, the bar and My Time of card #469. They are a look and stay one: since v2.9630 the look sizes the whole session, and it still feeds no cost.
- A session clocked onto a bid. It already costs the bid.

## How to verify

Every look uses ZZ Test bids and a real sign-in as a ZZ Test person who works on bids, not View as, and no real person's hours or wage.

**The correction, not made.** As a ZZ Test person who works on bids, open in My Time a day of the last seven that kept two ZZ Test bids on an office session. Under the bar read **Where the quiet time went**. Press **Change** on a line, pick **Not on a bid**, press **Keep**. The line says *said*, the bar has a striped band there, and the sentence ends *was marked as not on a bid.* Press the underlined **Not on a bid**, then **Back to the app's guess**: the line says *guess* again. As the office, open that day on People → Hours while a stretch is placed: the same sentence and band, and no press.

**Step 2, not made.** Add a ZZ Test bid by hand on *Your bids today*, press **1 hour**, keep the list, open it again and read **1 hour** still down.

**The spread (v2.9630), not made.** As the office, open People → Hours on a day a ZZ Test person was clocked onto the office job and kept two ZZ Test bids touched an hour apart. Open that session. Read the sentence end with *is likely time.* Since v2.9652 the sentence is short, as *2 bids. Seen 30 min of 2 h 2 m. The other 1 h 32 m is likely time.*, and the rule *A quiet stretch goes to the bid opened next.* reads on a pressed label there. Read both times on each label, and add the two likely times up to the session's length. On the bar, read a thin lighter band before each strong block. As that person, open the same day in My Time and read the same, with the rule once as the first line above the bids.

**The window's scroll and the short line (v2.9652), not made.** People → Hours → a person's day with several sessions → **Visual**. Scroll to the last session and on to the timeline's foot, with the title, the switch and **Close** still in view. Read the rule once, above the first session. Read each session's line as the short one. Read the small line under *Where the quiet time went* on the first list alone.

**Step 3 has no look.** Nothing on screen reads it until step 4. After its push, a dev can call `list_bid_hours` with a ZZ Test bid's id through the dev seat's `call_read` and read rows of hours with no dollars.

**The takeoff tool's door (v2.9633) has no look yet.** Nothing reaches it until CountTooling sends its beat. After the push and the deploy, a call with no secret answers 403, which proves the door is up and shut. The look comes with CountTooling's half: a ZZ Test person at work in a ZZ Test project whose counts a ZZ Test bid holds, then that bid on *Your bids today* reading *in CountTooling*.
