# 20261207193526_builder_name_answers.sql (2026-12-07, v2.9498)

Permits, Builders: a person's word that two names on permits are one company ([v2.9498](../recent-features/v2.9498.md), punch list #465, step 6, the owner's answer of 2026-12-07, the migration alone). One table added. No function, and no other table, column or policy changes.

## Why

A company's page stands on its key, `permits.builder_key`. The key folds the spellings a rule can fold. Two spellings it does not fold are two pages, each with half the picture. Since v2.9483 the page lists the spellings it folded, so a person can see one is missing. Nothing held a person's word that a second name is the same company.

The app already keeps a person's word that a name on a permit works for a customer, in [`builder_customer_answers`](./20261110223054_builder_customer_answers.md). This table is its twin for two names on permits.

## What it adds

`builder_name_answers`, append-only.

| Column | What it holds |
|---|---|
| `builder_key` | The name of the page the answer was given on. Not blank. |
| `other_key` | The other name on permits. Not blank, and never the same as `builder_key`. |
| `answer` | `same`, `not_same` or `taken_back`. |
| `name`, `other_name` | The two names as the page drew them, for the screen. |
| `answered_by` | Who said it. A user, and the row goes with the user. |
| `answered_at` | When. |

| Answer | What it means |
|---|---|
| `same` | The other name is this company. Its permits belong on this company's page. |
| `not_same` | The other name is another company. It is never offered as a likely match again. |
| `taken_back` | An earlier `same` or `not_same` is undone. The two names stand apart, and the question may come back. |

Two indexes, one on each key with the time, so a page reads its own answers from either side.

## What a reader should know

- **The newest row for a pair of names is the state, whichever way round it was written.** A take-back written on the other name's page undoes the answer all the same.
- **A name is a builder's key.** An answer stands in every city the two names file in.
- **No read on the database honours it.** `research_builders_v2` and `research_builder_contacts` still answer one row a key. The browser adds the rows of one company up, so a take-back needs no second migration.
- **Nothing writes it and nothing reads it yet.** The press ships after the push, on the box **Filed under** of a company's page.
- **It says nothing of customers.** A name's tie to a customer stays in `builder_customer_answers`.

## Who may read and write

The people who read permits: the office and every estimator, by `user_can_research_permits()`, in a scalar subquery so a statement reads it once.

- **Read:** every row.
- **Insert:** only as oneself (`answered_by = auth.uid()`).
- **No update and no delete** for anyone signed in. A wrong answer is taken back with one more row.
- `anon` holds nothing on it. `service_role` holds everything.

It ends with the four fence calls: a person in training writes nothing, a digital twin writes nothing outside its own bids, and an archived caller reads nothing.

## Safety

- `SET lock_timeout = '3s'` first. A new table, so no lock on a table in use. The four fence calls create only what is missing, on this table alone.
- Idempotent: `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, each policy dropped and made the same.
- No screen changes at the push. Nothing on `main` names the table.

## Tested

`supabase/tests/builder_name_answers` (`npm run test:pg:builder-name-answers`, the SQL beds workflow), which runs the file a second time:

- Both policies carry the rule in its once-per-statement form, and the insert holds the writer to their own name.
- A signed-in person may read and insert, and nothing more. `anon` may not read.
- An estimator says two names are one, takes it back from the other name's side, and says two others are not one.
- An answer in another person's name is refused. So is a name folded into itself, a blank name and an answer outside the three.
- No answer is changed or deleted.
- A helper reads and writes nothing. A person in training reads the answers and writes none.
- The fences reached the table.

## Applied

Pushed on 2026-12-07 at 20:52 UTC with `bash scripts/db-push.sh` from the main clone at `34c3767807`, after #11043 merged at 20:50 UTC. The push carried this file and no other.

Read back: `npm run check:migration-drift` read 1573 local files and 1573 remote versions, fully applied. The types regenerated from the linked database show the table with its eight columns and its one foreign key, and nothing else changed in them.

Not read back: the two policies, the grants and the four fences, which only the bed has run. No row was written on prod.
