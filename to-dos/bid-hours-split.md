---
name: "A day on the office job that kept bids: its hours split onto those bids, so a bid shows what it cost to bid"
number: 475
group: gated
status: asked 2026-12-02 by the owner, answering card #469's question · what clocking onto a bid does today read in the code the same day · nothing built · the first call answered by the person on 2026-12-02: only the hours seen move to a bid · calls 2 to 5 answered by the person the same day: an opened bid takes its time, a bid added by hand takes an even share, the split reaches back, and a salaried estimator follows the same rule · asked how call 3 sits with call 1, the person asked for the best way to fit how a day on bids really goes, so nothing of the split is built until a plan has been put to them
summary: >
  An estimator's day is clocked to the office job, so its hours are overhead. The bids of that day
  are kept as a list (card #445) and drawn as labels (card #469), and the list gives a bid no
  labor cost. The owner wants to know what a bid cost to bid. Clocking onto one bid already does
  that for the session. This card does it for a day on the office job: the hours are shared over
  the bids the person kept, by the time the app saw each one. Pay and approval do not change.
  Cost reports do: overhead goes down and bid labor goes up. The weak point is the part of the
  day the app did not see, and the rule for those hours is the first call.
next: A short plan for the person: two or three ways to split a day, each drawn on one made-up day of one bid at a time with jumps to answer questions on others, with a pick marked.
ask: owner · decide · Which way of splitting a day fits how the work goes: one bid at a time, with jumps to answer questions on others?
size: M, not broken into steps until the code that costs a bid's labor is walked
blocker: The plan and the person's pick from it. Calls 1, 3 and 4 wait on that pick.
opinion: build to the rule the person picked — only the hours seen move to a bid, so every figure has a reason the app can show, and a bid's cost reads low and says so
---

# A day's office hours split onto its bids (#475)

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
- **It needs a change in the database.** Where it goes is not walked yet. It is either rows in `people_crew_bids` written from the kept list, or a reading of the kept list beside them. The walk comes after the first call.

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

## What this card leaves alone

- Pay, approval and the session's job.
- The labels, the bar and My Time of card #469. They are a look and stay one.
- A session clocked onto a bid. It already costs the bid.

## How to verify

Not written until the plan is. Every look uses ZZ Test bids and a test login, and no real person's hours or wage.
