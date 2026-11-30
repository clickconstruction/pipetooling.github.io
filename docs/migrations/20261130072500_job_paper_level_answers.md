# 20261130072500_job_paper_level_answers.sql (2026-11-30)

The ground for the office's answer to a GC's first levels on a job. Punch list #456, step 4, the owner's call of 2026-11-30: a GC's picks *wait on our approval*.

**Not applied yet.** It is pushed with `supabase db push` after its PR merges, on the push slot, and read back. The client of the same PR calls what it makes, so the push follows the merge at once (`npm run check:calls-ahead`).

## Why a table of answers

A GC's picks (`document_builder_picks`) set nothing, and nothing answered them. An answer needs a home, and three facts decided where:

- A keep is not a require. The owner's answer 10 leaves a time between *kept* and *required*, and a row of `job_required_papers` shuts the job to its people at once. So kept levels cannot live there.
- Kept levels are in the Contract library paper's own keys, one choice a setting, and may differ from what the GC picked, since a level is changed where it sits. The picks' row keeps what the GC sent, in the builder's keys.
- Step 5 lets a named person say an approval was not theirs. The levels then wait again, and the first answer must stay on the record. Rows keep it. Columns on the picks' row would wipe it.

## What it makes

Every statement is safe to run twice. It writes no row and no words.

- **`document_builder_picks.about_job_id`**, a new column, `uuid`, nullable, to `jobs_ledger` with `ON DELETE CASCADE`. The job the picks were made for.
- **`document_builder_picks_keep_job()`** and its `BEFORE INSERT` trigger. It stamps the send's `about_job_id` on the picks' row, whatever the writer passed.
- **`job_paper_level_answers`**, a new table. One row an answer:

| Column | What |
|---|---|
| `picks_id` | The picks answered, `ON DELETE CASCADE` |
| `job_id` | The job the picks were made for, copied the day of the answer |
| `answer` | `kept` or `declined` |
| `book_document_id`, `book_revision` | A keep: the Contract library paper the levels were put on, and its revision that day |
| `settings`, `basis` | A keep: one choice a setting by the paper's own keys, and the level the paper expresses |
| `decline_why` | A decline: why, 500 characters at most |
| `decided_by`, `decided_by_name`, `decided_at` | Who answered. The name is kept beside the account, which may later be removed |
| `undone_at`, `undone_by`, `undone_by_name` | The answer was undone and the picks wait again. Nothing sets these yet (step 5) |

- **Its checks**: a keep carries levels and a decline carries none; one answer stands for a set of picks at a time (`job_paper_level_answers_one_standing`, a unique index over `picks_id` where `undone_at` is null).
- **Its policy**: `job_paper_level_answers_select`, to the signed-in role, on `is_dev()`. Insert, update and delete are revoked from the signed-in role and everything from `anon`. The four fence calls close the migration.
- **`job_paper_levels_decide(p_picks_id, p_keep, p_book_document_id, p_settings, p_basis, p_why)`**, new, a definer's function for the signed-in role. It answers `{id, answer, job_id, decided_at}`.

## Why the picks keep their own job

A GC holds one live send of a builder at a time: `document_builder_sends_live_key` has no job in it, and the send function re-points the live row when the office asks the same GC about another job. So the send cannot say which job older picks were made for. The column can, and it is never changed.

Picks sent before this column keep no job and wait on none. Prod held no picks when this was written (read 2026-11-30), and a job copied from a send today could be the wrong one. So nothing is back-filled.

## What waits

Waiting is worked out and never stored: the newest picks made for a job from one builder, with no answer standing. Picks whose send named no job wait on no job, and stay a list on the builder's Share side.

## What an answer is held to

`job_paper_levels_decide` raises in words, in this order:

| Refusal | When |
|---|---|
| *Sign in to answer a GC's levels.* | Nobody is signed in |
| *This account is archived.* | The caller has left |
| *A digital twin cannot answer a GC's levels.* | The caller is a twin |
| *Only a dev or the controller answers a GC's levels.* | Any other role, an assistant and a Leader among them |
| *Training mode is read-only. Nothing was changed.* | The caller is in training |
| *Keep the levels or decline them.* | `p_keep` is null |
| *Those picks are gone.* | No row has that id |
| *Those picks name no job. They wait on none.* | The picks keep no job |
| *The GC sent newer picks for this job. Answer those.* | Newer picks exist for the job from the same builder |
| *Those levels are already answered.* | An answer stands |
| *The GC says this job needs no paper. There are no levels to keep.* | A keep of picks whose whole paper is off |
| *That paper is not in the Contract library.* | A keep that names no paper, or one that is gone |
| *That paper is not built from settings. It takes no levels.* | A keep on a paper with no settings list |
| *This job already requires that paper. Change its settings on the job.* | A keep once a live `job_required_papers` row holds that paper on that job |
| *Pick [setting].* | A keep whose levels lack a setting, or name a choice the list does not have |

A keep cleans the levels to the paper's own list first (`job_paper_picks_clean`), so a key the list does not have is dropped. A keep requires nothing of anyone.

## What it does not touch

A stricter proposal on a paper a job already requires stays as it is: `job_paper_proposals` and `job_paper_proposal_decide`, for all four office roles (the owner's answer 7).

## Safe under what is deployed

Nothing deployed reads the new column, the new table or the new function. The portal's function writes picks by naming its columns, and the trigger fills the new one. The `ADD COLUMN` has no default and rewrites no row. Its foreign key and the table's take a brief lock on `jobs_ledger`, and `lock_timeout` fails the push fast if that waits.

## The order after it

1. Its PR merges, and this file is pushed at once, alone.
2. A types PR, so `src/types/database.ts` names the column, the table and the function.
3. Step 5's migration adds to the table: the wider reads, whose word an approval was, who entered it, and the named person's answer.

## Proved, and not

- **The bed**: `npm run test:pg:job-paper-level-answers` (`scripts/pgtest-job-paper-level-answers.sh`, `supabase/tests/job_paper_level_answers/`), listed in `scripts/sql-beds.txt`. It holds every refusal above for each role, the re-pointed send, the keep and the decline, and the undone answer.
- **Not proved**: anything on prod. The fences' own policies on the new table are the four functions' work, and are read back after the push.
