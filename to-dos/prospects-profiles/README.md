---
name: "Prospects: a profile for every company and every person on a permit"
number: 465
group: ready
status: asked 2026-12-01 by the owner · what the app holds about a builder read in the code the same day · the card and the mock-up written · the owner's answer the same day: a share is drawn as two bars, dollars and permits · his word the same day, *let's roll with it*, and his question of how a person reaches the view, answered here as six ways in · his word the same day that the build should look like the drawing, so each step is tied to its drawing · calls 2 to 7 answered 2026-12-02, every pick stands · step 1 built 2026-12-02 in two PRs: the migration (v2.9261, `research_builders_v2`, pushed to prod on 2026-12-03) and the client (v2.9263, the two shares as bars, headings that sort, the three chips, *All five cities*) · step 2's page built 2026-12-02 (v2.9266): a company's profile on an address of its own, opened from a name on Builders · four more ways in built 2026-12-03 (v2.9277): the card of who pulled it, the builder's sheet over Market, the Overview and a tied customer's record, with the search still to build · the press mended 2026-12-03 (v2.9291, finding 870) · the owner's answer 2026-12-03 to call 8: a name opens its sheet first, as built · the search built 2026-12-04 (v2.9312): a company's name in the app's search opens its page, so step 2 is whole · step 3 built 2026-12-04 (v2.9316): one call for every job · step 4 built 2026-12-04: the read (v2.9320, pushed), the People side and a person's page (v2.9322), a person in the search (v2.9323) and *Also files for* (v2.9327) · step 5's box built 2026-12-04 (v2.9325) · finding 895 mended 2026-12-05 (v2.9367) · finding 989 mended 2026-12-07 (v2.9452) · *Never called* built 2026-12-07 (v2.9482) · step 6's list built 2026-12-07 (v2.9483) · six calls answered 2026-12-07, every pick stands · a call answers Market's call list (v2.9492) · call 1 built and pushed 2026-12-07 (v2.9495): one job's dollars count once · call 5 built 2026-12-07: the table (v2.9498, pushed) and the press that folds a name, with Take back (v2.9501), so step 6 is whole · Market's call list and its table of companies fold a name too (v2.9506) · finding 1032 mended 2026-12-08 (v2.9509): the box says what its counts count · Pursue reads every name of a folded company (v2.9515)
summary: >
  The owner wants to sort permits by GC or by the person who files them, and build a profile for
  each. It serves two ends. When the office calls someone, it should see everything they are
  working on, so one call covers all of it and nobody calls back about the job next door. And it
  is how to see the companies we do no business with and what share of the market each holds. The
  app already knows much of this, in four places: the Builders list, the Market page, a permit's
  own sheet and the calling deck. No one screen shows a company whole, none counts dollars or
  share, none is sorted by the person, and a call is logged against one job. This card gathers
  them into one page a name, one call for every job, and a share for every company.
next: Nothing left to build that a yes covers. All six steps are built, and the two migrations of 2026-12-07 are on prod. Finding 1030's fold across a site's units and buildings (v2.9521, `20261208043200`) is on prod since 17:28 UTC on 2026-12-08, on the owner's pick *as built*, and waits on a walker's look at the first row by dollars on Builders. What is owed is walking: step 3's call (v2.9316), its mark on Market's list (v2.9492) and the press that folds a name (v2.9501) each write, so each waits on a ZZ Test permit that nobody can make yet (call 3, not this run). The looks that only read are under *The looks owed*. What the fold does not reach yet is in `docs/recent-features/v2.9506.md`.
size: L as a train of six (M · M · M · M · S · M)
blocker: Nothing. The six calls of 2026-12-07 are answered.
opinion: build — the facts are already read and kept, a place at a time, and the two things the owner wants are the two things no place does
---

# Prospects: a profile for every company and every person (#465)

## The ask, in the owner's words

2026-12-01, after the sheet of card #464:

> Awesome, I would like to further be able to sort per GC or the per the person filing the permit
> to build profiles for people
>
> this serves two pruposes
>
> the inital purpose is so that when we call someone, we see everything they're working on so we
> can talk about those things on the call with them instead of calling them back multiple times
>
> the 2nd purpose is competive reasearch so we can see people who we are not doing business with
> and know about what their market share is

## What the app holds today

Read in the code on 2026-12-01. Most of what a profile needs is already read and kept.

| Place | What it shows | What it does not |
|---|---|---|
| **Builders**, on Prospects → Permits (`BuilderRow` in `src/lib/research/permitBuilders.ts`, the `research_builders` read) | every name on one city's permits: its permits, how many are open, its newest, the plumber it uses most, our bids and wins, our mark | dollars, share, more than one city at once, the people |
| **Market** (punch list #405: `permitMarket.ts`, `permitMarketShape.ts`, `permitCallList.ts`) | five builders to call this week, the companies we bid beside the permits they pulled, which plumbers hold the work and how tied each builder is to one | a share for the builders themselves, the companies we have never bid |
| **A permit's "who pulled it" sheet** (`permitPublic.ts`, `builderLookups.ts`) | the other permits one name pulled, and what a lookup found: the kind of company, an office phone, a person to ask for | a page of its own: it opens from one permit |
| **The calling deck** (`approachFromPermit` in `permitResearchIo.ts`, `prospects` and `prospect_jobs`) | one lead a company, with the jobs we pursued | the jobs we did not pursue or have not skimmed, and a call is logged against the lead, not each job |

Two smaller facts matter.

- **A permit's contact line is split already.** `contactParts` in `supabase/functions/_shared/permitLookup.ts` reads *Milton G. Ramirez, Synergy Construction, LLC* as a person and a company. Nothing groups permits by the person.
- **A name is not always one company.** The app folds look-alike names (`nameLikeness.ts`, `lookAlikeWorklist.ts`) and ties a name to a customer on a person's word (`builderAnswers.ts`). A profile stands on that folding.

## The mock-up

[`mockup.html`](mockup.html). Six drawings on made-up names. The list sorts and filters, and the call's answers can be pressed and saved.

**The mock-up is the look to build.** The owner's words on 2026-12-01: *add it to the punchlist card so when we build it, it can look just like what we drafted*. So each step below is built to its drawing. Where the app's own rules and the drawing differ, the app's rules win, and the difference is said in the step's pull request: the theme's colours in place of the drawing's, `Money` for an amount, `ValueSentence` for a value inside a sentence, and the app's own tab and chip styles.

| Step | Its drawing | What must match |
|---|---|---|
| 1 · dollars, the two shares and sorting | section 2 | The Permits tab's own row of views, with **Builders** lit. *All five cities* on the picker. The columns in this order: name, permits, open now, share of dollars, share of permits, their plumber, our bids, and the chip. A dark bar for dollars and a light bar for permits, green for ours and grey for not. A press on a heading sorts, and the heading says which with a mark. The chips *Everyone*, *Ours*, *Not ours yet*. The line that says how many are drawn of how many. The line under the list that says where the records start. |
| 2 · a company's profile | section 3, and *Six ways in* under section 2 | The name with its chips and the names it files under, on one line. The press *Call about all 5 jobs* at the right, with the real count. Four tiles: jobs open now, the two shares with a rank on each, plumbers on their last jobs, our bids in two years. *Working on now*, one row a job, each with a chip that says where it stands with us. *Who to ask for* with *Looked up, not checked* on a looked-up fact. *Who they use*. *Us and them*. And the six ways in, each of which opens this page. |
| 3 · one call, every job | section 4 | Every open job a row. Four answers a row, in this order: *Open to us*, *Has a plumber*, *Not out to bid yet*, *Did not come up*. A second press on a lit answer takes it off. The save's own words count the answers, *Save the call and 2 answers*, and it is dead with none. The line beside it says what the save will do before it is pressed, and what was saved after. |
| 4 · people | section 2 with **People** pressed, and section 5 | The same list, with *Files for* where *Their plumber* was. A person's page: the name, how many companies they file for, and one row a company with its permits, its open jobs, its newest and whether it is ours. The line that says only what the permits say is on the page. |
| 5 · who holds the work | section 6 | Ten names, each with its two bars, dollars above and permits below, green or grey, and both numbers at the right. One sentence over them with four numbers: the two shares of the companies we have priced for, and the two of those we never have. |

Three things in the drawing are made up and are not to be copied: every name and number, the counts in the sentence over the ten bars, and the four words for a job's standing where the app already has its own (`PLACE_WORDS` and `CLOSED_WORDS` in `src/lib/research/permitBuilders.ts`).

## The pick

**One page a name, one call for every job, and a share for every company.**

1. **The list sorts both ways.** One switch: *Companies* or *People*. Any column sorts. Three chips narrow it: *Everyone*, *Ours*, *Not ours yet*. A name is *ours* when we priced a job for it in two years, the rule the app has (`OUR_BID_DAYS` in `src/lib/research/ourBids.ts`), or a person tied it to a customer.
2. **Two shares beside every name.** The dollars declared on its commercial permits, as a part of all the dollars declared on the permits we hold. And its permits, as a part of all the permits. Each is a bar, the dollars dark and the permits light, green for ours and grey for not. Either column sorts. The owner's answer of 2026-12-01 is both, under call 1.
3. **A company's profile.** Its own page, with an address of its own. The names it files under, folded. Four numbers: jobs open now, its two shares and its rank on each, how many plumbers it has used, our bids in two years. Then *Working on now*, every open permit with where it stands with us: on the skim, investigating, pursuing, passed and why, or has a plumber and which. Then who to ask for, who files their permits, who they use, and us and them.
4. **One call, every job.** The press on a profile is *Call about all 5 jobs*. The call's screen lists every open job with four answers a job: *Open to us*, *Has a plumber*, *Not out to bid yet*, *Did not come up*. One press saves one call and an answer on each job. A job that is open to us goes to Pursuing. A job with no answer stays where it is. This is the owner's first purpose.
5. **A person's profile.** For the name that files. The companies they file for, the permits on each, how many are open, and whether each company is ours. A person who files for several companies sees jobs across all of them.
6. **Who holds the work.** The ten companies with the most declared value, each with its two bars, green or grey, and one sentence: what part is with companies we have priced for, what part is with companies we never have, and what part is spread over the rest. Market says this for plumbers today. This says it for the companies that hire them. This is the owner's second purpose.

## How a person gets there

The owner's question on 2026-12-01, after *I like what you've done, let's roll with it*:

> how can a user view the sort by company or by the person files view?

The list is not a new page. It is the **Builders** view the Permits tab has today, with a switch added. Six ways in, drawn in the mock-up under the list.

1. **The Permits tab.** Prospects → Permits → **Builders**. The tab's row of views reads *Skim · Investigating · Pursuing · Closed · Builders · Market · Ledger · Map* today, and Builders already rides the address (`/prospects?tab=permits&view=builders`, `src/lib/research/permitsLink.ts`). Under it, the switch **Companies** or **People**. The switch rides the address too, so a link opens on the side it was sent from.
2. **A name, anywhere it is drawn.** On a skim card's *Who* line, in the ledger, on Market's call list and its table. A press on the name opens its sheet over the permit, and the sheet's press **Everything they are working on** opens that company's profile. The sheet comes first by the owner's answer on 2026-12-03, call 8.
3. **The calling deck.** A lead that came from a permit gets a press, *Everything they are working on*, which opens the profile with the call's screen one press away. Built on 2026-12-04 (v2.9317).
4. **The search.** A company's name or a person's, typed in the app's search, opens its profile. Built for a company on 2026-12-04 (v2.9312). A person's page is built (v2.9322), and a person's name opens it from the search since 2026-12-04 (v2.9323).
5. **Prospects → Overview.** The Jobs funnel's Identify box gets a second press beside *Skim permits*: *See who is building*.
6. **A customer's record.** Where a name is tied to a customer, the customer's page links to the profile, and the profile links back.

One thing changes on the way in. The Permits tab's picker holds one city at a time today. The list needs *All five cities* as a choice, and it is the one the list opens on, since a company's whole book is the point. This is call 4.

## Is this the best we can do?

Four other ways were weighed.

- **More columns on Builders, and no profile.** It is the smallest change, and it is step 1. It cannot be the whole answer, because the owner's first purpose is a call, and a row is not something a person can hold a call from.
- **Put the profile on the customer's record.** A company we already work with has one. Most of the names here are not customers, which is the point of the second purpose. A profile that needs a customer first would leave out exactly the companies he wants to see. Where a name is tied to a customer, the profile links to it.
- **Buy the picture from a lead service.** They sell exactly this. We would be reading someone else's view of the same public permits, with no tie to our own bids, calls and marks. The permits are already here each morning.
- **Research a person the way #464 researches a builder.** No. A company's website is a company's own word about itself. A person on a permit is named there because the city requires it. The person's page shows what the permits say and nothing else.

Three things this card does not claim.

- **The share is of the permits we hold, not of the market.** Five cities, commercial permits, above the deck's floor, since the day the first pull read back to. `permitReach.ts` already makes every count say how far back it can see, and the share must use it. A name can also hold work the cities never show us.
- **Declared value is the filer's own number.** Some leave it blank and some round it. The permits' bar is the check on the dollars' bar, and a name whose permits declare nothing has only the one.
- **A profile is only as whole as the folding of names.** Two spellings the app has not folded are two profiles, each with half the picture. The page says which names it folded, so a person can see what is missing.

## How this sits beside card #464

Card #464 has a robot research the builder behind a wanted permit, and writes a call sheet. Both belong on the profile, not on the permit. A company is researched once, and every one of its permits reads the same note. The call sheet's *true things worth saying* become the top of the call's screen here. Whoever builds either card first should give the note its home on the company.

## The calls, each with a pick

1. **What the share counts.** Asked on 2026-12-01, *Should a company's share count dollars declared, number of permits, or both?*, with the answers *Dollars, count beside* and *Both as bars*. The owner's answer the same day: *Both as bars*. So every name has two bars and two shares, the dollars declared and the permits themselves. Dollars say who holds the big work. The count says who is busy. A name with a long dollars bar and a short permits bar holds a few big jobs.
2. **How far back.** The pick: twelve months, or as far as the records reach where that is less, said on the page. It is the window Builders uses (`BUILDER_PERMIT_DAYS`).
3. **What makes a name ours.** The pick: a bid from us in two years, or a person's word that ties the name to a customer. A company we called and never priced for is still *not ours yet*.
4. **Which cities a profile covers.** The pick: all five at once. Builders shows one city at a time today, and a company's whole book is the point of a profile.
5. **What a person's page may hold.** The pick: only what the permits say. The name, the company on the line, and the jobs. No lookup, no mark and no notes on a person.
6. **Who sees profiles.** The pick: everyone who reads permits today, the office and the estimators.
7. **Whether one call may answer a job nobody has skimmed.** The pick: yes. A job the builder says is open to us goes to Pursuing with the call as its reason, and the skim never sees it. A job they say has a plumber is closed the same way.
8. **What a press on a name opens.** Asked on 2026-12-03, *when a person presses a company's name on a skim card or on Market, what opens?*, with *Its sheet first* the recommended answer and the page straight away the other. The owner's answer the same day: *Its sheet first*. So a name opens its sheet, as v2.9277 built it, and the sheet's press opens the page. Nothing is left to build on this call.

**Answered on 2026-12-02.** Asked on a question card, *Does that take all six picks on its open calls?*, the answer was *Yes, all six*. Calls 2 to 7 stand as picked. The window is twelve months. A name is ours by a bid from us in two years or by a person's word. A profile covers all five cities at once. A person's page holds only what the permits say. Everyone who reads permits today sees profiles. One call may answer a job nobody skimmed.

## Where it plugs in

| File | What it holds | What changes |
|---|---|---|
| the `research_builders` read and `BuilderRow` in `src/lib/research/permitBuilders.ts` | a name's permits, open jobs, plumber, bids and mark, for one city | step 1: the declared value, and the read across every city. A migration, alone, before its client |
| new `src/lib/research/builderShare.ts` and its test | nothing yet | step 1: a name's two shares and its rank on each, from the rows and `recordsReach`, and the sentence of step 5. Pure |
| new `src/lib/research/builderProfile.ts` and its test | nothing yet | step 2: one company's page from the rows already read: its folded names, its four numbers, its open jobs with where each stands. Pure |
| `src/lib/research/permitPublic.ts`, `builderLookups.ts`, `builderAnswers.ts`, `ourBids.ts`, `permitMarketShape.ts` | the other permits one name pulled, the looked-up facts, the names tied to customers, our bids, the plumbers a builder uses | read by the profile, not changed |
| `src/lib/research/nameLikeness.ts`, `lookAlikeWorklist.ts` | which names are one company | read by the profile. The page lists what it folded |
| `approachFromPermit` in `src/lib/research/permitResearchIo.ts`, `permit_verdicts`, `prospects`, `prospect_jobs`, the calling deck's log (`src/lib/prospects/callLogState.ts`) | a pursue makes or reuses the company's lead and adds a job, an answer is a row, a call is logged on the lead | step 3: one save writes the call once and an answer a job, through the writers that exist |
| `contactParts` in `supabase/functions/_shared/permitLookup.ts` | the person and the company on a contact line | step 4: the key a person's permits group on |
| `src/pages/Prospects.tsx`, `src/lib/prospects/funnelPlace.ts`, `src/lib/research/permitsLink.ts`, `src/components/prospects/ProspectsResearchTab.tsx` | the page's addresses, which funnel step each is, the Permits tab's views and its city picker | step 1: *All five cities* on the picker · step 2: an address for a company's profile · step 4: the switch on the address, and an address for a person's profile |
| `src/lib/search/doors.ts`, `src/lib/prospects/funnelOverview.ts` | the search's doors, and the Overview's Identify box | step 2: a name on a permit opens its profile from the search · the Overview's second press |
| `docs/twins/APP_DIRECTORY.md`, `docs/GLOSSARY.md`, `src/content/help/` | the pages and their guides | every step that adds a screen |

## The plan

Smallest first. Each step is one pull request with its release note and its fragment.

1. **Dollars, the two shares and sorting on Builders (M).** The value and the every-city read, `builderShare.ts`, the two bars, any column sorts, and the three chips. Useful alone: it is the second purpose in its plainest form.
   - **The migration is written** (v2.9261, 2026-12-02): `research_builders_v2(p_cities text[])`, which gives a name one row over every city asked for, with `declared`, `declared_permits` and `cities` beside what `research_builders` gives. The old function stands until the client leaves it. Two things the list's words must respect: an application and the permit issued from it are two rows and both add their dollars, and the read uses no value floor, as Builders never has.
   - **The client is written** (v2.9263, 2026-12-02): `builderShare.ts`, the two bars, the headings that sort, the chips *Everyone*, *Ours* and *Not ours yet*, the count drawn, the line of where the records start, and *All five cities* on the picker. Where it differs from the drawing is said in `docs/recent-features/v2.9263.md`: the old chips and the search are kept, the mark and the last permit moved into the name's cell, and over every city *Looks like a customer* and *Read back to* wait for a city to be picked.
   - **The migration is pushed** (2026-12-03, 04:21 UTC), read back by `npm run check:migration-drift`.
   - **Left to do:** the client's look after its deploy. The *Companies or People* switch is step 4's.
2. **A company's profile (M).** `builderProfile.ts`, the page and its address, opened from a row on Builders, from a name wherever it is drawn, from the search, from the Overview and from a tied customer's record.
   - **The page is written** (v2.9266, 2026-12-02): `builderProfile.ts`, `PermitBuilderProfile`, the address `view=builders&builder=<key>`, and the first way in, a name on Builders. Where it differs from the drawing is said in `docs/recent-features/v2.9266.md`: a job is open while no plumbing permit sits on it, the chips use the tab's own words, plumbers are counted on the jobs that name one, and the press *Call about all 5 jobs*, *Never called* and *Also files for 2 other companies* wait for steps 3 and 4.
   - **Four more ways in are written** (v2.9277, 2026-12-03): the press **Everything they are working on** on the card of who pulled it and on the builder's sheet over Market, *See who is building* on the Overview's Identify box, and a tied customer's record, where the Permits tab links a name to its page and the page links back. A name opens its sheet first and the page is one press further. That was a call, said in `docs/recent-features/v2.9277.md`, and the owner's answer on 2026-12-03 is the sheet first (call 8).
   - **The press is mended** (v2.9291, 2026-12-03, finding 870): on the live site the press closed its card and opened nothing, since the open tab wrote its old view back over the address. The tab follows its address now, and Back from the page returns to the skim or to Market.
   - **The search is written** (v2.9312, 2026-12-04): a company's name typed in the app's search is a row under **Builders on permits**, and the row opens its page (`builderSearch.ts`, `builderSearchIo.ts`, the door kind `builder`). The office and an estimator see the group, the Permits door's own rule. The names are read once a session, when the box first opens, through `research_builders_v2` with five columns. A person's name is step 4's, since a person has no page yet.
   - **Finding 895 is mended** (v2.9367, 2026-12-05): a page said *No plumbing permit on any of their jobs yet* beside a row that read *7 permits, 4 open now*. Builders counts every permit of a name, the ones read back as history among them, and the page reads the skim's rows, which leave those out. The page now adds up to the name's row on Builders: *Who they use* and the line over *Working on now* take the plumbing permits the page does not hold from the row, and the open permits it does not list are said in words there and on the *open now* tile.
   - **A call for the owner, saved 2026-12-05: should the page read history too?** The jobs listed under *Working on now* and who files are still the skim's permits, so a permit read back as history is counted in words and is not a job to open on the page. The pick put to him: read history for the counts and not for the jobs. It takes a read of its own, a migration.
   - **Finding 895's look passed** (2026-12-05, the run's web walker, one company at 1280): the row read 7 permits, 4 open now, and the page read 3 open jobs, 3 more with a plumbing permit, and 1 more with no plumbing permit said in words, the row's own numbers.
   - **Left to do:** the calling deck's press is step 3's.
3. **One call, every job (M).** The call's screen, the four answers, and the one save. The calling deck's press on a lead that came from a permit.
   - **The call is written** (v2.9316, 2026-12-04): the press *Call about all 5 jobs* on a profile, the call's card with four answers a job, and one save that logs one call on the company's lead and writes an answer on each job answered (`builderCall.ts`, `builderCallIo.ts`, `BuilderCallCard`). An answer is held to where the job stands, so a call never undoes a better answer. Four small picks nobody was asked about are in its fragment, each with its undo: what *Not out to bid yet* writes, a lead made when the company has none, that lead's note, and whom a pursued job is handed to.
   - **The calling deck's press is written** in a change of its own (#10820).
   - ***Never called* is written** (v2.9482, 2026-12-07): under *Us and them* a company's page says *Never called*, or the last call logged on a lead of its name with the day, the caller and the count (`builderLastCall.ts`, `builderLastCallIo.ts`). A reader the leads do not read to gets no line. Three small picks nobody was asked about are in its fragment, each with its undo.
   - **A call answers Market's call list** (v2.9492, 2026-12-07, the owner's answer the same day): a saved call with a job *Open to us* marks the name Pursuing there, with the row Market's own press appends, and any other call leaves the list alone (`callMarketJob`, the writer `market`). Three small picks nobody was asked about are in its fragment, each with its undo.
   - **Left to do:** the walk on a ZZ Test name, under *How to verify*. One thing the call does not do yet: the call on the person's Messages thread, held until a ZZ Test permit can be made and the call walked.
4. **People (M).** The *People* side of the list, and a person's page.
   - **The read is written** (v2.9320, 2026-12-04, a migration alone): `research_builder_contacts(p_cities)` hands over Builders' own permits counted by the company's key and the line the city wrote, in one value. The five cities hold 1,789 lines. The browser splits each line into its person and its company with `contactParts`, the one copy of that rule, so no second copy lives in SQL. The lines of a company add up to its row on Builders, and the bed holds the two together. Pushed on 2026-12-04, and on prod its answer agrees with Builders: 1,726 companies, 4,668 permits and 2,444 open on both.
   - **The People side is written** (v2.9322, 2026-12-04): the switch **Companies** or **People** over the list, on the address as `who=people`, the People list with *Files for* where *Their plumber* is, and a person's page on `person=<key>` with one row a company (`builderPeople.ts`, `PermitPeople`). Five small picks nobody was asked about are in its fragment, each with its undo: who is a person, what a person's share is a part of, when a person is ours, our bids for a person with several companies, and the words for the window.
   - **A person's name in the search is written** (v2.9323, 2026-12-04): the name finds the person under *Builders on permits* and opens their page (`personSearch.ts`).
   - ***Also files for 2 other companies* is written** (v2.9327, 2026-12-04): on a company's profile, under a person who files its permits and files for other companies too, a line that opens the person's page (`filerAlsoFiles.ts`, `FilerAlsoFiles`).
   - **Finding 989 is mended** (v2.9452, 2026-12-07): a name of one or two letters is not a person, so an initial or a suffix like *LP* no longer heads the People list with unrelated companies under it. It was a pick taken overnight, and one revert undoes it.
   - **Left to do:** the first look on the live site.
5. **Who holds the work (S).** The ten bars and the sentence, on Market beside the plumbers' part.
   - **The box is written** (v2.9325, 2026-12-04): **Who holds the work, by company** under the clock on Market, the ten names with the most dollars declared over all five cities, each with its two bars, and the line of what part is ours (`builderHolders.ts`, `WhoHoldsByCompany`). Six small picks nobody was asked about are in its fragment, each with its undo.
   - **Left to do:** the first look on the live site.
6. **The names (M).** The profile's list of what it folded, and a press to fold a name it missed, on the work `lookAlikeWorklist.ts` already does.
   - **The list is written** (v2.9483, 2026-12-07): the box **Filed under** on a company's page lists every spelling on its permits with a count on each, the page's own name marked, from two spellings up (`filedUnder` in `builderProfile.ts`). Before it the page named three spellings and counted the rest.
   - **The press is to build** (the owner's answer of 2026-12-07, call 5). The app ties a name on a permit to a customer on a person's word (`builder_customer_answers`). Nothing holds a tie between two names on permits, so the press needs a table of its own, with Take back, and a rule for which counts honour it.

**Finding 896 is to build** (the walk of 2026-12-05, the owner's answer of 2026-12-07, call 1). A city can write one job's value on each of its permits, and the list adds it once a permit: the first row by dollars held four permits of one job, the same address, day and value. The hand sum still equals the row, as *How to verify* asks. The pick put to him: permits of one name at one address with the same value count their value once. It is a migration to the Builders read, and the hand check below changes with it.

## The calls of 2026-12-07

Put to the owner through the managing session on 2026-12-07, each with a pick. His answer the same day: *Picks stand.*

1. **One job's value on each of its permits (finding 896).** Permits of one name at one address with the same value count their dollars once. A migration to the Builders read. **Built and pushed** (v2.9495, `20261207192634`).
2. **Should a company's page read history too.** No: it stays as built. Since v2.9367 the page says the difference in words and its numbers add up to the list's.
3. **A way to make a ZZ Test permit,** so step 3's call can be walked and leave nothing behind. **Not this run.** An earlier yes was for a pair of verbs on the dev seat that makes two test permits and removes them with their answers. It is built when a seat that holds the dev key will make the walk.
4. **A name of one or two letters is not a person (finding 989, v2.9452).** Kept.
5. **What the press that folds a name writes (step 6).** A person's word in a table of its own, with Take back, the way a name is tied to a customer. **Built**: the table (v2.9498, `20261207193526`, pushed) and the press on a company's page (v2.9501). Nothing on the database reads an answer: the browser folds the rows, so Take back needs nothing there.
6. **Whether a saved call answers the name on Market's call list.** A call with a job *Open to us* marks the name Pursuing there, as Market's own press does, and any other call leaves the list alone. **Built** (v2.9492).

## The looks owed

Each is read only, on the live site, and belongs to whoever walks.

- Step 1: time the first draw on *All five cities*, and hold three names' dollars to the Ledger.
- Step 2: time the first draw of a company's page.
- Step 4: the People side, a person's page, and *Also files for* on a company's page.
- Step 5: the box **Who holds the work, by company** on Market.
- *Never called* (v2.9482): the road is in `docs/recent-features/v2.9482.md` under *The look owed*.
- *Filed under* (v2.9483): the road is in `docs/recent-features/v2.9483.md` under *The look owed*.
- Finding 1032, mended in v2.9509: the box's second line says what its counts count. The road is in `docs/recent-features/v2.9509.md` under *The look owed*.
- One job's dollars once (v2.9495): the road is in `docs/recent-features/v2.9495.md`.
- The press that folds a name (v2.9501) writes, so it is not a look: its walk is in `docs/recent-features/v2.9501.md` and waits on a ZZ Test permit.

## How to verify

A local preview reads the live site. Look only. Save no call on a real company.

- After step 1, pick three names and add their permits' declared values by hand from the ledger, a value written twice at one address once (v2.9495, finding 896) and a value written on one day at a site's units and buildings once (v2.9521, finding 1030). Each is the row's number. The dollars' shares of every row add to 100, and so do the permits' shares.
- A count that reaches back less than twelve months says the day its records start.
- After step 2, a profile's open jobs are the ones the ledger shows for every name the page says it folded.
- After step 3, on a ZZ test name, one save leaves one call on the lead and one answer on each job answered, and a job with no answer is where it was.
- Opening a profile adds no read that runs again and again: count the requests for ten seconds after it has drawn.

## Run 24's note (2026-12-06)

The card's call on a company could not be walked on a ZZ Test name. No press makes a permit row, and a saved call writes a `permit_verdicts` row that nothing deletes, so the walk would leave a row behind. The four ways in and the app search are read without a write. Reported by `walking-2`.

## What this card leaves alone

- Card #405, the Market page: its call list, its table, its clock and the plumbers' part. Step 5 adds a part beside them.
- Card #302, the skim, and card #464, the sheet and the bands.
- A builder's mark, the lookups and their checks. The profile shows them and does not change how they are set.
- The customers' own records.
