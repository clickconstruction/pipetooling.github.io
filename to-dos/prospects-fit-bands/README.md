---
name: "Prospects: say what we want, and a robot reads every permit against it"
number: 464
group: ready
status: asked 2026-12-01 by the owner, from a post he read about a job hunter who used an AI to screen postings · the permit skim read in the code the same day · the card and the mock-up written · the owner's answer the same day: the sheet is close enough · he asked the same day whether a person sets the values and whether this is how it reads, and the sheet was drawn so it can be pressed · his answers the same day: all office staff may change it, and the estimators too · his word the same day that a build should look like its drawing, so each step is tied to its drawing · step 1 built 2026-12-02: the three bands on the skim, the chip and the three lines (v2.9196), and the three counts on the Overview's Identify box (v2.9199) · calls 2, 3, 4, 5 and 7 answered 2026-12-02, every pick stands · step 2 built: the table (v2.9223, pushed), the kernel (v2.9226) and the screen with its numbers changed in place (v2.9231) · the sheet's picks changed in place (v2.9259) · step 3 built: one press passes the last band (v2.9258) · step 5's count and patterns built 2026-12-04 (v2.9332), its offered change built the same day (v2.9333) on three picks nobody was asked about · step 4's groundwork built 2026-12-07 (v2.9442): the two tables, the note's kernel and the timed job that writes a note each morning from our own records, and the note on the skim's card with the run's count (v2.9447, the same day), with why we lost, how they pay and the parts that read outside still to build · the note's first look on the live site passed 2026-12-07, and the timed job ran by itself that morning · the owner's answer 2026-12-07: the note does not read outside the building yet · why we lost (v2.9530) and how they pay (v2.9532) built 2026-12-08 from our own records, the function deployed and a dry run read clean after each, one real run posted the same day on the owner's word and read back by counts · the missing pay line narrowed to names we know (v2.9542) · the owner's yes 2026-12-08 to the parts that read outside the building, the lot at the county first · the lot read ahead at the county built 2026-12-09 (v2.9607): the timed job asks the county for the lots nobody has opened before it writes · step 6 not built
summary: >
  The owner read how a job hunter cut his applications by most and still landed more interviews. He
  wrote down once what he wanted, and had an AI give each posting a verdict with its reasons, so he
  spent his time only on the ones worth it. The owner asked what the same would be for Prospects:
  bands on Identify for what we want, what is acceptable and what is likely not a fit, and computer
  time spent researching jobs. The skim already sorts permits best first, by rules that are numbers
  in the code. This card turns those rules into a sheet the owner can read and change, sorts every
  permit into three bands with what fits, what is missing and what to watch for, lets one press
  pass the last band, has a robot research the first band before a person looks, and lets a
  person's answers correct the sheet. A person still gives every answer.
next: The look at a kept note that says a loss. The lot read ahead at the county is built (v2.9607): after its push and its deploys, the first morning's run is read back by counts, and the skim's line says the lots (v2.9612), which owes a look after that run. Then the builder's own website: its plan is written below with seven calls, W1 to W7, and nothing of it is built before the owner's picks. The sheet's two lines that read nothing come after.
size: L as a train of six (S · M · S · L · M · M)
blocker: Nothing for what is built or ready. The builder's own website waits on the owner's picks, W1 to W7, under *The builder's own website, the plan*.
opinion: build — steps 1 to 3 use nothing the app does not hold today, and they give the office back the time it spends answering permits nobody would pursue
---

# Prospects: what we want, and a robot's read of every permit (#464)

## The ask, in the owner's words

2026-12-01, with a link to a post and its text:

> Regarding prospects, I was reading the following reddit thread and I came across this guy who
> used AI to screen and talk to jobs better. Can you help me look at what he is doing and help me
> draw parallels to what we are doing? For example on the identify section of Prospects maybe we
> should be drawing bands as to what we want vs what we find acceptable vs what we are likely not
> a good fit for
>
> as well as spending AI compute further researching jobs. Help me come up with what we can do:

The post is *How Claude helped me land a job with 87% fewer applications*, at https://www.reddit.com/r/claude/comments/1y6dnnf/how_claude_helped_me_land_a_job_with_87_fewer/.

## What the job hunter did

In his own account, five things.

1. **He wrote himself down, once.** His background, what he wants, what he prefers and where his limits are, in one long document the AI always had. He never explained himself again.
2. **He asked for a verdict on every posting.** Apply, maybe or skip, with how well it matched, what he lacked, the good and the bad, and the red flags.
3. **He kept every decision.** The verdict saved him the reading. The yes or no stayed his.
4. **He tailored, and wrote his own words.** The AI said which parts of his real record mattered for this posting. He wrote the application.
5. **He searched wider and earlier.** Built searches found postings off the big boards while they were fresh.

His numbers: about an eighth of the applications, and about two and a half times the interviews for each one. His own conclusion is the point for us. The gain was not in applying faster. It was in knowing sooner which ones were not worth it.

## What we have today

Prospects → Permits already does part of this. Read in the code on 2026-12-01.

- **A robot brings the permits in.** Five cities, each morning (`permit-pull`).
- **The skim shows them best first.** `skimScore` in `src/lib/research/permitSkim.ts` gives each permit points and sorts on them. A builder marked Good, a builder we won with, a declared value over $25k, $250k and $1M, a new building, 5,000 square feet, within 15 or 30 miles, applied and not yet issued. It takes points off for a builder marked Avoid, a name that only files for others, three bids priced and none won, site work, a value under $25k, over 50 miles, and older than 45 days.
- **A green line says why** a card sits where it does: *No plumber yet · $2.1M · a builder we won with*.
- **A person answers every card:** Investigate or Pass. A pass can carry one of four reasons: too small, too far, not our work, not this builder (`PASS_REASONS`).
- **The app knows the builder:** their mark, our bids with them and how many we won (`src/lib/research/ourBids.ts`), their permits, and the plumber a plumbing permit on the same number names.
- **The lot is looked up when a person opens the permit** (`permit-lookup`): the owner of record, and what stands there.

What is missing, set beside the post:

| The job hunter | Us today | The gap |
|---|---|---|
| What he wants, written once in his own words | Numbers in a kernel | Nobody in the office can read the rules or change them |
| A verdict with its reasons | An order, and one line | No bands. No word on what is missing or what to watch for |
| The reading done for him | A person opens each one | No robot reads ahead. The lot is looked up only on a press |
| Skips cost him nothing | Every permit gets the same card and the same answer | A permit nobody would pursue costs as much as a good one |
| He counted what changed | The ratio between two steps | Nothing says how often a person and the rules agree |

## The mock-up

[`mockup.html`](mockup.html). Six drawings and a table, on made-up permits. The three bands can be pressed, and the last band's one press works.

**The mock-up is the look to build.** The owner's words on 2026-12-01, of the cards drawn that day: *add it to the punchlist card so when we build it, it can look just like what we drafted*. So each step of the plan is built to its drawing. Where the app's own rules and the drawing differ, the app's rules win, and the difference is said in the step's pull request: the theme's colours in place of the drawing's, `Money` for an amount, `ValueSentence` for a value inside a sentence, and the app's own tab, chip and press styles.

| Step | Its drawing | What must match |
|---|---|---|
| 1 · three bands | section 3, and the Identify box of section 1 | The Identify box says three counts where it says one. Three presses stand over the deck, one a band, each with its count and a coloured left edge: green, amber, grey. A card has its title line with the band's chip, then the line of where, when and who, then three lines that start *Fits.*, *Missing.* and *Watch for.*, in green, amber and red. The two answers are at the right, *Investigate →* over *← Pass*. |
| 2 · the sheet | section 2 | One table. Seven rows: *Kind of work*, *Size*, *Distance*, *The builder*, *The plumber*, *Timing*, *Never, whatever else*. Three columns with green, amber and grey heads: *We want it*, *Acceptable*, *Likely not a fit*. A value a person can change is blue and underlined. A value the app works out is bold. A press turns a value into its own field, with **Keep** and **Cancel** on the same line. The line under the table says what a change would move before it is kept, a refusal in red with Keep dead, and *Kept.* with **Undo** after. Two short sentences over the table say what blue and bold mean. The first fill is the drawing's, with *Acceptable* reaching 50 miles. |
| 3 · one press for the last band | section 3, with *Likely not a fit* pressed | A box over the band's cards: the count, and the press *Pass 11 of 13* with the real numbers. Under it, *Held back for a look* and one line a permit with its reason. After the press, *11 passed.* and **Undo**. |
| 4 · the research note | section 4, and the violet line on a card in section 3 | The permit's title line with the band's chip and a violet chip, *Read by a robot*, with the time. Then a list of facts, a label at the left and the fact at the right, each ending in its source in small grey words. *Could not find* is the last row. On a band's card the note is one violet line that starts *The robot's read.* |
| 5 · the answers teach the sheet | section 5 | A heading with the count of disagreements. One paragraph a pattern, its count bold. The offered change is one press named for the change, *Set Acceptable to 20 miles*, beside *Leave it*. A pattern with too few to act on says no change is offered. |
| 6 · the call sheet | section 6 | *Before you call*, and the name. Three or four short lines, each one true thing. No script and no paragraph. |

Made up in the drawing, and not to be copied: every builder, street, plumber, day and amount, and the count of permits a change would move, which the built sheet counts from the deck.

## The pick

**Six things, the first three with no robot at all.**

1. **Three bands.** Every permit on the skim is in one: *We want it*, *Acceptable*, or *Likely not a fit*. Those are the owner's three. A permit lands in the lowest band any one line of the sheet puts it in. The Overview's Identify box says the three counts where it says one today.
2. **What fits, what is missing, what to watch for.** Three short lines on every card, in place of the one green line. They are the post's match, gaps and red flags. The facts are the ones `skimScore` already weighs. Nothing new is read.
3. **The sheet.** The rules as one table the owner reads and changes in place: kind of work, size, distance, the builder, the plumber, timing, and a line of things that are never a fit. Its first fill is today's rules, read out of the code, so the day it ships nothing sorts differently. This is the post's long document. It is short because the company's limits are few.
4. **One press for the last band.** *Pass 11 of 13.* It passes what is plainly in the band and holds back what a second rule argues for, each with its reason: a builder we won with, a very large value. It is undone in one press. This is where the time comes back. The app's own rule for a batch holds: do what is ready, say what was held and why.
5. **A robot reads the first band before a person does.** For each permit in *We want it*, a research note: the builder's last year of permits, which plumbers they used and whether they shop around, our bids with them and why we lost, how they paid us, the lot, what kind of building it is, and who to call. Each fact says where it came from, and the note says what it could not find. The second band is read only when the first is done. The last band is never read.
6. **The answers teach the sheet.** When a person passes a permit the sheet wanted, or keeps one it did not, the app counts it. Past a handful that agree, it offers the change: *Six times you passed* We want it *as too far, each 22 to 29 miles out. Set Acceptable to 20 miles?* A person makes the change. The four pass reasons collected today are what it reads.

And one for the Contact step: **a call sheet, not a script.** When a permit is pursued, the robot picks the three or four true things worth saying to this builder: a job like it we did nearby, our record with them, who had their last jobs. The person says them in their own words. The Collect desk already works this way: its opener is built only from facts the kernel holds.

## How a person sets the sheet

The owner's question on 2026-12-01, with a picture of the sheet:

> I love this, will we be able to make the user capable of setting these values? Is this how it
> will be presented to them?

Yes to both. The table in the mock-up is the screen, and its section 2 can now be pressed.

- **A blue value is one a person can change.** A press turns it into its own field right there, with **Keep** and **Cancel**. Enter keeps and Escape cancels. This is the app's own rule for a value on a screen (`ChangeableValue` in `src/components/valuesInPlace/ValuesInPlace.tsx`). There is no edit window and no Settings page to find.
- **A bold value is one the app works out.** *Under $25k* follows where Acceptable starts. *Over 50 miles* follows where Acceptable ends. So a line can never leave a gap between two bands, and a person sets two numbers a line, not three.
- **Before Keep, a line says what the change does:** *Keep would change the miles for Acceptable from 50 to 30. 5 permits on the skim today would move from Acceptable to Likely not a fit.* It is counted from the deck as it stands, so a person sees the cost of a number before it is kept.
- **A change that makes no sense is refused in words,** and Keep is dead: *Acceptable must reach farther than We want it, which ends at 15 miles.*
- **A kept change can be undone,** and the sheet keeps who changed what and when. The fifth thing above reads that record.
- **Three kinds of value.** A number: dollars, square feet, miles, days, bids. A pick from a list: the kinds of work the cities' permits name, a builder's mark, how many plumbers. And a line of the *Never* list, added from what the app can tell about a permit, a builder or a payer, and taken off with a press.
- **Where it lives.** A press named *What we want* at the top of the skim and on the Overview's Identify box. Every login that can skim can read it and change it: the office and the estimators, the owner's two answers of 2026-12-01 under call 6.

One thing was corrected while drawing this. The first drawing said *Acceptable* ends at 30 miles and *Likely not a fit* starts at 50, which left 30 to 50 miles in no band. The code's own rule is that only a permit over 50 miles loses points. So the first fill now reads *Acceptable, within 50 miles*, and the 30-mile line stays where it is today, in the order of the deck.

## Is this the best we can do?

Five other ways were weighed.

- **Let the robot pass by itself.** It would save the most presses. It loses because a permit passed with nobody looking is a job the company never knew it lost, and nothing would show it. The one press on the last band costs a person two seconds and keeps a person's name on it.
- **A score out of a hundred on each card.** It is what the kernel has underneath. A number invites arguing about 62 against 58. Three bands and three plain lines are what a person acts on.
- **Research every permit.** Simple to say. Most of a deck is passed, and the post's whole lesson is to spend where it pays. The first band is the part of the deck a person would have opened anyway.
- **Have the AI write the rules from our history.** The decided bids are too few to learn a rule from. A look at the record on 2026-10-02 found 71 decided plumbing bids. About 5 had a cost estimate good enough to read a margin from, and 32 were lost because the GC lost the project. The owner knows what he wants better than the record does. The record's job is the sixth thing above, to correct him at the edges.
- **Bands that move with the Bridge.** When Sales is the narrowest step the company should take more, and when Build is, less. It is right in principle. It is left out of the first form because a band that moves by itself is a band nobody trusts. The sheet could carry a line for it later: *while Build is the narrowest step, Acceptable ends at $100k*.

Four things this card does not claim.

- **It does not promise the post's numbers.** He was choosing among hundreds of look-alike postings. A permit deck is smaller and better sorted already. The honest measure is in *How we will know*.
- **The research is only as good as what is public.** A builder with no website and four permits gives a thin note. The note says so, and a thin note is still a fact about the builder.
- **The note says what kind of building it is and how we have done on that kind.** It does not guess the plumbing's size. The counts on our bids mix fixtures with feet of pipe, so a price by the fixture cannot be read from them.
- **The plumber line is a reading, not a record.** That a builder used three plumbers on nine jobs is counted from plumbing permits on their permit numbers. Where a city's feed does not tie the two, the line is left off.

## Where else the same idea fits

Each is a card of its own once this one has run. They are here so the idea is not lost.

- **Invitations to bid.** The post's skip is closest to our Market. The Market desk already names the GC who has taken six priced bids and answered none. An invitation from that GC could say so on its **Bid it?** line before an estimator spends a day on it.
- **Hires.** The State's roll, in three bands by licence, county and years.
- **Subs.** The list by trade, in three bands by what GC mode needs.
- **Earlier signals.** A building permit is late in a project's life. Site plans, plats and zoning cases come before it. So, as far as this card's writer knows, does the State's register of commercial projects for its accessibility review. That one is to be checked before anyone leans on it. Each would be a new feed, as a city is, and each needs its own look at what the record holds before a card is written.
- **The Console** (punch list #463). The Identify step's robot side would show two more lines: permits in line to be read, and what a person has not yet answered in each band.

## The calls, each with a pick

1. **Is the sheet right?** Asked on 2026-12-01, *Is the sheet in the mock-up's section 2 right about what we want?*, with the answers *Close enough* and *I'll correct it*. The owner's answer the same day: *Close enough*. So the sheet's first fill stands as drawn, today's rules read out of the code, and he changes a line in place once it is built.
2. **The bands' names.** The pick: *We want it*, *Acceptable*, *Likely not a fit*, the owner's own words.
3. **May one press pass the last band?** The pick: yes, by a person, with what it holds back named, and an undo.
4. **What a robot may read.** The pick: public records and our own, and nothing about a private person. The cities' permits, the county's record of the lot, the builder's own website, our bids, our bills and our liens.
5. **How much a robot may spend.** The pick: the first band whole, each morning after the permits come in, and the second band only when the first is done. A count on the page says how many were read and how many wait.
6. **Who changes the sheet.** Asked on 2026-12-01, *Who should be able to change the sheet's values?*, the owner answered *All office staff*. Asked then, *Should estimators be able to change the sheet too?*, he answered *Yes, them too*. So the office and every estimator change it. That is the same set that reads the permits today, one rule the database already has (`user_can_research_permits()`: a dev, the owner, an assistant, the controller and every estimator). Everyone who can read the sheet can change it. With this many hands on it, the record of who changed what, and the undo, are part of step 2 and not an extra.
7. **Which robot.** The digital twins are estimators' seats today. The pick: the research is a timed job of the computer's own, as the permit read is, with a log of each run. Whether a twin's seat is the better home is for whoever builds step 4.

**Answered on 2026-12-02.** Calls 2, 3, 4, 5 and 7 were asked on one question card, each pick listed, and the answer was *Every pick*. The bands' names are *We want it*, *Acceptable* and *Likely not a fit*. One press may pass the last band, by a person, with what it holds back named and an undo. A robot reads public records and our own, and nothing about a private person. It reads the first band whole each morning, and the second only when the first is done. The research is a timed job of the computer's own, with a log of each run.

## Where it plugs in

| File | What it holds | What changes |
|---|---|---|
| `src/lib/research/permitSkim.ts` | `skimScore`, its points, the why line, `PASS_REASONS`, `skimDeck` | step 1: the points stay for the order · a new kernel beside it reads the same facts into a band and three lines |
| new `src/lib/research/permitBand.ts` and its test | nothing yet | step 1: `permitBand(row, ctx, sheet)` answers the band, what fits, what is missing and what to watch for. Pure |
| `src/lib/prospects/funnelOverview.ts`, `funnelOverviewIo.ts` | the Identify step's count and its one fact, `PermitCounts` | step 1: three counts in place of one |
| the skim's deck and card under `src/components/` | one card at a time, best first | step 1: the band's chip and the three lines · step 3: the last band's one press |
| a new table for the sheet, with its page under `docs/migrations/` | nothing yet | step 2: one row a line of the sheet, and a record of each change. Every login that may research permits reads it and writes it (`user_can_research_permits()`). Until then the sheet is a constant in `permitBand.ts`, today's rules |
| `src/components/valuesInPlace/ValuesInPlace.tsx` | `ChangeableValue`, `WorkedOutValue`, `ValueLines` | step 2: the sheet is drawn with them, not changed |
| `permit_verdicts` | a person's answer and its reason | step 3: a batch pass writes one row a permit, each with the line that put it in the band · step 5 reads the answers |
| `src/lib/batchWords.ts` | the words of a batch press | step 3: *Pass 11 of 13* |
| a new timed function and its log, with its section in `docs/EDGE_FUNCTIONS.md` | nothing yet | step 4: the research note, one row a permit, with each fact's source |
| `supabase/functions/permit-lookup/`, `src/lib/research/ourBids.ts`, `permitBuilders.ts`, the Collect desk's pace (`src/lib/jobs/payPace.ts`) | the lot, our bids with a name, the builder's mark and permits, how a payer pays | read by step 4, not changed |
| `src/content/help/` | the guides for Permits and the skim | every step that changes a screen |

## The plan

Smallest first. Each step is one pull request with its release note and its fragment.

1. **Three bands from today's rules (S).** `permitBand.ts`, the chip and the three lines on the card, the three counts on the Overview. No table, no robot. The sheet is a constant.
2. **The sheet (M).** A table, its page, and the rules read from it. The first fill is the constant of step 1. The values pressed in place, the line that says what a change would move, the refusals, the undo and the record of changes. A migration, alone, before its client.
3. **One press for the last band (S).** With what it holds back and an undo.
4. **The research note (L).** The timed job, its log, the note on the card. The builder's permits and plumbers and our own records first, since they are in the database already. The builder's website last, since it is the only part that reads outside.
5. **The answers teach the sheet (M).** The count of disagreements and the offered change.
6. **The call sheet (M).** On a pursued permit, and on the calling deck's card.

## Left to do

Kept current by whoever builds. Read this first.

- **Step 1, the skim: built** (v2.9196, 2026-12-02). `permitBand.ts`, the three presses over the deck, the chip and the three lines. The deck waits a moment and says its counts once (v2.9249, finding 853).
- **Step 1, the Overview: built** (v2.9199, 2026-12-02). The Identify box says the three counts, read from the waiting rows of all five cities.
- **Step 2, the sheet's numbers: built.** The table `permit_sheet_changes` (v2.9223, pushed to prod on 2026-12-02), the kernel `permitSheet.ts` (v2.9226) and the screen (v2.9231): the press *What we want* over the skim and on the Identify box, a number changed in place, the line that says what a change would move, the refusals, the undo and the record of changes. The live look is owed. It writes: a Keep and its Undo leave two rows that no login can delete.
- **Step 2, the sheet's picks: built** (v2.9259). A kind of work is pressed and moved to another band, and the *Never* line is switched. Its look writes too. Step 2 is whole but for the lines the app cannot read yet, below.
- **Two of the sheet's lines read nothing yet.** *The plumber* needs which plumbers a builder uses, which a skim row does not hold. *A payer the Collect desk reads as doubtful* needs a read the skim does not make. The screen leaves both out. The note holds both since v2.9532, as words: what is left is under step 4 below.
- **Step 3, one press for the last band: built** (v2.9258). `permitBandPass.ts` and the box under the bands. It holds back a permit whose builder or size line reads *We want it*. The live look is owed, and it writes. One call is open: whether a pass of the whole band should still wait on a teammate's second look, as it does now.
- **Step 4, the research note: the groundwork is built** (v2.9442, 2026-12-07). The tables `permit_research_notes` and `permit_research_runs`, the kernel `researchNote.ts`, and the function `permit-research`, which runs at 11:45 UTC after the morning pull. It deals every city's deck and reads each card's band with the skim's own kernels, then writes a note for each permit in the first band and then the second: the name's permits this year, the plumbers on its jobs, our bids with it, who to ask for and the lot, each with its source, and what it could not find. It reads the database and nothing outside. Four small picks nobody was asked about are in its fragment, each with its undo. It was pushed and deployed on 2026-12-07, and its first run read 5 of 5 in *We want it* and 454 of 454 in *Acceptable*.
- **Step 4, the note on the card: built** (v2.9447, 2026-12-07). The violet chip *Read by a robot* with its time, the one violet line under *Watch for*, the list **The robot's read** with each source and *Could not find* last, and under the three bands the count of how many were read in every city and how many wait (`PermitNote.tsx`, `researchNoteIo.ts`, `researchNoteWords.ts`). Four small picks nobody was asked about are in its fragment, each with its undo. Its first look on the live site passed on 2026-12-07, at a phone's width in light and dark too. The timed job ran by itself at 11:45 UTC that day and read every permit in both bands.
- **Step 4, why we lost: built** (v2.9530, 2026-12-08). The note's *Us and them* says how many of a name's bids were lost and under which of the office's six buckets, as *3 lost: 2 the GC lost the project, 1 on price.*, and where the GC lost the project it says nobody turned us down (`ourLosses.ts`, read by `lostBids` in `permit-research`). A bid counts under a name by the one rule (`ourBids.ts`). A bid lost GC by GC takes the bucket on a lost version of its own GC. A bid with none reads *with no reason kept*. A loss's free words are never read. Five small picks nobody was asked about are in its fragment, each with its undo.
- **Step 4, how they pay: built** (v2.9532, 2026-12-08). A new fact on the note, *How they pay*, after *Us and them*: *They pay in about 41 days, over 3 payments. All our payers together pay in about 30 days.* (`howTheyPay.ts`, read by `payGround` in `permit-research`). A name's payers are our customers of the same keyed name, then the customers a person tied it to on Builders. Only a payment of their own counts: a name with none is named under *Could not find*, never read at a borrowed pace. Six small picks nobody was asked about are in its fragment, each with its undo.
- **Both are on prod.** `permit-research` was deployed after each merge on 2026-12-08. A dry run as a signed-in dev after each read 5 of 5 in *We want it* and 439 of 439 in *Acceptable* in twelve seconds, with no error and nothing written. The second is the proof that the Collect desk's pace read answers the timed job.
- **One real run was posted on 2026-12-08 at 18:12 UTC, on the owner's word, and read back by counts alone.** It read 5 of 5 and 439 of 439 in twelve seconds. Five notes now say a loss, each *with no reason kept*. No note has *How they pay*, and 415 name it under *Could not find*. That is true to the records: a control ran the note's own kernel as a dev, and of the 285 names in the run 5 are a customer of ours, none is tied to one on Builders and none has a payment of its own, while a customer known to have a pace reads as a payer.
- **The look owed, reading only.** The skim, *We want it* or *Acceptable*, a card whose *Us and them* says *2 lost: all with no reason kept.* or *1 lost: with no reason kept.* Five cards hold one. No card shows *How they pay* yet, so its look is the line under *Could not find*. Give no answer on a real permit.
- **The missing pay line, narrowed** (v2.9542, 2026-12-08, on the owner's word the same day). The first run wrote *How they pay. No payment of theirs is on record.* under *Could not find* on 415 notes. It is now said only for a name that is a customer of ours or has a bid of ours in two years (`customer` on `PayRead`, one test in `researchNote`). Counted before it was armed: 9 notes keep the line and 406 drop it. It owes one deploy of `permit-research`, and the kept notes change at the next run.
- **Step 4, left inside the building, each a small step.** *No lien notice was sent*, the drawing's second sentence on how they pay, which is the Lien desk's fact and a read of its own. A folded company's other names: a name reads its own key alone, so a company filed under several names (#465) reads the losses and the pace of the one on the permit. *They answer in about 3 weeks* has no source: nothing keeps how long a name takes to answer a bid.
- **The sheet's two lines that read nothing** can now be read from the note: *The plumber* from who plumbs for a builder, and *a payer the Collect desk reads as doubtful* from the pace. The skim does not hold a note's facts as values, only as words, so the builder first gives the note the numbers (the plumbers' count, the days) beside the words.
- **Step 4, the parts that read outside the building: the owner said yes on 2026-12-08.** His answer on 2026-12-07 was *not yet*. On 2026-12-08 he asked for them built, in the order picked: the lot read ahead at the county first, since it is one public record a press already reads (`permit-lookup`, kind `parcel`, kept in `permit_lookups`), then the builder's own website.
- **The lot read ahead at the county: built** (v2.9607, 2026-12-09). Before it writes, `permit-research` asks the county for the lots nobody has opened, *We want it* first, each lot once, 60 a run at most and inside 45 seconds (`lotsAhead.ts`), with the press's own question, which moved to `_shared/permitParcelAsk.ts` so both ask one way. Each answer is kept in `permit_lookups` with nobody named as the one who looked. A lot the county does not hold reads *The county holds no parcel at this address* under *Could not find*. The run's log keeps three counts, `lots_asked`, `lots_found` and `lots_waiting`. Four calls went to the person with the build's pick on each: the cap, a failed lot asked again the next morning and a no-parcel lot left to a person's press, where the count is said, and the new sentence. It owes a push, then the deploy of `permit-research` and `permit-lookup` and what `check:edge-drift` names. Its proof is the first run after the deploy, read back by counts: no county's server was asked in a test.
- **The count of lots on the skim's line: built** (v2.9612, 2026-12-09). The line under the three bands ends with what the run did at the county, *38 lots read at the county. 402 lots wait.*, from the run's three counts (`lotsWords` in `researchNoteWords.ts`). A run the county could not answer every time says *38 of 40*. A run that asked for no lot and leaves none waiting says nothing of lots. Its look is the skim after the first morning's run.
- **The builder's own website: the plan is written, and nothing is built.** It is the section *The builder's own website, the plan* below, with seven calls, W1 to W7, each with a pick. They went to the person on 2026-12-09. Build nothing of it before the answers.
- **The lot read ahead, proved by a dry run** (2026-12-09, 21:01 UTC, as a signed-in dev on the live site): 321 lots would wait and none was asked. The first run that asks the county is the next morning's, read back by counts.
- **What a builder of the note should know.** A new fact needs its key in `NOTE_FACTS` and its label in `NOTE_FACT_LABELS`, and the card draws it by its label. `researchNote.ts` is in the functions' copy of the kernels: run `npm run gen:edge-kernels`, deploy what `check:edge-drift` names after the merge, and post a dry run. The copy refuses a type taken from a file that runs code, so such a type gets a types file (`chipTypes.ts` is one).
- **Step 6, the call sheet: not built.**
- **Step 5, the answers teach the sheet: the count and the patterns are built** (v2.9332, 2026-12-04). Under the sheet, how many times the answers of the last 30 days and the sheet disagreed, and one paragraph a pattern with its count (`sheetLessons.ts`, `sheetLessonsIo.ts`, `PermitSheetLessons`). It reads only, the skim's own read asked for the rows that hold an answer. Five small picks nobody was asked about are in its fragment, each with its undo. The first look on the live site is owed.
- **Step 5, the offered change: built, and waiting on three calls** (v2.9333, 2026-12-04, `sheetOffers.ts`, `sheetOfferMemory.ts`). Past five disagreements of one pattern the sheet offers the one number that would have agreed with them, as a press named for the change beside *Leave it*. Nobody was asked three things, and the build picks each in one place: five make a handful (`OFFER_HANDFUL`), the number offered is the round number just past the pattern's own permits (`candidate`), and *Leave it* is remembered on the device until the pattern grows (`sheetOfferMemory.ts`). Its press writes the sheet, so its first look is a walk that ends on **Undo**.

## The builder's own website, the plan

Written 2026-12-09. Nothing here is built. The owner said yes to this part on 2026-12-08, and the card asks for a plan and his picks first. The calls are W1 to W7 at the end, each with a pick.

### What it is for

Most notes end with *Could not find: Who to ask for, and an office phone.* That fact has a home already. `builder_lookups` keeps three facts about a name, each with the page it came from: what kind of company it is, its office phone, and the person to ask for. Today a row gets there only when an agent session looks a name up, and a person then says **Right** or **Wrong** on Builders. A builder's own website usually says all three. The robot could read it each morning, as it now reads the lot.

### How a site is found

Cheapest first, and the first one that answers is used.

1. **A site we already hold.** The company lookup a person pressed on a card keeps a website (`permit_lookups`, kind `company`). An earlier lookup keeps its page (`builder_lookups.source_url`). Free.
2. **The email on the permit.** A contact's email names a domain, and a domain that is not a shared mail service is the company's own (`contactDomainOf`, `SHARED_DOMAINS`). Free.
3. **The company lookup, asked by the robot.** The same Google question the card's press asks, kept a month as the press keeps it. Google charges for each call.

A name with no site by any of the three is said under *Could not find*, as *Their website. None is known.*

### What is read

- The home page, and up to two more pages of the same site whose link reads like contact, about, team or staff.
- A plain read of a public page. No form is filled, no login is tried, no file is downloaded, and no other site is followed.
- The reader names itself and obeys the site's own rules for robots. One site at a time, a few seconds apart.
- A page's text is cut at a set length. A site that does not answer in a few seconds is passed by and tried again another day.

### Who reads the pages

A model, the small one, with the key Settings already holds for reading suppliers' bills. It is given the pages' text and asked three questions only: what kind of company, the office phone, and the person to ask for with their title. It is told to answer *not on the site* when the pages do not say.

**No fact is kept on the model's word alone.** A kernel checks each answer against the page's own text. A phone is kept only if its digits are on the page. A person is kept only if the name is on the page. An answer that fails is dropped and counted.

### What is kept, and how it shows

- Each fact is a row of `builder_lookups` with its page, marked as looked up by an agent, as today's rows are.
- On Builders and in the note it reads as found by a robot and not yet checked, until a person presses **Right** or **Wrong**. That is how an agent's fact reads today, so no new screen is needed for the check.
- The note's *Who to call* reads the rows at the next run.
- Every read is kept in a ledger with its pages, its tokens and its cost in cents, as a bill's read is.

### The cap and the cost

- The names of *We want it* first, then *Acceptable*. Each name once, and again after 90 days or when a person says a fact is wrong.
- So many names a morning. The last run held about 285 names in the two bands, so 25 a morning reads the backlog in about twelve mornings. After that only new names are read.
- Two things cost money: Google's call for a name with no site known, and the model's read of a name's pages. This plan does not guess the dollars. The trial in W6 measures them on ten names before anything is switched on, and the ledger says them every morning after.
- A ceiling a month, set by the owner. When the month's ledger reaches it the reading stops until the next month, and the line under the bands says so.

### What it never does

- It sends nothing to anyone and fills no form.
- It reads no page about a person outside the company's own site: no social page, no directory of people.
- It keeps a name, a title and an office phone that a company publishes about its own staff, and nothing else about a person.
- It writes nothing to People, to HR or to a customer's record.

### The train, if the picks stand

1. **Finding the site and picking the pages (S).** A kernel, tested on made-up pages. No call outside.
2. **The reader (M).** The function, the check against the page, the ledger and its table. A migration, a deploy.
3. **The timed slot (S).** The cap a morning, the ceiling, the count on the skim's line.
4. **How a robot's fact shows (S).** Builders and the note, *found by a robot, not checked*.

### The calls

The first choice on each line is the pick.

- **W1. How a site is found.** A site we already hold, then the email's domain, then Google's company lookup asked by the robot · or never the paid lookup, only the first two.
- **W2. What is read.** The home page and up to two more of the same site · or the home page alone.
- **W3. Whether a model reads it.** Yes, the small model, three questions only, and each fact checked against the page's own text · or no model, phone numbers found by their pattern alone.
- **W4. How a robot's fact shows.** As found by a robot and not checked, until a person presses **Right** or **Wrong** · or as checked from the start.
- **W5. How many, and the ceiling.** 25 names a morning, each name again after 90 days, and a ceiling of 20 dollars a month · or another count and another ceiling, in the owner's numbers.
- **W6. A trial first.** Ten names read as a dry run that keeps nothing, with what it found and what it cost shown to the owner before the timer is switched on · or straight to the timer.
- **W7. Which facts.** The three Builders keeps today · or also what they build, a new fact the sheet's kinds of work could read later.

## How we will know

Counted before step 1 ships and again a month after step 3. The app holds all of it today.

- **Seconds a permit takes to answer,** from the skim's own times.
- **Permits kept for each one pursued,** and **pursued for each customer made:** the ratios the Overview already draws.
- **How many of the last band a person keeps.** If it is more than a few in a hundred, the sheet is wrong, and step 5 will say where.
- **How many the first band holds that a person passes.** The same, from the other side.

## How to verify

A local preview reads the live site. Look only. Give no answer on a real permit.

- After step 1, the three counts on Identify add up to the count that waits on the skim.
- The deck's order has not changed: the same permit is first as before the step.
- A permit's three lines name only facts that are on its card or its builder's record.
- After step 2, a number kept on the sheet changes the deck's three presses and the Identify box's three counts, and its Undo puts them back. End on the Undo, so the sheet stands at today's rules.
- After step 3, the press's number is the band's count less what it holds, and each held permit says why.
- Opening the skim adds no read that runs again and again: count the requests for ten seconds after it has drawn.

## What this card leaves alone

- Card #302, the permit skim: its four places, its two answers, its swipe and its keys.
- Who may skim, and who may see Permits.
- The calling deck and every step after Identify, but for the call sheet.
- The order of the deck. Best first stays as it is.
