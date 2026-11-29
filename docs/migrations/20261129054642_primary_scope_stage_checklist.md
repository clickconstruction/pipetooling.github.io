# 20261129054642_primary_scope_stage_checklist.sql (2026-11-29, v2.8881)

The stage checklist is fenced for a primary, and the field report keeps its photo answer. Punch list #400, the stage checklist fence. The owner's answer of 2026-11-25, asked whether holding the checklist on a job that is not theirs is worth building: *Yes, fence it*. That answer covers the build. The push waits on its own yes.

**Applied** to prod on 2026-11-29 at 10:26 UTC with `bash scripts/db-push.sh`, after #10272 merged, in one push with `20261127075633`, as the database lane's record of that day has it; `npm run check:migration-drift` read 1,531 versions applied against 1,531 files on `origin/main` at 15:41 UTC that day, this version among them (read in the docs pass after #10223).

## Why

PR 3 of the train ([`20261119102000`](./20261119102000_primary_scope_job_photos.md)) held a primary to the photo notes, the first looks and the crew's position of the jobs they have a claim on. It left the stage checklist open, on purpose.

The checklist's gate is `can_report_stage_progress(job)`. It says yes to a primary on any job, and it must: a primary writes a field report on any job. It is also the read gate of the checklist's tables. So a primary on no job read every job's checklist answers, its skipped questions, its filed records and their photos.

A plain read fence broke the report form. The report's photo checklist reads the live answer row for a stage and question before it writes one (`ensureAnswerRow`). Under a fence, a primary on a job that is not theirs cannot see a row someone else made. The read finds none, the insert meets the one-live-row index, and the second read fails. The report's chips also read the job's skips, so that a skipped question is not offered.

## What it changes

Two functions for the field report, three fences, one bucket policy.

**1. `report_checklist_skipped(p_job_id)`.** Which stage and question pairs are skipped on a job, and nothing more: not who skipped, not why. It answers anyone who may report on the job. The report's chips ask it.

**2. `report_photo_answers_question(p_job_id, p_fixture_id, p_question_id, p_report_photo_id, p_file_name, p_taken_at, p_bytes)`.** The one write the report makes on the checklist. It finds the live answer row for the stage and question, or makes one in the caller's name, and sets the report photo on it, as the client did with three statements. It hands back the row's id and nothing of what others answered. It refuses, in words:

| Refusal | When |
|---|---|
| *You cannot report on this job.* | `can_report_stage_progress(job)` says no |
| *That stage is not on this job.* | the stage line is another job's |
| *That question is not on this job's checklist.* | the question is an item added for another job |
| *That photo is not on this job.* | the report photo is another job's |
| *A training account…*, *A digital twin…*, *An archived account cannot answer a checklist question.* | a definer passes those three fences, so the function says each |

The answer row's own triggers run as they do for a direct write: a signed row refuses the change, the photo's Drive standing is read, the stage's record settles.

**3. Three restrictive policies**, in the words PR 3 used for `job_photo_notes`:

`NOT is_primary() OR <their own row> OR primary_can_read_job_reports(job_id) OR helper_on_job(job_id)`

| Policy | Table | Their own row |
|---|---|---|
| `primary_scope_stage_checklist_answers` | `stage_checklist_answers` | `answered_by` |
| `primary_scope_stage_checklist_skips` | `stage_checklist_skips` | `skipped_by` |
| `primary_scope_stage_checklist_records` | `stage_checklist_records` | `filed_by` |

Each is `RESTRICTIVE FOR ALL`, so it narrows what the table's own policies allow and never opens anything. `primary_can_read_job_reports` is the account manager or the listed superintendent. `helper_on_job` is the crew claim: on the job's team, or on its schedule this week or last.

**4. The `stage-checklist-photos` bucket's read policy**, dropped and made again with the same clause, as PR 3 did for the `job-photo-notes` bucket. The card left this for the build to read: the bucket's objects are named `<job_id>/…` and were read through the same open gate, so it takes the clause. The owner of an object is their own upload. The insert policy is not touched.

## What stays

- **`can_report_stage_progress`**, the gate. A primary still reports on any job.
- **`list_job_stage_progress` and `record_stage_progress`.** The report form needs the stage list and the stamp on any job.
- **`stage_checklist_templates`.** The questions are the company's and everyone signed in reads them.
- **Everyone who is not a primary.** The first clause of each fence passes them. The office, a superintendent, an estimator and the crew read and write as before.
- **A primary on their own job, or on a job's crew.** They read and write its checklist as before, the sheet included.
- **The checklist sheet for a primary on a job that is not theirs.** It now shows them no answer of anyone else's, which is the point. Their own rows still read and write.

## The client

Two changes, each safe on either side of the push, since each asks the function first and falls back to the old statements while the function is missing:

- `loadQuestionsForReport` (`src/lib/jobs/stageChecklistIo.ts`), the field report's read of a job's questions, asks `report_checklist_skipped`. The sheet and the read-out keep `loadQuestionsForJob`, which reads every skip column.
- `answerWithReportPhoto` (`src/lib/jobs/stageChecklistSheetIo.ts`) asks `report_photo_answers_question`. A refusal says its reason and never falls through to the table.

## What the push leaves on prod

Two functions, three policies, one bucket policy re-created, five comments. No table, column, row or trigger. `CREATE POLICY` takes its table's exclusive lock for an instant; `SET lock_timeout = '3s'` opens the file. `supabase db push` runs the file in one transaction, so no reader meets the bucket between the drop and the create. No table is created, so the four closing calls do not apply. Safe to run twice.

## Order

**Push right after the merge.** `check:calls-ahead` labels this PR, since the client calls two functions only this file makes. The fallback keeps a client ahead of the push working as it did, so nothing breaks in the gap; the fence itself is not there until the push.

**Owed after the push:** a `chore(types)` PR, for the two new functions in the generated types and in `dev-mcp`'s catalog, then one `dev-mcp` deploy for the drift check. No client waits on either: both calls are cast, as the tables' are.

## Read before the push

**The PR's thread did not read prod.** Read these four first, read-only:

```sql
SELECT tablename, policyname, permissive, cmd, qual
  FROM pg_policies
 WHERE schemaname = 'public' AND tablename IN ('stage_checklist_answers', 'stage_checklist_skips', 'stage_checklist_records')
 ORDER BY tablename, policyname;
SELECT policyname, cmd, qual, with_check
  FROM pg_policies
 WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE 'stage_checklist_photos_files_%'
 ORDER BY policyname;
SELECT p.oid::regprocedure AS helper, p.prosecdef, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS signed_in_may_call
  FROM pg_proc p
 WHERE p.oid IN ('public.is_primary()'::regprocedure, 'public.primary_can_read_job_reports(uuid)'::regprocedure,
                 'public.helper_on_job(uuid)'::regprocedure, 'public.can_report_stage_progress(uuid)'::regprocedure,
                 'public.caller_is_archived()'::regprocedure, 'public.is_read_only()'::regprocedure, 'public.is_digital_twin()'::regprocedure);
SELECT proname, pg_get_function_identity_arguments(oid) AS args
  FROM pg_proc
 WHERE pronamespace = 'public'::regnamespace AND proname IN ('report_checklist_skipped', 'report_photo_answers_question');
```

What prod is expected to read:

1. **The tables' policies.** On `stage_checklist_answers`: four permissive (`_select`, `_insert`, `_update`, `_delete`). On `stage_checklist_skips`: four. On `stage_checklist_records`: `_select` and `_delete`. Each table also carries the seven restrictive fences every table carries. **No policy named `primary_scope_stage_checklist_…`.**
2. **The bucket.** Two policies, `stage_checklist_photos_files_insert` and `stage_checklist_photos_files_select`, each on the bucket's id and `can_report_stage_progress` of the job in the path. **A select policy that already says more than that was changed by a hand: stop, since this file would replace it.**
3. **The seven helpers.** All callable by the signed-in role. **One that answers `false` would fail every read of the three tables once the fences stand: stop.**
4. **No row.** A function of either name on prod is not this file's: stop.

## Verify after the push

Read-only. The first read again: one more restrictive policy on each table, named as above. The second: the select policy's `qual` names `is_primary()`. The fourth: two rows. Then `npm run check:migration-drift`.

A look, by a person: `View as` a primary and open a field report on a job that is not theirs. The photo chips offer the job's checklist questions, and a photo on a question saves with the report. The look writes a report, so it takes the live-write slot and a ZZ Test job.

## Roll back

A new migration that drops the three `primary_scope_stage_checklist_…` policies and makes the bucket's select policy again as `20261029210000` wrote it. The two functions can stay: the client's calls then do what its old statements did.

## Test

`npm run test:pg:primary-scope-stage-checklist`, new: `supabase/tests/primary_scope_stage_checklist/20_scenario.sql`, listed in `scripts/sql-beds.txt` beside `primary-scope-job-photos`. The whole schema, one transaction that rolls back, the migration applied a second time first. Two made-up jobs and eight made-up people: a primary who manages one job, a primary on nothing, a primary on the other job's crew, an assistant, a master, a helper who clocked on both, a helper on no job and an assistant in training.

- The three fences are restrictive, for every verb, and each names its own row and the two claims. The two functions are definers that `anon` cannot call.
- **The primary on nothing** reads no answer and no skip of the helper's, and their own file alone. A change to the helper's answer by hand touches no row. Their report photo answers a question on the row the helper made, which they cannot read, and the row stays the helper's. It answers a second question where there was no row, and that row is theirs. A photo or a stage of another job is refused in the function's words.
- **The primary who manages one job** reads that job's answer and file. **The primary on a crew** reads that job's answers, skip and files.
- **The assistant and the helper** read everything as before.
- **The helper on no job** is told no skip and answers nothing. **The training account** answers nothing.
- **The mutant.** With the fences dropped inside a savepoint, the primary on nothing reads both jobs' answers and the skip. That is what this file closes.

The bed writes no row of `stage_checklist_records`: a record is filed by the settle trigger alone. Its fence is read from the catalog, in the same words as the two the bed plays.

In the client, `stageChecklistIo.walks.test.ts` and `stageChecklistSheetIo.reportDoor.test.ts` hold the two doors: the function asked first, the fallback while it is missing, and a refusal that says its reason.

**The bed was not run locally.** Docker Desktop serves one account of this Mac at a time and was another account's on 2026-11-29. The PR's SQL beds job runs it; read that leg green before the push.
