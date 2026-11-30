# 20261130080000_job_paper_levels_on_their_word.sql (2026-11-30)

The ground for Needs you by role and **Approve on their word**. Punch list #456, step 5. It stands on `20261130072500_job_paper_level_answers.sql`, which must be applied first.

**Not applied yet.** It is pushed with `supabase db push` after its PR merges, on the push slot, and read back.

## The owner's calls it holds

- *They wait on our approval.* A dev and the controller approve a GC's levels.
- *They can read them and they can also say override I was told to approve. And it marks the date and time and that person.* An assistant and a Leader read, and may enter an approval on a dev's or the controller's word.
- *At once.* An approval on a word takes effect when it is entered.
- *Until the paper is required.* The named person may say it was not theirs until the paper is required on the job.
- *No, leave it as today.* A stricter proposal on a paper a job already requires stays with all four office roles.

## What it makes

Every statement is safe to run twice. It writes no row and no words. No table is made, so no fence call is owed.

**Columns on `job_paper_level_answers`**

| Column | What |
|---|---|
| `on_word` | The keep was entered on somebody else's word. `decided_by` stays who entered it |
| `on_word_of`, `on_word_of_name` | Whose word, and their name as it read that day |
| `word_answer`, `word_answered_at` | The named person's answer: `right` or `not_said` |
| `denial_seen_at` | The one who entered it read the named person's *I did not say that* |

Four checks hold them: a word only on a keep, a word always with a name, an answer the table knows, and never the word of the one who entered it.

**Functions**

| Function | Who | What |
|---|---|---|
| `job_paper_levels_write` | no role, internal | The one place an answer is written, with its line on the job's Activity |
| `job_paper_levels_decide` | a dev, the controller | Keep or decline, as in step 4, restated over the writer |
| `job_paper_levels_keep_on_word` | an assistant, a Leader | A keep on a named dev's or controller's word |
| `job_paper_levels_word_answer` | the named person | *That's right*, or *I did not say that* |
| `job_paper_levels_denial_seen` | the one who entered it | They read the denial |
| `job_paper_gc_levels` | the office's four roles | What the review reads |
| `job_paper_levels_needs` | anyone signed in | What Needs you reads for the caller, empty for anyone with no part |
| `job_paper_levels_approvers` | the office's four roles | Who can be named |
| `job_paper_levels_record` | the office's four roles | The record of the kept levels for a list of jobs |
| `job_paper_levels_my_part` | anyone signed in | `approve`, `review` or null |

## Why the three new readers read through functions

The tables' own row security stays a dev's. An assistant, a Leader and the controller read a GC's levels through `job_paper_gc_levels` and `job_paper_levels_needs`, which hand out what the review and Needs you draw and nothing else. Widening the picks' own policy would also light the older line *A GC sent their picks* for them, and its press opens a side only a dev has.

## What approving on a word is held to

`job_paper_levels_keep_on_word` raises in words, in this order:

| Refusal | When |
|---|---|
| *Sign in to approve a GC's levels on someone's word.* | Nobody is signed in |
| *This account is archived.* | The caller has left |
| *A digital twin cannot approve a GC's levels.* | The caller is a twin |
| *You approve a GC's levels yourself. Keep them.* | The caller is a dev or the controller |
| *Only an assistant or a Leader approves a GC's levels on someone's word.* | Any other role |
| *Training mode is read-only. Nothing was changed.* | The caller is in training |
| *Pick whose word it is.* | No name |
| *You cannot approve on your own word.* | The caller named themselves |
| *Only a dev or the controller can be named.* | The name is any other role, or nobody |
| *A training account cannot be named.* | The named person is in training |
| *A digital twin cannot be named.* | The named person is a twin |
| *That person has left. Name someone else.* | The named person is archived |

Then every rule of a keep applies, from the writer: the picks still wait, the paper is built from settings, the job does not yet require it, and the levels are whole.

## What the named person's answer is held to

`job_paper_levels_word_answer` is the named person's alone, once. *That's right* is kept beside the row, and still lands after the paper is required, since it only completes the record. *I did not say that* undoes the keep, so the levels wait again and the one who entered it is told, and it is refused once the paper is required on the job: *The paper is already required on the job. Tell the office what you did not say.*

## The job's Activity

Each answer writes one line, with the caller as who did it:

| Event | When |
|---|---|
| `gc_levels_kept` | A dev's or the controller's own keep |
| `gc_levels_kept_on_word` | A keep on a word. The line says whose word |
| `gc_levels_declined` | A decline |
| `gc_levels_word_right` | The named person said that's right |
| `gc_levels_word_denied` | The named person said it was not theirs |

`src/lib/jobActivityEvent.ts` names all five, and its test reads them out of this file.

## Safe under what is deployed

The columns are added with constant defaults, on a table that holds a handful of rows. `job_paper_levels_decide` keeps its name, its arguments and its answer, so the review of step 4 calls it unchanged. Nothing deployed calls the other functions.

## Proved, and not

- **The bed**: `npm run test:pg:job-paper-levels-on-their-word` (`scripts/pgtest-job-paper-levels-on-their-word.sh`, `supabase/tests/job_paper_levels_on_their_word/`), listed in `scripts/sql-beds.txt`. It holds the read and the refusal for each role, every name that cannot be given, the keep on a word, both answers, the denial told to the one who entered it, the close at *required*, and the table's four checks.
- **Not proved**: anything on prod.
