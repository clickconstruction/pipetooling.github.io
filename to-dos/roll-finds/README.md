---
name: "State roll finds: a home for what a search turns up"
number: 454
group: gated
status: the six calls answered 2026-11-29 (run 11, every pick) · all four PRs built · the migration and the dev-seat pair on HOLD · nothing is on prod
summary: >
  A search of public, professional sources found an employer or a company's phone for about half the
  people it tried on the State roll. The app has nowhere to keep such a find with its source. This
  card gives it one: a table of finds, one fact a row, each with where it came from, whose line it
  is and how the person was matched. A find shows grey on the person's sheet until someone here
  checks it. A person can be marked do not contact. A dev-seat pair loads the search's files, and
  shows its counts before anything lands.
next: >
  The push desk pushes the migration, then the kernels and the screen merge, then the dev-seat pair merges and dev-mcp is deployed. The first load waits on the owner's yes.
ask: owner · decide · Say yes to the first load of the search's finds, once the plan's counts are read to you.
size: L as a train of five (S · S · M · M · S)
blocker: One migration push and one dev-mcp deploy, both on HOLD. Loading real finds waits on the person's own yes after the build.
opinion: build — the search is running now, and its files have no home but a private folder on one Mac
---

# State roll finds: a home for what a search turns up

Mock-up: [`mockup.html`](./mockup.html). Every person, license number, company, phone, address and link on it is made up.

This card is a branch of [#411, State roll](../state-roll/README.md). Read that card's *What bites here* and *Before anyone is called* first: both hold here too.

## The ask

The person, 2026-11-29, in the thread that ran the search, after seeing what it found:

> *"do you think the app well supports holding all this information? if not we should upgrade the app ... please let the master Docs handoff and thread management thread know so they can task a session"*

Earlier the same day the person looked at Prospects → State roll → Everyone and asked for more public information on the people there. A pilot tried five public sources on 25 people. It found something for 12, and a way to reach 10. Every phone it found was a company's main line, never a person's own.

## What the app holds today

Read on 2026-11-29, from the repo and through the dev seat, by shape only.

- **`license_roll`** holds the state's own columns and nothing else: name, rank, number, status, dates, ZIP, county, endorsements. A responsible master's row adds the company and, on about half, its address and phone as the board lists them. The pull writes it with the service key. Nobody signed in writes a row.
- **`license_roll_notes`** is the office's own words, free text, kept by license number and by name and ZIP. A note has no source, no kind and no check.
- **`team_prospects`** is the Hiring board. A card means we are recruiting the person, and its `phone_number` reads as the person's own. A company's front desk does not belong there.
- **`license_roll_left_off`** is a person who asked not to be listed. Their rows are deleted and stay away. It is not the same as *do not contact*: a person can stay on the roll and still be nobody's to call.
- **Add to Screen** (punch list #450) already makes a Hiring card from a person's sheet. It writes no phone, and puts the state's facts in the card's notes.

So a sourced find has no home. Kept as a note it loses its source and its check. Kept on a Hiring card it claims we are recruiting someone we have only looked up.

## Rulings already made

By the person, in run 11. They are settled and are not asked again below.

- **A match by name alone is doubtful and never counts as a find.**
- **BuildZoom is allowed for a company's phone and address, never as the only match for a person.**
- **Nobody is contacted** by the search or by this build.
- **No people-search site and no data broker** is a source.
- **Finds are written onto real roll rows only on the person's own yes, after the build.**

## The design

### One table, one fact a row

`license_roll_finds`. A row is one fact about one license on the roll, with where it came from.

| Column | What it holds |
|---|---|
| `roll_id` | The roll row the fact is about. The find is deleted with the row. |
| `kind` | `employer`, `phone`, `email` or `place`. |
| `value` | The fact as found: a company's name, a number, an address, a city. |
| `value_key` | The value folded for matching, worked out by the database: ten digits for a phone, lower case for an email, letters and digits for a name. |
| `owner_kind` | Whose line a phone or an email is: `own_company` or `employer`. There is no third choice, so a personal cell cannot be kept. |
| `source_url` | The page the fact was read on. |
| `source_kind` | `state_record`, `permit`, `company_site`, `listing`, `trade_directory`, `profile` or `review`. |
| `match_basis` | How the person was matched: `license_number`, `same_person_across_classes` or `city_employer`. Name alone is refused by the table. |
| `found_on`, `found_by` | The day it was found, and the search that found it. |
| `loaded_by`, `loaded_at` | The dev who loaded it, stamped by the database. |
| `verdict`, `checked_by`, `checked_by_name`, `checked_at` | Empty until a person here checks it. Then `right` or `wrong`, with who and when, stamped by the database. |

One row a fact: the same fact for the same license is kept once (`roll_id`, `kind`, `value_key`). A second source for it is not a second row.

### Do not contact

`license_roll_no_contact`, a table beside the roll, shaped like `license_roll_left_off`: kept by license number and by name and ZIP, with a note, who and when. A mark on the roll row itself would be lost when the row is, and a new rank is a new row with a new number.

A person marked this way stays on the roll. Their sheet opens with a red line that says so. Their finds are not drawn. **Add to Screen** is not offered. The loader holds every find for them and says how many.

### The person's sheet

A new block, **What a search found**, between the state's facts and the history.

- One find a line, values in place: the value in bold, then whose line it is as a chip (**Company line** or **Own company**), then the source as a link that names its kind.
- **A find is grey until a person checks it.** A grey line says *Not checked*, with two presses: **Mark checked** and **Not right**.
- A checked line turns to the page's own ink and says who checked it and when, with **Undo**.
- A find marked **Not right** folds under *Set aside as not right*, so the next load does not bring it back.
- A find older than a year with no check since reads *Found over a year ago. Check it again.*
- Every line that carries a phone says, under it, that the number reaches the company first.
- Everyone gains a chip, **Has finds**, with its count.

### Add to Screen carries the checked finds

The press that is there today writes the Hiring card. With this card it adds each find that is checked, right and not stale to the card's notes: the value, whose line it is and the source link. It still writes no `phone_number`.

### The loader

A dev-seat pair, `plan_roll_finds` → `apply_roll_finds`, over one dev-gated function in the database.

- The plan takes the search's rows as the call's input, a chunk at a time. It writes nothing.
- It answers counts: read, ready to land, already there, held as doubtful, held because the person is marked do not contact, held because the license is not on the roll, and refused with the reason.
- The apply quotes the plan's hash, runs the plan again and lands only what the plan named.
- Nothing in it reads a file, and no row of a real person passes through the repo.

## Where this differs from the search thread's proposal

The proposal was a report to check. Six differences, each with its reason.

1. **No `stale_after` column.** Staleness is one rule in one kernel: a year after the later of the day found and the day checked. A stored date would freeze the rule into every row.
2. **`do_not_contact` sits beside the roll, not on the row.** The row is deleted when a person moves out of our counties, and a new rank is a new row.
3. **A check has a verdict.** *Wrong* is kept as a row, so the next load does not bring the same find back as new.
4. **`phone_owner` became `owner_kind` and covers an email too.** Both of the pilot's emails were the company's.
5. **A match by name alone cannot be stored at all.** The table's own check refuses it, so the ruling does not rest on the loader.
6. **Add to Hiring board is the press that exists.** *Add to Screen* already makes the card. It gains the checked finds and stays one press.

## The calls, answered

Answered 2026-11-29 by the person, through run 11's managing session, with "Yes, every pick" to a sheet that carried each pick as written here. The differences from the search thread's proposal were on the same sheet and stand.


1. **Who may read a find, and who may check one.** Answered: the people who hold the Hiring switch, for both, as for every roll table. A training account, a digital twin and an archived account check nothing.
2. **Where do not contact lives, and who sets and lifts it.** Answered: beside the roll, as above. Any Hiring holder sets it, with a note. Only a master or a dev lifts it, so one person's slip cannot undo another's promise.
3. **What Add to Screen carries, and whether a company's line may fill a person's phone.** Answered: the checked finds go in the card's notes with their sources. **A company's line never fills `phone_number`**, an owner's own company included: that box feeds *OK to text*, and a front desk is not a person's cell.
4. **How long before a find reads as stale.** Answered: one year after the later of the day found and the day checked. People change employers, and the pilot met three different phones for one company.
5. **Whether doubtful matches are stored.** Answered: no. They stay in the private sheet. The loader counts them and holds them, and the table refuses them.
6. **Whether a second source for the same fact is kept.** Answered: no, one row a fact, the strongest source kept: a state record, then a permit, a company's own site, a trade directory, a profile, a listing, a review.

## The train

One change a PR. Nothing here is on prod until the push desk makes its push or its deploy.

| # | PR | Owes on prod | Opens |
|---|---|---|---|
| 1 | **The migration.** `license_roll_finds`, `license_roll_no_contact`, the key function, the check trigger and the loader's function `license_roll_finds_load`. A SQL bed. | One `supabase db push`, then the types PR. | HOLD, unarmed. |
| 2 | **The kernels.** A find's words, the grouping for a person, staleness, the fold that matches the database's key, the notes a Hiring card gains. Unit tests. | Nothing. | Armed. |
| 3 | **The screen.** The block on the sheet, the two presses, do not contact, the **Has finds** chip, the guide, a render smoke. It reads the new tables, so it waits behind PR 1's push. | Nothing of its own. Merges after the push. | HOLD until PR 1 is pushed. |
| 4 | **The dev-seat pair.** `plan_roll_finds` and `apply_roll_finds` in `dev-mcp`, with its section in `docs/EDGE_FUNCTIONS.md`. | One `dev-mcp` deploy. | HOLD, unarmed. |
| 5 | **Has finds on Everyone.** The chip and a row's count of finds, drawn on the mock-up. The kernel already has both. | Nothing. Merges after PR 3. | Armed. |

## Left to do

1. PR 1 pushed by the push desk, and the types regenerated.
2. PRs 2 and 3 merged. PR 4 merged and `dev-mcp` deployed. PR 5 built.
3. A walk of the sheet on the live site with no finds loaded: the block reads *Nothing found yet* and no press shows.
4. **The first load.** It waits on the person's own yes, typed after the build. The plan's counts are read to them first. The files are on one Mac, in a private folder, and stay there. The search thread writes one merged file, one fact a row, whose columns are mapped to the pair's keys before the plan. A source on our own roll row is written as the board's free-list page, and a permit we hold as `permit:<id>`.
5. A walk with finds loaded, on a row the person names. **Mark checked** is pressed on a real row only with their go.
6. The lawyer's answer #411 already waits on. Every phone found reaches the employer first, which is that card's open question.

## What bites here

- **Every row is a real person, and the repo is public.** No real name, license number, phone, address, email or company in a test, a fixture, a doc, a PR or a picture. The search's files never enter the repo or the shared notes.
- **A find is not a fact until a person checks it.** The grey is the rule, not a style.
- **Every phone is a company's.** A call from it reaches the person's employer before the person.
- **A person is more than one row.** A find sits on one license. The sheet also draws the finds on a license of the same name and ZIP, and says which license they are on.
- **Leave off must take the finds too.** They go with the row, by the table's own delete rule.
- **The state closes home addresses, home phones and emails** (Tex. Gov't Code § 552.11765). A `place` find is a business address or a city of record, never a home.
