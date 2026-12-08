---
name: "The Scoreboard: our permits beside every other plumber's, Austin to San Antonio"
number: 466
group: close
status: asked 2026-12-01 by the owner · the card and the mock-up written · the owner's answer the same day: every plumbing permit is counted · step 1 built 2026-12-02, the ranking kernel (v2.9235) · calls 2 to 7 answered 2026-12-02, every pick stands · step 2's read built 2026-12-04 (v2.9309), a migration alone · step 2's page built 2026-12-04 (v2.9310), opened by its address and the search · step 3's tab built 2026-12-04 (v2.9329), second in the Bridge's row, with no place on it yet · step 4's table and its writer built 2026-12-07 (v2.9434) · step 4's screen built 2026-12-07 (v2.9440), the third tile, the places moved and the pill on the tab · all four looks made on the live site 2026-12-07 by the walker of run 26: looks 1, 2 and 4 passed, and look 3 passed as far as it can be read with no name of ours on Settings → Company · the person's yes the same day to filling November's row from the permits held, not started
summary: >
  The owner wants a fourth tab beside The Bridge, The Console and The Punch list: The Scoreboard.
  It sets our company's permits beside every other company's in the area we work, Austin to San
  Antonio, numbered from first place down to wherever we stand, with our place shown on the tab
  itself. The app already reads the plumbing permits of five cities each morning, already ranks a
  city's plumbers by the jobs that name them, and already knows which names on a permit are ours.
  It ranks one city at a time, names the top five, and never says where we are. This card is the
  whole list across the five cities, our row in it, our place on the tab, what the next place up
  would take, and how our place has moved.
next: A name of ours on Settings → Company, which the owner adds. Until then no place, no pill on the tab and no *Moved* can be read. Then November's row, filled from the permits held so *Moved* reads from day one: the person said yes on 2026-12-07 and it is not started. All four steps are built (v2.9440), and the looks passed on 2026-12-07 as far as they can be read without a name. The row of tabs passed at a phone's width on 2026-12-08.
size: M as a train of four (S · M · S · S)
blocker: Nothing. All seven calls are answered.
opinion: build — the permits are already here each morning and the plumbers are already counted, a city at a time, so the page is mostly a wider reading of what is held
---

# The Scoreboard (#466)

## The ask, in the owner's words

2026-12-01:

> In the bridge, I would like to add one more card on top of the Bridge, Console, and Punch list,
> and it is going to be the "Scoreboard" page and on that page I would like to see our company's
> permits next to every other companies permits in the areas we work in (Austin to San Antonio)
> where there is a #1 through whatever number we are and I would like to see our score on the card
>
> would you be able to help me mock this up as well and add it to a punchlist card

*Card* in his words is a tab of the row card #463 draws. So: a fourth tab, a ranked list from first place down to us, and our place on the tab.

## What the app holds today

Read in the code on 2026-12-01.

- **The area is already the one he names.** The morning read covers five cities, San Antonio, Austin, New Braunfels, San Marcos and Seguin (`PERMIT_CITIES` in `supabase/functions/_shared/permitCities.ts`).
- **Plumbing permits are read with the building permits,** and a building permit carries the plumber its plumbing permit names.
- **Plumbers are ranked already, a city at a time.** Prospects → Permits → Market has *who holds the work*: `plumbersByJobs` in `src/lib/research/permitMarketShape.ts` counts, for twelve months, the building permits whose plumbing permit names a plumber, folds two spellings of one name, and answers the top five and one line for the rest. It is drawn only where a city's permits name plumbers.
- **The app knows which names are us.** The owner or a dev lists them on Settings → Company, the company as a city writes it and a master plumber's own name when he files under it (`src/lib/research/ourNames.ts`, `isOurName`). The match is exact on the feed's own key and nothing looser, since a wrong *ours* hides a lost job.
- **Every count already says how far back it can see** (`recordsReach` in `src/lib/research/permitReach.ts`). A city's records start on the day the first read went back to.

What is missing is small and exact. The ranking is one city, five names, and it does not look for us.

## The mock-up

[`mockup.html`](mockup.html). The page in a window at a laptop's width and a phone's, on made-up companies. The switch for what is counted can be pressed, and so can the press that shows the plumbers below us.

**The mock-up is the look to build.** The owner's word of 2026-12-01 on the cards drawn that day is that a build should look like its drawing. Where the app's own rules and the drawing differ, the app's rules win, and the difference is said in the step's pull request: the theme's colours, the app's own tab, chip and press styles, and `ValueSentence` for a value inside a sentence.

| Step | Its drawing | What must match |
|---|---|---|
| 2 · the page | section 1 | Three tiles: *Our place*, large and green, with *of 212 plumbers*, our count, our share and how many places we moved; *The next place up*, with how many more it takes and whom it passes; *Our place by month*, a line for twelve months where up is better. Two switches under them: what is counted, and how far back. A row of chips, *All five cities* and one a city, each with our place there. Then the list: place, plumber, the count, a bar with the share, how many places it moved, and whom it plumbs most for. Our row is tinted green and bold. The list runs from first place to us, and one press shows the rest. One line under it says what is counted and what is left out. |
| 3 · the tab | the row at the top of both windows | Four tabs in this order: *The Bridge*, *The Scoreboard*, *The Console*, *The Punch list*. Our place rides the Scoreboard's tab as a small pill, *#14*, lit or not. On a phone the four read *Bridge*, *Scoreboard*, *Console*, *Punch list*, each 44 px tall, on one line. |
| every step, on a phone | section 2 | The tiles one over the other. The list keeps place, name, count and bar, and leaves the move and the builder to a wider screen. |

Made up in the drawing, and not to be copied: every company, count and place.

## The pick

**One list across the five cities, our row in it, and our place on the tab.**

1. **The list.** Every plumber the five cities' permits name, most first, each with a place. It runs from first place down to us, as the owner asked, and one press shows the plumbers below us. Our row is marked.
2. **Our place, large.** *#14 of 212 plumbers*, with our count, our share of all of it, and how many places we moved since last month.
3. **The next place up.** *3 more permits passes Marlow Mechanical, who has 40.* It turns a place into something a person can do.
4. **Our place by month.** One line, twelve months. It is the only part that needs a record kept.
5. **Our place in each city.** A chip a city. A press narrows the list to that city. We are high in a small city and low in a big one, and one number hides that.
6. **What is counted is a switch,** not a setting: every plumbing permit, or only the commercial jobs a plumber is named on. The page opens on every permit, the owner's answer of 2026-12-01 under call 1. The mock-up draws us fourteenth one way and sixth the other, to show that the measure is the score.
7. **The fourth tab,** with our place on it, by every permit over twelve months across the five cities. It is seen from the Bridge, the Console and the Punch list without opening the page. It does not change when a reader presses a switch or a city on the page.

The page writes nothing. A plumber's name opens what the app holds about them, where it holds anything.

## Is this the best we can do?

Four other ways were weighed.

- **A fifth part on the Market page.** The plumbers' part is already there, and this is the same reading. It loses because the owner asked for a page the owner opens, beside the Bridge. Market is a tool for the office deciding whom to call. The two should read through one kernel so they cannot disagree.
- **Our place alone, on the Bridge, with no page.** One number is cheap and would be seen every day. Alone it is a number nobody can check or act on. The page is what makes the number mean something, and the tab carries the number anyway.
- **Rank by dollars.** Card #465 ranks builders by the dollars their permits declare. A plumbing permit declares little or nothing, so the dollars would be the building's and not the plumbing's. Permits are what a plumber pulls, and they are what he asked for.
- **Rank builders, not plumbers.** That is card #465's *who holds the work*, and it answers a different question: whom to ask for work. This one asks where we stand among the companies that do what we do.

Three things this card does not claim.

- **A permit is not a job's size.** A water heater is one permit and so is a hospital. That is why the commercial count is one press away, and why the list says whom each plumber works for most.
- **It is the five cities and not the region.** Work in the county outside a city's limits, and in the towns between, is on no feed we read. A city whose feed does not name the plumber is left out, and the page says which.
- **Our own count is only as right as the list of our names.** A permit filed under a name nobody has added on Settings → Company counts for a stranger. The page shows the names it counted as ours, so a missing one is seen.

## The calls, each with a pick

1. **What is counted.** Asked on 2026-12-01, *Should the Scoreboard count every plumbing permit, or only commercial jobs?*, with the answers *Every permit* and *Commercial jobs only*. The owner's answer the same day: *Every permit*. So the page opens on every plumbing permit, and the place on the tab is that count's place. The commercial jobs stay as the switch's other side, one press away, and the tab does not follow the switch.
2. **Where the tab sits.** The pick: second, after The Bridge. The Bridge is where the company stands inside. The Scoreboard is where it stands outside. The Console and the Punch list are the work.
3. **Four tabs on a phone.** The pick: they drop *The* and read *Bridge*, *Scoreboard*, *Console*, *Punch list*, which fits 375 px. The other answer is a row that slides sideways.
4. **How far back.** The pick: twelve months, with 90 days and this month as the switch's other sides. A year says who is big. A month says who is busy now.
5. **Who opens it.** The pick: the owner and a dev, as the Bridge. It is a page a crew would like to see. If the owner wants that, it is one rule to change and nothing private is on the page.
6. **The name.** The app already has a *Scoreboard*: Bids → Robots → Scoreboard, how close the robots are to our numbers. The search answers to the word for it. The pick: the new page is *The Scoreboard*, and the robots' page is written *Robot scoreboard* in full wherever a person reads it, as the search's own label already does. Card #463 has the same clash with *Console* and the same pick.
7. **What moves a place.** The pick: the place a month ago, by the same count. It needs one record a month kept, since the feed is read back only so far.

**Answered on 2026-12-02.** Calls 2 to 7 were asked on one question card, each pick listed, and the answer was *Every pick*. The tab sits second, after The Bridge. On a phone the tabs drop *The*. The list reads twelve months, with 90 days and this month as the switch's other sides. The owner and a dev open it. The page is *The Scoreboard*, and the robots' page reads *Robot scoreboard*. A place moves against the place a month ago, with one record a month kept.

## Where it plugs in

| File | What it holds | What changes |
|---|---|---|
| `src/lib/research/permitMarketShape.ts` | `plumbersByJobs`: one city, twelve months, the top five and one line for the rest | step 1: the same count across every city, the whole list, and the count of plumbing permits beside the count of jobs. Market reads the wider function, so the two pages agree |
| new `src/lib/scoreboard/scoreboard.ts` and its test | nothing yet | step 1: from the ranked list and the names that are ours, our place, our share, the next place up and what it takes, and our place in each city. Pure |
| `src/lib/research/ourNames.ts`, `ourNamesIo.ts` | the names that are us, and `isOurName` | read to find our row, not changed |
| `src/lib/research/permitReach.ts` | how far back a count can see | read for the line under the list |
| the read of the permits behind Market (`src/lib/research/permitMarketIo.ts`) | a city's permits for Market | step 2: the five cities at once. To check: whether the plumbing permits themselves are read here, or only the building permits that carry a plumber |
| a new table for a place a month, with its page under `docs/migrations/` | nothing yet | step 4: one row a month and a count, written by the morning read. A migration, alone, before its client |
| new `src/pages/Scoreboard.tsx` and its render smoke, `src/App.tsx` | nothing yet | step 2: the page and its route, `/scoreboard` |
| `src/lib/bridge/sisterPages.ts` and `BridgeSisterTabs.tsx`, which card #463's step 1 makes | the row of tabs | step 3: a fourth page in the list, and a small value a tab may carry |
| `src/lib/search/doors.ts`, `src/lib/settings/devDoors.ts`, `src/lib/roleGate.ts`, `src/lib/bids/bidsLenses.ts` | the search's doors, the dev doors, where a refused role lands, the robots' lens named *Scoreboard* | step 2: the page's rows · the robots' page by its full name |
| `docs/twins/APP_DIRECTORY.md`, `docs/GLOSSARY.md`, `docs/ACCESS_CONTROL.md`, `src/content/help/` | the pages, their words and their guide | step 2 |

## The plan

Smallest first. Each step is one pull request with its release note and its fragment.

1. **The ranking as a kernel (S).** The wider count and `scoreboard.ts`, with tests. Nothing on screen.
2. **The page (M).** The route, the three tiles less the line by month, the two switches, the cities' chips and the list. Opened by its address and from the search until the tab exists.
3. **The tab, with our place on it (S).** After card #463's step 1, which makes the row. If this lands first, the page waits at its address.
4. **Our place by month (S).** The table, the morning's one row, the line on the third tile and the count of places moved.

## Left to do

Kept current by whoever builds. Read this first.

- **Step 1, the kernel: built** (v2.9235, 2026-12-02). `src/lib/scoreboard/scoreboard.ts` and `plumbersCounted` in `permitMarketShape.ts`. Nothing on screen.
- **Step 2, the page: built** (v2.9310, 2026-12-04). `src/pages/Scoreboard.tsx` at `/scoreboard`, over `scoreboardRead.ts` and `scoreboardIo.ts`. Opened by its address, the search and Settings → Dev doors. Guide `see-our-place-among-the-plumbers`.
  - **What the card left to check is settled: the plumbing permits themselves are read.** In San Antonio three in four plumbing permits are a trade's own permit, on a number no building permit carries (the read of 2026-12-03). A plumbing row on a building's own number names the building's applicant, never the plumber, so such a row counts for nobody.
  - **The read (v2.9309, 2026-12-04, a migration alone).** `scoreboard_permits(p_cities, p_since)` hands the page every plumbing permit of the cities in one value, grouped, with the city's own type on each entry, and the commercial jobs as `research_permits` names their plumber. A year is 27,067 permits, so a read a page at a time would be 27 requests.
  - **Picked with a call unanswered, not one of the seven: an irrigation, gas, sewer or backflow permit is not counted.** San Antonio files them under plumbing: of 23,339 plumbing permits in twelve months, 9,106 are general plumbing permits and 6,302 are irrigation. The pick is the rule the skim, Builders and the Market read by, a building's own plumbing permit. The foot of the page counts what it left out. **To undo it:** `countsAsPlumbing` in `scoreboardRead.ts` is one predicate, and the function leaves nothing out by type, so no migration is owed either way.
  - **Where the page differs from the drawing.** Two tiles, not three: *Our place by month*, the places moved under our place and the list's *Moved* column are step 4's. Whom a plumber plumbs most for comes from the year's commercial jobs, since a plumber's own permit names no builder. A plumber's name is not a press yet.
  - **The plan's row for step 2 also names the robots' lens on Bids** (`src/lib/bids/bidsLenses.ts`). It is renamed *Robot scoreboard*, call 6, in a change of its own (#10816).
- **Step 3, the tab: built** (v2.9329, 2026-12-04). *The Scoreboard* is the second tab of the Bridge's row (`src/lib/bridge/sisterPages.ts`), drawn for whoever may open the page (`canOpenScoreboard` in `src/lib/scoreboard/scoreboardAccess.ts`, the line the page gates itself by). The page draws the row first, and its lit tab is its one heading. On a phone the three tabs read *Bridge*, *Scoreboard*, *Punch list* and end at 273 px of 343.
  - **Our place is not on the tab yet.** The page's read is a year of permits, too much for a tab drawn on three other pages. Step 4's row a month is what the pill reads, so the pill comes with step 4.
  - **For card #463's Console tab:** three tabs leave 70 px of a 375 px phone's row, and *Console* at this type is about 83 px wide. Four tabs do not fit one line as the row is drawn today.
- **Step 4, our place by month: the table and its writer built** (v2.9434, 2026-12-07).
  - **The table.** `scoreboard_months`, one row a calendar month: the day of the count, our place, the plumbers, our permits, every counted permit, and every plumber's place by key, for the list's *Moved* column. The owner and a dev read it.
  - **The morning's one row.** `permit-pull` counts the view the page opens on after its feeds are read, and writes it under the month the day is in, over the row held. A finished month keeps its last morning's count.
  - **The pull counts in TypeScript, not the database,** so the tab's place is the page's by one set of rules (`supabase/functions/_shared/scoreboardMonth.ts`, held to the page's count by `scoreboardMonth.test.ts`).
  - **One count is kept, the one the tab carries:** every permit, twelve months, all five cities. The drawing shows a line and a *Moved* count on the commercial side too. No record is kept for that side, so the screen will draw them on the opening count alone.
  - **No month before the table has a row.** The first *places moved* reads in January 2027, against December's row.
- **Step 4, the screen: built** (v2.9440, 2026-12-07). The third tile, the places moved and the pill on the tab.
  - **The third tile, *Our place by month*.** One line for the last twelve months, up is better, with the first month on record named under it. A line needs two months that hold a place of ours. Until then the tile says so in words.
  - **Places moved.** Under *Our place*, one line: *Up 3 places since November.* In the list, a *Moved* column at a desk, off last month's row. Both are drawn only on the count the record is kept by.
  - **The pill.** The Scoreboard's tab carries our place, *#14*, on the Bridge, the Scoreboard and the Punch list, from the newest row, read once a session. No pill while no counted permit names us, or when the newest row is older than last month.
  - **Where the screen differs from the drawing.** The drawing has a line and a *Moved* count on the commercial side. One count is kept, so the tile never follows a switch and the places moved step aside off the opening count. The tile's words name the first month on record where the drawing says *a year ago*. The move under our place is words, *Up 3 places*, where the drawing has an arrow.
  - **The pill arrives after the row's first read,** so on the first sister page of a session the tabs after it move once by the pill's width. Later pages draw it at once. Within a page no press moves the row (finding 905's rule holds with the pill on).
  - **Asked of the managing session, not built:** fill November's row from the permits held, so the places moved read from day one and not from January 2027.
- **Finding 894, mended in v2.9366** (2026-12-05). The walker added the drawn shares of every row and got about 86: each row of one to five permits read *0%*. A share too small to say at one decimal now reads *under 0.1%*, the words Builders writes (`pct` in `scoreboard.ts`). **Look, half passed** (2026-12-05, the run's web walker, by address): the 25 rows drawn read no *0%* and the list fits at 375 wide. **Still owed:** *under 0.1%* itself, which sits behind **Show all**, a press.
- **Our own row waits on the owner.** Settings → Company holds no name a city writes for us, so the page reads *No counted permit names us* (read on prod 2026-12-05). Until a name is added there the first tile stays empty.

## How to verify

A local preview reads the live site. Look only.

- For one city, the first five names and their counts are the five Market draws today under *who holds the work*, with the switch on commercial jobs.
- Count our own row by hand: the permits in the ledger whose plumber is one of the names on Settings → Company. It is the row's number.
- The shares of every row add to 100.
- The place on the tab is the place on the page as it opens: every permit, twelve months, all five cities. Pressing a switch or a city changes the page and not the tab.
- A city with no named plumbers says so on its chip and adds nothing to the count.
- Opening the page adds no read that runs again and again: count the requests for ten seconds after it has drawn.

## What this card leaves alone

- Card #463's row of tabs, but for one more tab in it. Its other three pages are not touched.
- Card #405, the Market page, and its plumbers' part. They read the same kernel after step 1 and draw as they do.
- Card #465, the builders' shares. That is who hires plumbers. This is the plumbers.
- The list of our names and who may change it.
