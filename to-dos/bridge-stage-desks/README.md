---
name: "The Bridge: a desk behind every stage card"
number: 192
group: close
status: built 2026-10-26 to 10-27 · the four desks shipped as v2.5929 Build (#6253), v2.5930 Bill (#6252), v2.5931 Market (#6254) and v2.5932 Sales (#6255), read-only, to the defaults drawn below, with the first live look's fixes as v2.5938; the Collect desk is live (v2.5848–v2.5858) and its card door shipped (v2.5890) · left: the owner's look, and the thresholds as his numbers · 2026-11-09: the drawn thresholds are the owner's numbers; the two new writes wait on mock-ups he asked to see before answering · 2026-11-25 (UTC): write A answered yes in the managing session; write B is not on that record · 2026-11-27: write A's ground built as v2.8709 (the table and its one function, a migration alone, not pushed); its screens are the next PR · the migration pushed and read back 2026-11-27 (14:50 UTC) · the screens built the same day as v2.8723: Name why it waits and Lift the wait on the Build desk, the small window, the fifth group and its tile, the Activity's two lines and the chip on the job's Stages card · the job window's fact row with Lift the wait built the same day as v2.8726, so the office ends a wait without the Bridge; write A is whole · the Build desk says No jobs need action this week when only waiting jobs are left, 2026-12-15 (v2.9778)
summary: >
  The owner asked for a desk behind every stage card, one press from the card, the way the
  Collect desk opens. The first drafts cloned the Collect desk's call-sheet anatomy onto all
  four stages; the owner's verdict was "I like that they exist, but I don't love this," and he
  chose rethinking the content over any polish. The rethink produced two concepts per desk and
  the owner approved the four hybrids: Build is an hours-in, work-out ledger per job; Bill is
  a leak finder with the billed-the-day-it-finished scorecard folded in; Market is the
  26-week intake over a relationship book; Sales reads the whole pile in expected dollars.
  Every figure traces to columns that exist today; no desk needs a migration. The folder
  carries the four approved prototypes, the eight concept wireframes and the three review
  files.
next: A walk on a ZZ Test job: mark it waiting on the Build desk, read its row there, its chip and its Waits row in the job window, then lift the wait. No wait has been seen on the live site, so this card did not close with the others on 2026-12-16.
size: M per desk — a kernel, a loader widening and the desk component each; the four desks are built, and write A whole: its ground, its screens and the job window's fact row (v2.8709, v2.8723, v2.8726); left: nothing to build, write B being answered no
blocker: Write B is answered no on 2026-11-29, as the card recommended, so nothing is left to build. Taunya's look at a waiting job is left. The thresholds are settled as his numbers.
ask: owner · look · Look at a waiting job on the Build desk and at its Waits row in the job window.
opinion: Built one desk per PR, in parallel from one shared contract, to the drawn defaults, so the owner's numbers drop into the constants without a redesign; retire this folder once he has looked and the thresholds are his.
---

# The Bridge: a desk behind every stage card (#192)

## The ask

The owner, 2026-10-26, on the Bridge: the Collect desk was hard to find behind two presses, so
the card itself got a **Break it down ›** door (v2.5890), and he asked for desks like it behind
all five cards. The design run went three rounds in one day: first drafts that cloned the Collect
desk's call-sheet anatomy onto Build, Bill, Market and Sales, then a three-perspective review
(the owner's five-second read, the skeptic engineer's traceability, the office first-timer's
words and thumbs), then — on his verdict, *"I like that they exist, but I don't love this,"
rethink the content* — two genuinely different content concepts per desk. He approved the four
recommended hybrids. This folder is the record; nothing beyond the Collect desk and the card
door is built.

## The four desks, as approved

**Build — "Hours in, work out."** The one question: *the field worked all week — did the money
move, and where do I point the crews tomorrow?* A 14-day per-job divergence ledger: clock hours
in (sessions by job) against % movement out (`job_pct_events` and report answers, × contract),
worst divergence first, with three tiles (moved / ate hours, moved nothing / stalled) and the
"biggest unbuilt money has nobody scheduled" chip from `job_schedule_blocks` on stalled rows.
It explains the page's by-hours vs by-percents pace gap row by row. Carries v1's inline
Set-the-% slider. New: a `buildDesk.ts` kernel and loader (per-job rows from the reads
`buildPace.ts` already aggregates). Mockup: [mockups/build-desk.html](mockups/build-desk.html).

**Bill — "Where billing leaks."** The one question: *when the work finishes, does the bill go
out that day — and what is the sitting costing?* The leak rows are findable only by crossing
reads no surface crosses: finished-never-billed, a remainder aging behind a part-bill, no-price
jobs whose number never rings, marked-billed-by-hand with no send on record; then the fast lane
(the ready jobs) and the cost-of-a-week meter, with the billed-the-day-it-finished scorecard as
a fold — `job_status_events` keeps every `ready_to_bill` transition, so the ready day is a real
read, and `billedDay.ts` knows the billed day. New: a `billDesk.ts` kernel and a sitting-days
loader. Mockup: [mockups/bill-desk.html](mockups/bill-desk.html).

**Market — the intake over the relationship book.** The one question: *is enough work being
asked of us to keep the field fed — and who actually feeds us?* A 26-week asks-by-value strip
(the same bids and estimates reads the Bridge makes, window widened) over one row per GC by what
the relationship pays — feeding / fading / new name / dead weight — with the narrowing verdict
(three GCs carry 70%, up from 54%), the pricing-spend verdict (a GC with six priced bids and no
answer, ever), and an honest panel naming what the desk cannot see (courting, reputation). No
record ceremony. New: a `marketDesk.ts` kernel; the loader gains `gc_builder_id` and names.
Mockup: [mockups/market-desk.html](mockups/market-desk.html).

**Sales — the chase, in expected dollars.** The one question: *of everything asked, what will
actually become work — and which call this week protects the most of it?* Every number is the
ask × that GC's own decided win rate, aged to zero past twice their answer pace
(`outcome_at − bid_date_sent` makes the pace a real read), so the $3.3M pile reads as its honest
~$485k; the chase ranks by expected dollars a call protects, with a sort flip to open dollars so
the inversion is visible, and the decided-asks funnel by `loss_category` with the unreasoned
losses named as the blind spot. No After-the-call ceremony — answers land where the app keeps
them. New: a `salesDesk.ts` kernel; the loader widens to decided bids for the per-GC rates.
Mockup: [mockups/sales-desk.html](mockups/sales-desk.html).

## What the design run settled

- **A desk earns existence only by answering what the Bridge page cannot.** The first drafts
  died by restating This week and Fix the reading; the approved desks each show a crossing of
  reads no page makes today.
- **The call-sheet ceremony belongs to the lit link alone.** `bridge_calls` holds one held link,
  so a plan recorded from a non-link desk would steal the link and corrupt Friday's verdict.
  Desks record nothing unless their stage is the link; letting a desk plan ride without holding
  the link is a migration (a kind marker on `bridge_calls`) and an owner call.
- **Every figure names its read.** The skeptic's pass verified the columns: `bid_value`,
  `outcome_at`, `loss_category` and its six values, `next_followup_on`, `gc_builder_id`,
  `job_status_events.ready_to_bill`, `job_pct_events`, sessions by job, `job_schedule_blocks`
  with assignees. Nothing in the approved desks needs schema.

## Where it stands

All four desks shipped, one PR each: Build v2.5929 (`src/lib/bridge/build/`, `BridgeBuildDesk.tsx`), Bill v2.5930 (`src/lib/bridge/bill/`, `BridgeBillDesk.tsx`), Market v2.5931 (`src/lib/bridge/market/`, `BridgeMarketDesk.tsx`), Sales v2.5932 (`src/lib/bridge/sales/`, `BridgeSalesDesk.tsx`); the fragments `docs/recent-features/v2.5929.md`–`v2.5932.md` carry each desk's record and `v2.5938.md` the first live look's five fixes (the asker is the bid's customer, since the bid form never fills `gc_builder_id`; a bid that became a job is won; the hand-marked bills leave Bill's headline; a Build row says both percents under a prior report; the estimates' pace floor). Every card ends in **Break it down ›** (the v2.5890 door), each desk reads and opens doors, and the call ceremony stays with the lit link. The thresholds below were built as exported constants at the drawn defaults: `BUILD_DESK_DAYS` 14 and `BUILD_DESK_CREW_DAYS` 7; `BILL_SAME_DAY_TOLERANCE_DAYS` 0 and `BILL_SCORECARD_WEEKS` 8; `MARKET_DESK_WEEKS` 26, `MARKET_FADING_SHARE` 0.5, `MARKET_DEAD_WEIGHT_BIDS` 6, `MARKET_NEW_NAME_DAYS` 91; `SALES_RATE_MIN_DECIDED` 5, `SALES_AGING_PACE_MULTIPLE` 2, `SALES_NO_PACE_DAYS` 45, `SALES_DECIDED_DAYS` 365, `SALES_ESTIMATE_PACE_FLOOR_DAYS` 7, `SALES_ESTIMATE_SPEED_MIN` 5. Neither new write was built (no *waits, with a reason* on a Build job; no kind marker on `bridge_calls`). The boundary rules as built: a job at 100% is Build's last group with a Bill it door and Bill's row; the crewing door is the Schedule; per-GC win-rate and answer-pace words print with their span and *as recorded*. The Market mock-up's four quarter columns read as two on the 26-week span; a 52-week book is one constant away.

## The owner calls

**Thresholds — settled.** The owner picked **"Keep the defaults"**: the drawn numbers are his.
Build's quiet-job days stay 14; Bill's day-it-finishes tolerance stays same-day; Sales' aging rule
stays as drawn (expected dollars fade to zero past twice the asker's answer pace, the no-pace
fallback 45 days); Market's fading rule stays asks this quarter under half the quarterly norm, and
the new-name span stays 91 days. The exported constants under *Where it stands* are the numbers as
built; nothing moves.

**New writes to decide:** whether a Build job can be marked *waits, with a reason* so the ledger
stops counting it (no such write exists), **answered yes on 2026-11-25**; whether desk plans ride `bridge_calls` with a kind
marker (a migration) or recording stays with the lit link only. Both are drawn under
[§ The two writes, drawn](#the-two-writes-drawn) with a yes-or-no line each.

**Boundary rules:** a ~100%-done unbilled job — Build's row or Bill's; the crewing door —
Schedule or the job window; whether per-GC win-rate and answer-pace words are fair to print on
Market and Sales rows (both desks read them from decided bids).

## The two writes, drawn

The owner, 2026-11-09, asked about the two writes: *"I don't understand, you'll have to show me
mock ups before I can answer this question."* The two mock-ups below open from a clone with no
server, today on the left and the write on the right, invented jobs and names, nothing saving.

**Write A — a Build job waits, with a reason.**
[mockups/build-waits-with-reason.html](mockups/build-waits-with-reason.html). Today the Build
desk's stalled row ends in *Crew it, or name why it waits*, and there is nowhere to name it: a job
the GC is not ready for counts against the crew in the Stalled tile, the verdict's *N jobs hold $X
and saw nobody* and the *biggest money idle* chip every Monday it sits (the job's status is
Working; the app's Waiting means not started). With the write, a stalled row gains a fourth door,
**Name why it waits ›**, beside Set the %; it opens a small window with six reasons (the GC is not
ready for us, waiting on materials, waiting on an inspection, the customer asked us to hold,
weather, something else), a line to type, and **Mark it waiting**. Afterwards the row sits grey
at the end of the ledger with the reason and the date on it, out of the Stalled tile and the
verdict and into its own *Waits, with a reason* tile so the dollars never hide, with **Lift the
wait ›** to put it back; the same mark shows as a chip on the job's Stages card, as a fact row with
the Lift press in the job window, and as two lines in the job's Activity. The Bridge's Build card
keeps counting the job: it is still sold work not finished, so the wait changes who the desk
blames, not what is sold. It costs one migration (a small table, one row per wait: the job, the
reason, the words, who, since, lifted when, with the four fences), the desk's write and a fifth
group in `buildDesk.ts`, and the chip and fact row on the two job surfaces. **Recommendation:
yes.** The desk already tells the owner to name why it waits; this gives the sentence a press.

**Write B — a plan made on a desk, recorded.**
[mockups/desk-plan-recorded.html](mockups/desk-plan-recorded.html). Today a desk records
nothing: when the owner reads the Build desk and decides Jorge crews 878 on Tuesday, the plan
lands in the Schedule block (who, which job, which day, placed when and by whom) and, only when
Build is the lit link, on the link desk's call as the three preset moves with owners and one free
note; from a desk whose stage is not the link, recording is refused because one `bridge_calls`
row holds the link for the week and a Build plan would steal it from Bill. With the write, each
row gains a plan line (the move, the owner, the day) and the desk's footer **Record the desk's
plan** inserts a `bridge_calls` row with `kind = 'desk_plan'`; the desk then stamps *Planned Mon,
Oct 26 by Dana · 1 move*, the row carries a blue *planned · crew it · Jorge · Tue* chip, next
Monday's row says whether hours followed, and the Last call card gains a second block that reads
the desk's moves then → now beside the week's call, never as it. The job's Activity would not show
it without a second write. The mock-up's honesty table shows how small the difference is: the
plan never moves a crew, the Schedule block does, and what the write saves is the promise on a
desk that was not the link. It costs one migration (one column with its default and check), the
call reader filtering to `kind = 'call'` for the held link, the streak and Friday's verdict, the
strip on four desks and the second block on the Last call card, and it puts two ceremonies on one
page where the first-timer review already found the record step the hardest to read.
**Recommendation: no, for now.** Say yes later if a Friday comes when the owner wants to know what
he planned on a desk that was not the link.

**The two questions, for the owner:**

- Write A: can a Build job be marked *waits, with a reason*, so the desk stops counting it against
  the crew? Yes or no.
  **Answered 2026-11-25 (UTC) in the managing session:** *Yes.*
  It is quoted from that session's record of the user's answers.
  Write A is built in two PRs. The first is its ground, v2.8709: the table `job_build_waits` and the one function `set_job_build_wait`, a migration alone, since a PR that held the screens too would make every deploy wait on its push. The second is the screens, as drawn above.
  The second, v2.8723, is on the desk as it stands today, the step frame of punch list #334, so the press sits in a quiet job's detail and the waiting jobs sit behind their own press at the foot. Not built from the drawing: the fact row in the job window. Until it is, a wait is lifted from the Bridge, which the owner and a dev open.
  The fact row is built as v2.8726: the job window's Edit tab draws **Waits** under the status rail on a waiting job, with **Lift the wait** for the office, the people `set_job_build_wait` takes. Write A is whole.
  The card calls it one small PR, and its list is a table with the four fences, the desk's write, a fifth group in `buildDesk.ts` and the chip and fact row on two job surfaces, so it is sized S to M here.
- Write B: record a desk's plan on `bridge_calls` with a kind marker, or keep recording with the
  lit link only? Yes or no.
  **Answered 2026-11-29: no.** The round-6 sheet put it with the pick *no, as the card recommends*, and the person's answer to the sheet, relayed by the managing session, was "Picks stand". Recording stays with the lit link only. The mock-up stays beside the card, for a Friday when the owner wants to know what he planned on a desk that was not the link.

## What is in this folder

[mockups/](mockups/) — the four approved desks (`<stage>-desk.html`, interactive prototypes:
press rows, the % slider, the sort flip; nothing saves), the eight content concepts behind
them (`<stage>-concept-a/b.html`, wireframes) and the two writes drawn
(`build-waits-with-reason.html`, `desk-plan-recorded.html`). [findings/](findings/) — the three review files
(owner, skeptic, first-timer) whose rulings bound the rebuilds. The Collect desk needs nothing
from this to-do; its door on the card is v2.5890.
